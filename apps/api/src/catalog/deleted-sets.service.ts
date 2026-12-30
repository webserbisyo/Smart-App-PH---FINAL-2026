import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  axisToRelink,
  DELETED_KEEP_DAYS,
  DeletedSetSchema,
  keptUntil,
  KeptAddOnSchema,
  KeptVariantSchema,
  VARIANT_LIMITS,
  type DeletedSet,
  type KeptAddOn,
  type KeptVariant,
  type PutBackResult,
} from '@smartapp/core';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  deletedSets,
  itemAxes,
  itemOptionGroups,
  items,
  optionGroups,
  options,
  variantTemplates,
  variantTemplateValues,
} from '../db/generated/schema.js';
import { JobsService } from '../jobs/jobs.service.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { CatalogReader, isUuid } from './catalog-reader.js';

const keptLongEnough = sql`${deletedSets.deletedAt} > now() - make_interval(days => ${DELETED_KEEP_DAYS})`;

/**
 * Recently deleted (T245). Deleting an add-on or a variant keeps it whole for 30 days, in the same transaction, so it
 * is never lost and never on the menu either. Putting it back makes the same rows again, ids and all, and puts it on
 * the items that still take it.
 */
@Injectable()
export class DeletedSets {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(CatalogReader) private readonly reader: CatalogReader,
    @Inject(StorefrontCache) private readonly storefront: StorefrontCache,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}

  async list(): Promise<DeletedSet[]> {
    const rows = await this.db.tx
      .select()
      .from(deletedSets)
      .where(and(eq(deletedSets.tenantId, this.db.shopId), keptLongEnough))
      .orderBy(desc(deletedSets.deletedAt), asc(deletedSets.id));
    return rows.map((row) => {
      const deletedAt = new Date(row.deletedAt).toISOString();
      const head = {
        id: row.id,
        kind: row.kind,
        name: row.name,
        deletedAt,
        until: keptUntil(deletedAt),
      };
      if (row.kind === 'add_on') {
        const kept = KeptAddOnSchema.parse(row.contents);
        return DeletedSetSchema.parse({
          ...head,
          options: kept.options.map((o) => ({ name: o.name, plus: o.priceDelta })),
          itemIds: kept.items.map((i) => i.id),
        });
      }
      const kept = KeptVariantSchema.parse(row.contents);
      return DeletedSetSchema.parse({
        ...head,
        options: kept.options.map((o) => ({ name: o.name, plus: null })),
        itemIds: kept.itemIds,
      });
    });
  }

  /** Before an add-on is deleted. The row is locked, so nothing changes between the copy and the delete. */
  async keepAddOn(id: string): Promise<void> {
    const shopId = this.db.shopId;
    const tx = this.db.tx;
    const [group] = await tx
      .select()
      .from(optionGroups)
      .where(and(eq(optionGroups.tenantId, shopId), eq(optionGroups.id, id)))
      .for('update');
    if (!group) throw notFound();
    const optionRows = await tx
      .select()
      .from(options)
      .where(and(eq(options.tenantId, shopId), eq(options.groupId, id)))
      .orderBy(asc(options.sort));
    const links = await tx
      .select({ id: itemOptionGroups.itemId, sort: itemOptionGroups.sort })
      .from(itemOptionGroups)
      .where(and(eq(itemOptionGroups.tenantId, shopId), eq(itemOptionGroups.groupId, id)));
    const contents: KeptAddOn = {
      createdAt: group.createdAt,
      min: group.minPick,
      max: group.maxPick,
      options: optionRows.map((o) => ({
        id: o.id,
        name: o.name,
        priceDelta: o.priceDelta,
        isDefault: o.isDefault,
        soldOut: o.soldOut,
      })),
      items: links,
    };
    await tx
      .insert(deletedSets)
      .values({ tenantId: shopId, id, kind: 'add_on', name: group.name, contents });
  }

  /** Before a variant is deleted, with the items that link it. */
  async keepVariant(id: string, itemIds: readonly string[]): Promise<void> {
    const shopId = this.db.shopId;
    const tx = this.db.tx;
    const [template] = await tx
      .select()
      .from(variantTemplates)
      .where(and(eq(variantTemplates.tenantId, shopId), eq(variantTemplates.id, id)))
      .for('update');
    if (!template) throw notFound();
    const values = await tx
      .select({ id: variantTemplateValues.id, name: variantTemplateValues.label })
      .from(variantTemplateValues)
      .where(
        and(eq(variantTemplateValues.tenantId, shopId), eq(variantTemplateValues.templateId, id)),
      )
      .orderBy(asc(variantTemplateValues.sort));
    const contents: KeptVariant = {
      createdAt: template.createdAt,
      sample: template.isSample,
      options: values,
      itemIds: [...itemIds],
    };
    await tx
      .insert(deletedSets)
      .values({ tenantId: shopId, id, kind: 'variant', name: template.name, contents });
  }

  /** Taking the kept row away is what decides: of two taps at once, the second finds nothing. */
  async putBack(id: string): Promise<PutBackResult> {
    if (!isUuid(id)) throw notFound();
    const [row] = await this.db.tx
      .delete(deletedSets)
      .where(and(eq(deletedSets.tenantId, this.db.shopId), eq(deletedSets.id, id), keptLongEnough))
      .returning();
    if (!row) throw notFound();
    const missed =
      row.kind === 'add_on'
        ? await this.addOnBack(id, row.name, KeptAddOnSchema.parse(row.contents))
        : await this.variantBack(id, row.name, KeptVariantSchema.parse(row.contents));
    await this.storefront.shopChanged();
    return { missed };
  }

  private async addOnBack(id: string, name: string, kept: KeptAddOn): Promise<number> {
    const tenantId = this.db.shopId;
    const tx = this.db.tx;
    await tx.insert(optionGroups).values({
      id,
      tenantId,
      name,
      minPick: kept.min,
      maxPick: kept.max,
      createdAt: kept.createdAt,
    });
    if (kept.options.length > 0) {
      await tx
        .insert(options)
        .values(kept.options.map((o, sort) => ({ ...o, tenantId, groupId: id, sort })));
    }
    if (kept.items.length === 0) return 0;
    const still = await tx
      .select({ id: items.id })
      .from(items)
      .where(
        and(
          eq(items.tenantId, tenantId),
          inArray(
            items.id,
            kept.items.map((i) => i.id),
          ),
        ),
      )
      .for('share');
    const here = new Set(still.map((i) => i.id));
    const links = kept.items.filter((i) => here.has(i.id));
    if (links.length > 0) {
      await tx
        .insert(itemOptionGroups)
        .values(links.map((i) => ({ tenantId, itemId: i.id, groupId: id, sort: i.sort })));
    }
    return kept.items.length - links.length;
  }

  private async variantBack(id: string, name: string, kept: KeptVariant): Promise<number> {
    const tenantId = this.db.shopId;
    const tx = this.db.tx;
    const [have] = await tx
      .select({ n: count() })
      .from(variantTemplates)
      .where(eq(variantTemplates.tenantId, tenantId));
    if ((have?.n ?? 0) >= VARIANT_LIMITS.templates) {
      throw new ApiFailure('invalid_input', 400, { name: ['too_many'] });
    }
    await tx.insert(variantTemplates).values({
      id,
      tenantId,
      name,
      isSample: kept.sample,
      createdAt: kept.createdAt,
    });
    if (kept.options.length > 0) {
      await tx.insert(variantTemplateValues).values(
        kept.options.map((o, sort) => ({
          id: o.id,
          tenantId,
          templateId: id,
          label: o.name,
          sort,
        })),
      );
    }
    let linked = 0;
    for (const item of await this.reader.listItems(kept.itemIds)) {
      const position = axisToRelink(item.axes, { name, options: kept.options });
      if (position < 0) continue;
      await tx
        .update(itemAxes)
        .set({ templateId: id })
        .where(
          and(
            eq(itemAxes.tenantId, tenantId),
            eq(itemAxes.itemId, item.id),
            eq(itemAxes.position, position),
          ),
        );
      linked += 1;
    }
    return kept.itemIds.length - linked;
  }

  /** 4:10 AM Manila, as app_admin: what waited 30 days is gone for good. */
  @Cron('10 4 * * *', { name: 'deleted-sets-old', timeZone: 'Asia/Manila' })
  async removeOld(): Promise<void> {
    await this.jobs.runLocked('deleted-sets-old', async () => {
      await this.db.tx.delete(deletedSets).where(sql`not (${keptLongEnough})`);
    });
  }
}
