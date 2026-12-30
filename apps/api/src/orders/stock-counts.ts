import { Inject, Injectable } from '@nestjs/common';
import { FEW_LEFT } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import { shopTier } from '../platform/plan-columns.js';
import { StorefrontCache } from '../public/pages-cache.service.js';

const ShortSchema = z.array(z.object({ variant_id: z.string(), available: z.number() }));

/**
 * The stock count of an order's sizes (T235). Every path that writes, changes or ends an order settles it, as the very last
 * thing in its transaction: the shop's stock lock is then never held while something else is waited for.
 */
@Injectable()
export class StockCounts {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(StorefrontCache) private readonly storefront: StorefrontCache,
  ) {}

  /**
   * Makes the count agree with the order as it is now, and answers whether it took more than there was. `gone`: items of a
   * cancelled order that were used up. `soldAt`: a sale made without internet; a size counted after it is left alone.
   */
  async settle(
    orderId: string,
    options: { gone?: 'made' | 'all'; soldAt?: Date } = {},
  ): Promise<{ short: boolean }> {
    const pro = (await shopTier(this.db, this.db.shopId)) !== 'starter';
    const result = await this.db.tx.execute(sql`
      select variant_id, available from private.settle_stock(
        ${orderId}::uuid, ${pro}, ${options.gone ?? 'none'}, ${options.soldAt?.toISOString() ?? null}::timestamptz)`);
    if (pro) await this.tellCustomers(orderId);
    return { short: ShortSchema.parse(result.rows).length > 0 };
  }

  /** Customers read a number only when there are few, so their pages are read again only around there. */
  private async tellCustomers(orderId: string): Promise<void> {
    const seen = await this.db.tx.execute(sql`
      select 1 from public.stock_moves m
      where m.tenant_id = ${this.db.shopId}::uuid and m.order_id = ${orderId}::uuid
        and least(m.available_after, m.available_after - m.delta) <= ${FEW_LEFT}
      limit 1`);
    if (seen.rows.length > 0) await this.storefront.shopChanged();
  }
}
