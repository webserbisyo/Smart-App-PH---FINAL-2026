import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  OFFLINE_CAPS,
  OFFLINE_MAX_MS,
  deviceLabelAt,
  optionRef,
  variantRef,
  type ArmDeviceInput,
  type ArmedDevice,
  type OfflineDevice,
  type OfflineDevices,
  type OfflineHeartbeatInput,
  type OfflinePack,
  type SignedPrice,
  withoutCounts,
} from '@smartapp/core';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { members, offlineDevices, tenants } from '../db/generated/schema.js';
import { shopTier } from '../platform/plan-columns.js';
import { ShopReader } from '../public/shop-reader.js';
import { PackSigner } from './pack-signer.js';

const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value: string | null) => (value ? iso(value) : null);

/**
 * Phones and computers turned on for offline sales, and their menu copies (T177, blueprint 6.6 and 6.8).
 * Everything runs inside the request's shop transaction, so RLS keeps it to the caller's shop.
 */
@Injectable()
export class OfflineDevicesService {
  private readonly logger = new Logger('OfflineDevices');

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(PackSigner) private readonly signer: PackSigner,
  ) {}

  /** The shop's switch is on (Super Admin, test and sample shops only) and this server can sign packs. */
  async enabled(): Promise<boolean> {
    const [row] = await this.db.tx
      .select({ on: tenants.offlineSales })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    return row?.on === true && this.signer.ready;
  }

  private async mustBeEnabled(): Promise<void> {
    if (!(await this.enabled())) throw new ApiFailure('not_allowed', 403);
  }

  /** Turns this phone on, or renews it (same id). A turned-off phone stays off: it arms with a new id. */
  async arm(userId: string, input: ArmDeviceInput): Promise<ArmedDevice> {
    await this.mustBeEnabled();
    // Phones can't be turned on while the plan is paused (decision 15A).
    if (await this.shops.planPaused()) throw new ApiFailure('plan_paused', 409);
    const shopId = this.db.shopId;
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`offline-devices:${shopId}`}, 0))`,
    );
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OFFLINE_MAX_MS).toISOString();
    const [mine] = await this.db.tx
      .select()
      .from(offlineDevices)
      .where(eq(offlineDevices.id, input.deviceId));
    if (mine) {
      if (mine.userId !== userId) throw notFound();
      if (mine.revokedAt) throw new ApiFailure('device_revoked', 409);
      const [row] = await this.db.tx
        .update(offlineDevices)
        .set({
          name: input.name,
          installed: input.installed,
          persisted: input.persisted,
          expiresAt,
          lastSeenAt: now.toISOString(),
        })
        .where(eq(offlineDevices.id, input.deviceId))
        .returning();
      if (!row) throw notFound();
      return this.armed(row.id, row.label, row.armedAt, row.expiresAt);
    }
    // Letters are never given twice in a shop, so an old order's "A-12" never points at another phone.
    const [{ used } = { used: 0 }] = await this.db.tx
      .select({ used: sql<number>`count(*)::int` })
      .from(offlineDevices)
      .where(eq(offlineDevices.tenantId, shopId));
    const label = deviceLabelAt(used);
    const inserted = await this.db.tx
      .insert(offlineDevices)
      .values({
        id: input.deviceId,
        tenantId: shopId,
        userId,
        label,
        name: input.name,
        installed: input.installed,
        persisted: input.persisted,
        armedAt: now.toISOString(),
        expiresAt,
        lastSeenAt: now.toISOString(),
      })
      // The id is taken by another shop's phone: answer as if it never existed (rule 12).
      .onConflictDoNothing({ target: offlineDevices.id })
      .returning();
    const row = inserted[0];
    if (!row) throw notFound();
    return this.armed(row.id, row.label, row.armedAt, row.expiresAt);
  }

  private armed(id: string, label: string, armedAt: string, expiresAt: string): ArmedDevice {
    return {
      deviceId: id,
      label,
      armedAt: iso(armedAt),
      expiresAt: iso(expiresAt),
      caps: { ...OFFLINE_CAPS },
    };
  }

  async list(userId: string): Promise<OfflineDevices> {
    const rows = await this.db.tx
      .select()
      .from(offlineDevices)
      .where(eq(offlineDevices.tenantId, this.db.shopId))
      .orderBy(asc(offlineDevices.armedAt));
    const devices: OfflineDevice[] = rows.map((r) => ({
      id: r.id,
      label: r.label,
      name: r.name,
      installed: r.installed,
      persisted: r.persisted,
      armedAt: iso(r.armedAt),
      expiresAt: iso(r.expiresAt),
      revokedAt: isoOrNull(r.revokedAt),
      lastSeenAt: isoOrNull(r.lastSeenAt),
      lastQueued: r.lastQueued,
      lastNeedsCheck: r.lastNeedsCheck,
      lastQuarantined: r.lastQuarantined,
      lastOldestAt: isoOrNull(r.lastOldestAt),
      build: r.build,
      mine: r.userId === userId,
    }));
    return { enabled: await this.enabled(), devices };
  }

  /** Turn off (S5): its uploads are refused from now on; the phone keeps its sales and offers Save a copy. */
  async revoke(deviceId: string): Promise<OfflineDevices['devices'][number]['revokedAt']> {
    const [row] = await this.db.tx
      .update(offlineDevices)
      .set({ revokedAt: sql`coalesce(${offlineDevices.revokedAt}, now())` })
      .where(and(eq(offlineDevices.id, deviceId), eq(offlineDevices.tenantId, this.db.shopId)))
      .returning({ revokedAt: offlineDevices.revokedAt });
    if (!row) throw notFound();
    return isoOrNull(row.revokedAt);
  }

  /** The caller's own turned-on phone, or the refusal the phone words. */
  private async ownDevice(userId: string, deviceId: string) {
    const [row] = await this.db.tx
      .select()
      .from(offlineDevices)
      .where(and(eq(offlineDevices.id, deviceId), eq(offlineDevices.tenantId, this.db.shopId)));
    if (!row || row.userId !== userId) throw notFound();
    if (row.revokedAt) throw new ApiFailure('device_revoked', 409);
    return row;
  }

  /**
   * The offline pack (6.4 rule 9): the menu, every size and add-on price signed, the members to scan, the
   * caps and the plan state, valid for 3 days. Each pack renews the phone's expiry.
   */
  async pack(userId: string, deviceId: string): Promise<OfflinePack> {
    await this.mustBeEnabled();
    await this.ownDevice(userId, deviceId);
    const shopId = this.db.shopId;
    const read = await this.shops.read();
    // A count from this morning would only be wrong on a phone without internet (T235).
    const shop = { ...read, catalog: withoutCounts(read.catalog) };
    const planPaused = await this.shops.planPaused();
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + OFFLINE_MAX_MS);
    const packId = this.signer.packId(issuedAt, expiresAt);
    const sign = (ref: string, price: number): SignedPrice => ({
      ref,
      price,
      tag: this.signer.tag(shopId, packId, ref, price),
    });
    const prices: SignedPrice[] = [];
    for (const item of shop.catalog.items) {
      for (const v of item.variants) prices.push(sign(variantRef(v.id), v.price));
    }
    for (const group of shop.catalog.optionGroups) {
      for (const o of group.options) prices.push(sign(optionRef(o.id), o.priceDelta));
    }
    const people = await this.db.tx
      .select({ id: members.id, name: members.name, code: members.memberCode })
      .from(members)
      .where(and(eq(members.tenantId, shopId), isNull(members.erasedAt)))
      .orderBy(asc(members.name))
      .limit(20000);
    await this.db.tx
      .update(offlineDevices)
      .set({ expiresAt: expiresAt.toISOString(), lastSeenAt: issuedAt.toISOString() })
      .where(eq(offlineDevices.id, deviceId));
    return {
      packId,
      shopId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      shop,
      prices,
      members: people,
      caps: { ...OFFLINE_CAPS },
      planPaused,
      pro: (await shopTier(this.db, shopId)) === 'pro',
    };
  }

  /** What the phone still holds (6.6), for Settings › Devices and the Super Admin view (T182). */
  async heartbeat(userId: string, input: OfflineHeartbeatInput): Promise<void> {
    const device = await this.ownDevice(userId, input.deviceId);
    await this.db.tx
      .update(offlineDevices)
      .set({
        lastSeenAt: new Date().toISOString(),
        lastSeq: Math.max(device.lastSeq, input.lastSeq),
        lastQueued: input.queued,
        lastNeedsCheck: input.needsCheck,
        lastQuarantined: input.quarantined,
        lastOldestAt: input.oldestAt,
        persisted: input.persisted,
        usageBytes: input.usageBytes,
        build: input.build,
      })
      .where(eq(offlineDevices.id, input.deviceId));
    // Counters for the pilot (blueprint 8.6): counts only.
    this.logger.log(
      {
        event: 'offline_device_heartbeat',
        shopId: this.db.shopId,
        device: device.label,
        queued: input.queued,
        needsCheck: input.needsCheck,
        quarantined: input.quarantined,
      },
      'offline phone checked in',
    );
  }
}
