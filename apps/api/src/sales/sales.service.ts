import { Inject, Injectable } from '@nestjs/common';
import {
  ItemCostSchema,
  variantLabel,
  type ItemCost,
  type SalesWeek,
  type SaveCostsInput,
} from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopSettings } from '../db/generated/schema.js';
import { ShopReader } from '../public/shop-reader.js';
import { SalesReader } from './sales-reader.js';

/** The two things the owner types for the Sales page (T233): what each size costs, and the week's goal. */
@Injectable()
export class SalesService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(SalesReader) private readonly reader: SalesReader,
  ) {}

  /** Every item that is not archived, in the menu's order, with what each size sells for and costs. */
  async costs(): Promise<ItemCost[]> {
    const shop = await this.shops.read('published');
    const costs = await this.reader.costs();
    return z.array(ItemCostSchema).parse(
      shop.catalog.items
        .filter((i) => i.status !== 'archived')
        .map((i) => ({
          itemId: i.id,
          name: i.name,
          photo: i.photos[0] ?? null,
          active: i.status === 'active',
          sizes: i.variants.map((v) => ({
            variantId: v.id,
            label: variantLabel(v),
            price: v.price,
            cost: costs.get(v.id) ?? null,
          })),
        })),
    );
  }

  /** All of them or none: a size that is gone, or another shop's, is Not found (rule 12). */
  async saveCosts({ costs }: SaveCostsInput): Promise<ItemCost[]> {
    if (costs.some((c) => !z.uuid().safeParse(c.variantId).success)) throw notFound();
    const saved = await this.db.tx.execute(sql`
      update public.item_variants v set cost = c.cost
      from jsonb_to_recordset(${JSON.stringify(costs)}::jsonb) as c("variantId" uuid, cost integer)
      where v.tenant_id = ${this.db.shopId}::uuid and v.id = c."variantId"
      returning v.id`);
    if (saved.rows.length !== costs.length) throw notFound();
    return this.costs();
  }

  /** Null goes back to the goal we suggest. */
  async saveGoal(goal: number | null): Promise<SalesWeek> {
    await this.db.tx
      .update(shopSettings)
      .set({ weekGoal: goal })
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return this.reader.week();
  }
}
