import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CleanupPreviewSchema,
  FilePicturesSchema,
  FilesDownloadSchema,
  manilaDate,
  MEDIA_BUCKETS,
  PROOF_KEEP_DAYS,
  STORAGE_KINDS,
  StorageSummarySchema,
  StoredFileListSchema,
  words,
  type CleanupKind,
  type CleanupPreview,
  type FileLock,
  type FilePictures,
  type FilesDownload,
  type FileUse,
  type MediaBucket,
  type StorageFolder,
  type StorageKind,
  type StorageSummary,
  type StoredFile,
  type StoredFileList,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { isUuid } from '../catalog/catalog-reader.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { mapLimit } from '../push/push-delivery.service.js';
import {
  DOWNLOADS_FOLDER,
  EXPORT_LINK_HOURS,
  ExportsService,
  extensionOf,
  ZIP_MAX_BYTES,
} from './exports.service.js';
import { MediaStorage } from './media-storage.js';
import { MediaService } from './media.service.js';
import { zipSync, type Zippable } from 'fflate';

// Confirmed uploads nothing uses are removed after a day (the Storage page says they clear by themselves).
const UNUSED_HOURS = 24;
const CLEANUP_BATCH = 200;
// Links to the payment photos on screen, like the one inside the order (T34).
const PICTURE_LINK_SECONDS = 300;
const FINISHED = ['completed', 'cancelled', 'expired'];

interface FileRow extends Record<string, unknown> {
  id: string;
  kind: string;
  bucket: string;
  path: string;
  mime: string;
  bytes: number | string;
  confirmed: boolean;
  created_at: string;
  use_kind: string | null;
  use_id: string | null;
  use_label: string | null;
  // The second line: an item's category, or the customer who sent a payment photo.
  use_about: string | null;
  // Payment photos: the order's total and where it stands.
  use_amount: number | string | null;
  use_status: string | null;
}

type CountedFile = FileRow & { uses: number };

/** The same list of files gives the same token; anything added or gone since the preview changes it. */
function cleanupToken(files: readonly { id: string }[]): string {
  const ids = files.map((f) => f.id).sort();
  return createHash('sha256').update(ids.join(',')).digest('hex').slice(0, 32);
}

/** Which storage kind (meter row and folder) a bucket's files count under; plan receipts never count. */
function storageKindOf(bucket: string): StorageKind | null {
  return STORAGE_KINDS.find((kind) => kind === bucket) ?? null;
}

function isBucket(value: string): value is MediaBucket {
  return MEDIA_BUCKETS.some((bucket) => bucket === value);
}

const FILE_USE_KINDS: readonly FileUse[] = [
  'item',
  'logo',
  'banner',
  'cover',
  'category',
  'qr',
  'avatar',
  'order',
  'news',
  'prize',
  'member',
];
function fileUseOf(value: string | null): FileUse | null {
  return FILE_USE_KINDS.find((kind) => kind === value) ?? null;
}

/** "#041", as the dashboard writes order numbers. */
const orderLabel = (orderNo: string) => `#${orderNo.padStart(3, '0')}`;

/**
 * What each file is used for, one row per file (the first use with a screen of its own; an item customers
 * can see before an archived one). The owner's own photo is kept in profiles.avatar as its address, so it
 * is matched by path.
 */
function usesSql(shopId: string) {
  return sql`
    select distinct on (media_id)
        media_id, use_kind, use_id, use_label, use_about, use_amount, use_status from (
      select qr_media_id as media_id, 'qr' as use_kind, id::text as use_id, method as use_label,
             null::text as use_about, null::integer as use_amount, null::text as use_status, 1 as rank
        from public.payment_accounts where tenant_id = ${shopId} and removed_at is null and qr_media_id is not null
      union all
      select look.media_id, look.use, look.use, look.use, null, null, null, look.rank from (
        select sm.media_id,
               case when m.kind = 'logo' then 'logo'
                    when exists (
                      select 1 from public.storefront_content c,
                             jsonb_array_elements((c.draft #> '{look,banners}') || (c.published #> '{look,banners}')) b
                       where c.tenant_id = sm.tenant_id and b ->> 'ref' like '%' || m.path
                    ) then 'banner'
                    -- Whatever else the look holds is the Shop info cover, which may be an item's own photo (T206).
                    else 'cover' end as use,
               case when m.kind in ('logo', 'banner') then 2 else 8 end as rank
          from public.storefront_media sm join public.media_files m on m.id = sm.media_id
          where sm.tenant_id = ${shopId}
      ) look
      union all
      select ip.media_id, 'item', i.id::text, i.name, c.name, null, i.status,
             case when i.status = 'archived' then 9 else 3 end
        from public.item_photos ip
        join public.items i on i.id = ip.item_id
        left join public.categories c on c.id = i.category_id
        where ip.tenant_id = ${shopId}
      union all
      select v.media_id, 'item', i.id::text, i.name, c.name, null, i.status,
             case when i.status = 'archived' then 9 else 3 end
        from public.item_axis_values v
        join public.item_axes a on a.id = v.axis_id
        join public.items i on i.id = a.item_id
        left join public.categories c on c.id = i.category_id
        where v.tenant_id = ${shopId} and v.media_id is not null
      union all
      select icon_media_id, 'category', id::text, name, null, null, null, 4
        from public.categories where tenant_id = ${shopId} and icon_media_id is not null
      union all
      select p.media_id, 'order', o.id::text, o.order_no::text, o.customer_name, o.total, o.status, 5
        from public.payment_proofs p join public.orders o on o.id = p.order_id
        where p.tenant_id = ${shopId} and p.media_id is not null
      union all
      select reward_media_id, 'prize', tenant_id::text, reward_title, null, null, null, 6
        from public.stamp_cards where tenant_id = ${shopId} and reward_media_id is not null
      union all
      select image_media_id, 'news', id::text, title, null, null, null, 7
        from public.push_campaigns where tenant_id = ${shopId} and image_media_id is not null
      union all
      select avatar_media_id, 'member', id::text, name, null, null, null, 8
        from public.members where tenant_id = ${shopId} and avatar_media_id is not null
      union all
      select m.id, 'avatar', p.id::text, coalesce(p.full_name, 'Owner'), null, null, null, 8
        from public.media_files m
        join public.tenant_members tm on tm.tenant_id = m.tenant_id
        join public.profiles p on p.id = tm.user_id
        where m.tenant_id = ${shopId} and m.kind = 'avatar'
          and p.avatar ->> 'kind' = 'photo' and p.avatar ->> 'ref' like '%' || m.path
    ) uses
    order by media_id, rank`;
}

/**
 * Settings › Photos and storage (T66, T93, T202): the meter, every photo with what uses it, and deleting
 * them. The meter is a sum of media_files (never a bucket scan). A photo in use is locked: the owner changes
 * the setting first.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger('Media');

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(ExportsService) private readonly exports: ExportsService,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
  ) {}

  async getStorage(): Promise<StorageSummary> {
    const shopId = this.db.shopId;
    const [limit] = (
      await this.db.tx.execute<{ limit: number | string }>(
        sql`select storage_limit_bytes as limit from public.tenants where id = ${shopId}`,
      )
    ).rows;
    const rows = await this.files(shopId);
    const kinds = STORAGE_KINDS.map((kind) => ({ kind, bytes: 0, files: 0 }));
    const unused = { files: 0, bytes: 0 };
    let used = 0;
    for (const row of rows) {
      const kind = storageKindOf(row.bucket);
      if (!kind) continue;
      const bytes = Number(row.bytes);
      used += bytes;
      if (row.uses === 0) {
        unused.files += 1;
        unused.bytes += bytes;
        continue;
      }
      const usage = kinds.find((k) => k.kind === kind);
      if (usage) {
        usage.files += 1;
        usage.bytes += bytes;
      }
    }
    return StorageSummarySchema.parse({
      usedBytes: used,
      limitBytes: Number(limit?.limit ?? 0),
      kinds,
      cleanups: await this.cleanupOffers(rows),
      unusedUploads: unused,
      proofDays: PROOF_KEEP_DAYS,
      lastExport: await this.exports.latest(),
    });
  }

  /** What a cleanup would delete now, with a token so Run deletes exactly this list (cleanup_changed). */
  async previewCleanup(kind: CleanupKind): Promise<CleanupPreview> {
    const files = await this.cleanupFiles(kind, await this.files(this.db.shopId));
    // Archived photos were never customer data; proofs count as saved when the last export holds them all.
    const saved = kind === 'archived_photos' ? null : await this.exports.exportedProofIds();
    return CleanupPreviewSchema.parse({
      kind,
      files: files.length,
      bytes: files.reduce((sum, f) => sum + Number(f.bytes), 0),
      savedCopy: saved === null || (files.length > 0 && files.every((f) => saved.has(f.id))),
      token: cleanupToken(files),
    });
  }

  async runCleanup(kind: CleanupKind, token: string): Promise<StorageSummary> {
    const shopId = this.db.shopId;
    const files = await this.cleanupFiles(kind, await this.files(shopId));
    if (files.length === 0 || cleanupToken(files) !== token) {
      throw new ApiFailure('cleanup_changed', 409);
    }
    await this.detach(files);
    await this.media.deleteFiles(files);
    return this.getStorage();
  }

  /** Takes photos that may go off what still names them: archived items, and finished orders' payments. */
  private async detach(files: readonly CountedFile[]): Promise<void> {
    const shopId = this.db.shopId;
    const list = (rows: readonly CountedFile[]) =>
      sql.join(
        rows.map((row) => sql`${row.id}::uuid`),
        sql`, `,
      );
    // An item can also show a photo from the shop's look (T205), so the bucket says nothing here.
    const menu = files.filter((f) => f.bucket !== 'proofs' && f.uses > 0);
    if (menu.length > 0) {
      // The archived items lose these photos; restoring one brings it back without a picture.
      await this.db.tx.execute(sql`
        delete from public.item_photos where tenant_id = ${shopId} and media_id in (${list(menu)})`);
      await this.db.tx.execute(sql`
        update public.item_axis_values set media_id = null
          where tenant_id = ${shopId} and media_id in (${list(menu)})`);
    }
    const proofs = files.filter((f) => f.bucket === 'proofs');
    if (proofs.length > 0) {
      // The payment row stays; only its picture goes (P7).
      await this.db.tx.execute(sql`
        update public.payment_proofs set media_id = null
          where tenant_id = ${shopId} and media_id in (${list(proofs)})`);
    }
  }

  /** Every photo the shop keeps, newest first; one folder only when asked (dashboards from before T202). */
  async listFiles(folder?: StorageFolder): Promise<StoredFileList & { folder?: StorageFolder }> {
    const rows = await this.files(this.db.shopId);
    const files = this.views(rows, await this.freeInUse(rows));
    if (!folder) return StoredFileListSchema.parse({ files });
    return {
      folder,
      ...StoredFileListSchema.parse({ files: files.filter((f) => f.folder === folder) }),
    };
  }

  /** 5-minute links to the payment photos on screen (private bucket); anything else asked for is left out. */
  async pictures(ids: readonly string[]): Promise<FilePictures> {
    // An id that is not one of ours is left out like any other (never a database error).
    const real = ids.filter(isUuid);
    if (real.length === 0) return { pictures: [] };
    const found = (
      await this.db.tx.execute<{ id: string; path: string }>(sql`
        select id, path from public.media_files
          where tenant_id = ${this.db.shopId} and bucket = 'proofs' and deleted_at is null
            and confirmed_at is not null
            and id in (${sql.join(
              real.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})`)
    ).rows;
    const links = await this.storage.signedReads(
      'proofs',
      found.map((f) => f.path),
      PICTURE_LINK_SECONDS,
    );
    return FilePicturesSchema.parse({
      pictures: found.flatMap((f) => {
        const url = links.get(f.path);
        return url ? [{ id: f.id, url }] : [];
      }),
    });
  }

  /** The ticked files in one ZIP (named by kind and day), with a 24-hour link. */
  async downloadFiles(ids: readonly string[]): Promise<FilesDownload> {
    const shopId = this.db.shopId;
    const rows = await this.files(shopId);
    const wanted = new Set(ids);
    const picked = this.views(rows, new Set()).filter((f) => wanted.has(f.id));
    // Another shop's file, or one already gone, answers Not found (rule 12).
    if (picked.length !== wanted.size) throw notFound();
    const byId = new Map(rows.map((r) => [r.id, r]));
    const total = picked.reduce((n, f) => n + f.bytes, 0);
    if (total > ZIP_MAX_BYTES) throw new ApiFailure('file_too_large', 413);
    const bodies = await mapLimit(picked, 4, async (f) => {
      const row = byId.get(f.id);
      return row && isBucket(row.bucket) ? this.storage.download(row.bucket, row.path) : null;
    });
    const files: Zippable = {};
    const used = new Set<string>();
    picked.forEach((f, i) => {
      const body = bodies[i];
      if (!body) return;
      const base = `${f.folder}/${f.name.replace(/\.[a-z0-9]+$/i, '')}`;
      const ext = extensionOf(byId.get(f.id)?.mime ?? null);
      let name = `${base}.${ext}`;
      for (let n = 2; used.has(name); n++) name = `${base}-${n}.${ext}`;
      used.add(name);
      files[name] = [body, { level: 0 }];
    });
    const count = Object.keys(files).length;
    if (count === 0) throw notFound();
    const today = manilaDate(new Date());
    const path = `${DOWNLOADS_FOLDER}/${today}/${shopId}-${randomUUID()}.zip`;
    const zip = zipSync(files);
    await this.storage.put('exports', path, Buffer.from(zip), 'application/zip', 0);
    const [shop] = (
      await this.db.tx.execute<{ slug: string }>(
        sql`select slug from public.tenants where id = ${shopId}`,
      )
    ).rows;
    const fileName = `${shop?.slug ?? 'shop'}-files-${today}.zip`;
    const url = await this.storage.signedRead('exports', path, EXPORT_LINK_HOURS * 3600, fileName);
    if (!url) throw new ApiFailure('unknown', 502);
    return FilesDownloadSchema.parse({
      fileName,
      url,
      files: count,
    });
  }

  private views(rows: readonly CountedFile[], freeInUse: ReadonlySet<string>): StoredFile[] {
    const files: StoredFile[] = [];
    const perDay = new Map<string, number>();
    let banner = 0;
    for (const row of rows) {
      const kind = storageKindOf(row.bucket);
      if (!kind) continue;
      const day = new Date(row.created_at).toISOString().slice(0, 10).replace(/-/g, '');
      const use = fileUseOf(row.use_kind);
      // A payment photo is named after its order, so the owner's zip can be read without the app.
      const base =
        use === 'order' && row.use_label
          ? `order-${row.use_label.padStart(3, '0')}`
          : row.kind.replace('_', '-');
      const n = (perDay.get(`${base}${day}`) ?? 0) + 1;
      perDay.set(`${base}${day}`, n);
      const label = use === 'banner' ? String(++banner) : row.use_label;
      files.push({
        id: row.id,
        folder: row.uses === 0 ? 'unused' : kind,
        name: `${base}-${day}${n > 1 ? `-${n}` : ''}.webp`,
        bytes: Number(row.bytes),
        uploadedAt: new Date(row.created_at).toISOString(),
        // Customers' payment photos have no public address; the library asks for signed links (T202).
        ref:
          isBucket(row.bucket) && row.bucket !== 'proofs'
            ? this.media.refOf(row.bucket, row.path)
            : null,
        usedBy:
          use && row.use_id
            ? { kind: use, id: row.use_id, label: this.useLabel(use, label) }
            : null,
        about: row.use_about,
        lock: this.lockOf(row, freeInUse),
        amount: row.use_amount === null ? null : Number(row.use_amount),
      });
    }
    files.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return files;
  }

  /** Why a photo can't go yet; null when it may (the same rules as the cleanups). */
  private lockOf(row: CountedFile, freeInUse: ReadonlySet<string>): FileLock | null {
    if (row.uses === 0) return row.confirmed ? null : 'recent';
    if (freeInUse.has(row.id)) return null;
    if (row.use_kind !== 'order') return 'in_use';
    return FINISHED.includes(row.use_status ?? '') ? 'recent' : 'open_order';
  }

  /** Photos something still names but that may go: archived items' and old finished orders'. */
  private async freeInUse(rows: readonly CountedFile[]): Promise<Set<string>> {
    const archived = await this.cleanupFiles('archived_photos', rows);
    const old = await this.cleanupFiles('old_proofs', rows);
    return new Set([...archived, ...old].map((row) => row.id));
  }

  /** All the ticked photos or none: any still in use, still arriving or not the shop's answers file_locked. */
  async deleteFiles(ids: readonly string[]): Promise<StorageSummary> {
    const wanted = new Set(ids);
    const all = await this.files(this.db.shopId);
    const freeInUse = await this.freeInUse(all);
    const free = all.filter(
      (row) =>
        wanted.has(row.id) &&
        storageKindOf(row.bucket) !== null &&
        this.lockOf(row, freeInUse) === null,
    );
    if (free.length !== wanted.size) throw new ApiFailure('file_locked', 409);
    await this.detach(free);
    await this.media.deleteFiles(free);
    return this.getStorage();
  }

  /** Nightly: confirmed uploads nothing has used for a day go, in every shop (the T66 promise). */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { timeZone: 'Asia/Manila' })
  async removeUnused(): Promise<void> {
    await this.jobs.runLocked('media-unused', async () => {
      const shops = await this.db.tx.execute<{ tenant_id: string }>(
        sql`select distinct tenant_id from public.media_files
            where deleted_at is null and confirmed_at is not null
              and created_at < now() - make_interval(hours => ${UNUSED_HOURS})`,
      );
      let removed = 0;
      for (const { tenant_id: shopId } of shops.rows) {
        const rows = await this.files(shopId);
        const stale = rows
          .filter(
            (row) =>
              row.confirmed &&
              row.uses === 0 &&
              storageKindOf(row.bucket) !== null &&
              Date.now() - new Date(row.created_at).getTime() > UNUSED_HOURS * 3_600_000,
          )
          .slice(0, CLEANUP_BATCH);
        await this.media.deleteFiles(stale);
        removed += stale.length;
      }
      if (removed > 0) this.logger.log(`Removed ${removed} unused uploads`);
    });
  }

  private async cleanupOffers(
    rows: readonly CountedFile[],
  ): Promise<{ kind: CleanupKind; files: number; bytes: number }[]> {
    const offers: { kind: CleanupKind; files: number; bytes: number }[] = [];
    for (const kind of ['old_proofs', 'archived_photos'] as const) {
      const files = await this.cleanupFiles(kind, rows);
      offers.push({
        kind,
        files: files.length,
        bytes: files.reduce((s, f) => s + Number(f.bytes), 0),
      });
    }
    return offers;
  }

  /**
   * The files a cleanup takes:
   * - archived_photos: photos whose every use is an archived item (photo or option photo);
   * - old_proofs: payment photos of finished orders (completed, cancelled, expired) older than 7 days;
   * - exported_proofs: proofs inside the owner's last export with photos.
   */
  private async cleanupFiles(
    kind: CleanupKind,
    rows: readonly CountedFile[],
  ): Promise<CountedFile[]> {
    const shopId = this.db.shopId;
    if (kind === 'archived_photos') {
      const archived = await this.db.tx.execute<{ media_id: string; n: number | string }>(sql`
        select media_id, count(*) as n from (
          select ip.media_id from public.item_photos ip
            join public.items i on i.id = ip.item_id
            where ip.tenant_id = ${shopId} and i.status = 'archived'
          union all
          select v.media_id from public.item_axis_values v
            join public.item_axes a on a.id = v.axis_id
            join public.items i on i.id = a.item_id
            where v.tenant_id = ${shopId} and i.status = 'archived' and v.media_id is not null
        ) archived_uses group by media_id`);
      const uses = new Map(archived.rows.map((r) => [r.media_id, Number(r.n)]));
      return rows.filter((row) => row.uses > 0 && uses.get(row.id) === row.uses);
    }
    if (kind === 'old_proofs') {
      const old = await this.db.tx.execute<{ media_id: string }>(sql`
        select p.media_id from public.payment_proofs p
          join public.orders o on o.id = p.order_id
          join public.media_files m on m.id = p.media_id
          where p.tenant_id = ${shopId} and p.media_id is not null
            and o.status in ('completed', 'cancelled', 'expired')
            and m.created_at < now() - interval '7 days'`);
      const ids = new Set(old.rows.map((r) => r.media_id));
      return rows.filter((row) => ids.has(row.id));
    }
    // exported_proofs: payment photos inside the owner's last export.
    const saved = await this.exports.exportedProofIds();
    return rows.filter((row) => row.bucket === 'proofs' && saved.has(row.id));
  }

  /** The screen words the use from its kind (settingsWords.storage.library.usedBy) with this label. */
  private useLabel(use: FileUse, label: string | null): string {
    if (use === 'qr') {
      const method = Object.entries(words.shop.paymentMethod).find(([key]) => key === label);
      if (method) return method[1];
    }
    if (use === 'order' && label) return orderLabel(label);
    return label && label.length > 0 ? label : use;
  }

  private async files(shopId: string): Promise<CountedFile[]> {
    const result = await this.db.tx.execute<FileRow & { uses: number | string }>(sql`
      with uses as (${usesSql(shopId)}),
      any_use as (
        select media_id, count(*) as uses from (
          select qr_media_id as media_id from public.payment_accounts where tenant_id = ${shopId} and removed_at is null
          union all select media_id from public.storefront_media where tenant_id = ${shopId}
          union all select media_id from public.item_photos where tenant_id = ${shopId}
          union all select media_id from public.item_axis_values where tenant_id = ${shopId}
          union all select icon_media_id from public.categories where tenant_id = ${shopId}
          union all select media_id from public.payment_proofs where tenant_id = ${shopId}
          union all select avatar_media_id from public.members where tenant_id = ${shopId}
          union all select reward_media_id from public.stamp_cards where tenant_id = ${shopId}
          union all select image_media_id from public.push_campaigns where tenant_id = ${shopId}
          union all select proof_media_id from public.plan_payments where tenant_id = ${shopId}
          union all select photo_media_id from public.billing_messages where tenant_id = ${shopId}
        ) all_uses where media_id is not null group by media_id
      )
      select m.id, m.kind, m.bucket, m.path, m.mime, m.bytes, m.confirmed_at is not null as confirmed,
             m.created_at, u.use_kind, u.use_id, u.use_label, u.use_about, u.use_amount, u.use_status,
             coalesce(a.uses, 0) + case when u.use_kind = 'avatar' then 1 else 0 end as uses
        from public.media_files m
        left join uses u on u.media_id = m.id
        left join any_use a on a.media_id = m.id
        where m.tenant_id = ${shopId} and m.deleted_at is null
        order by m.created_at desc`);
    return result.rows.map((row) => ({ ...row, uses: Number(row.uses) }));
  }
}
