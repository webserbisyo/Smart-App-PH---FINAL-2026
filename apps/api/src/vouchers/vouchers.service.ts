import { Inject, Injectable } from '@nestjs/common';
import {
  manilaDate,
  mostItCosts,
  OwnerVouchersSchema,
  voucherTitle,
  type OwnerVoucher,
  type OwnerVouchers,
  type VoucherGives,
  type VoucherInput,
} from '@smartapp/core';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { ShopLog } from '../activity/shop-log.js';
import { CatalogReader } from '../catalog/catalog-reader.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { items, itemVariants, orders, vouchers, voucherUses } from '../db/generated/schema.js';
import { uuidOrNull } from '../orders/order-book.js';
import { voucherOf } from '../orders/order-vouchers.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { ShopReader } from '../public/shop-reader.js';

const LATELY = 6;
// More than any small shop keeps on one page; removed ones are not in it.
const MAX_VOUCHERS = 100;

type Row = typeof vouchers.$inferSelect;

/**
 * The owner's Vouchers (T241). How often one was used, what its orders came to and what the shop gave are added up from the
 * orders, never kept. What a voucher gives can change only until somebody used it, so an old order always says the truth.
 */
@Injectable()
export class VouchersService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopLog) private readonly log: ShopLog,
    @Inject(CatalogReader) private readonly catalog: CatalogReader,
    @Inject(ShopReader) private readonly shops: ShopReader,
    @Inject(StorefrontCache) private readonly pages: StorefrontCache,
  ) {}

  async list(): Promise<OwnerVouchers> {
    const shopId = this.db.shopId;
    const rows = await this.db.tx
      .select()
      .from(vouchers)
      .where(and(eq(vouchers.tenantId, shopId), isNull(vouchers.removedAt)))
      .orderBy(desc(vouchers.createdAt))
      .limit(MAX_VOUCHERS);
    const lately = await this.db.tx
      .select({
        orderId: orders.id,
        orderNo: orders.orderNo,
        code: vouchers.code,
        name: orders.customerName,
        total: orders.total,
        saved: voucherUses.amount,
        at: voucherUses.at,
      })
      .from(voucherUses)
      .innerJoin(vouchers, eq(vouchers.id, voucherUses.voucherId))
      .innerJoin(orders, eq(orders.id, voucherUses.orderId))
      .where(and(eq(voucherUses.tenantId, shopId), isNull(voucherUses.undoneAt)))
      .orderBy(desc(voucherUses.at))
      .limit(LATELY);
    return OwnerVouchersSchema.parse({
      vouchers: await this.shown(rows),
      lately: lately.map((use) => ({ ...use, at: new Date(use.at).toISOString() })),
    });
  }

  async create(input: VoucherInput): Promise<OwnerVouchers> {
    await this.codeFree(input.code, null);
    this.dayAhead(input.lastDay);
    const values = await this.columns(input);
    await this.db.tx.insert(vouchers).values({ tenantId: this.db.shopId, ...values });
    await this.log.add([{ action: 'voucher_added', subject: input.code }]);
    return this.done();
  }

  /** Once somebody used it, only its last day and how many in all can change. */
  async change(id: string, input: VoucherInput): Promise<OwnerVouchers> {
    const row = await this.locked(id);
    const values = await this.columns(input);
    if (input.lastDay !== row.lastDay) this.dayAhead(input.lastDay);
    if ((await this.used(row.id)) > 0) {
      const same = FIXED.every((key) => values[key] === row[key]);
      if (!same) throw new ApiFailure('voucher_locked', 409);
    } else {
      await this.codeFree(input.code, row.id);
    }
    await this.db.tx.update(vouchers).set(values).where(this.is(row.id));
    await this.log.add([{ action: 'voucher_changed', subject: input.code }]);
    return this.done();
  }

  async turn(id: string, on: boolean): Promise<OwnerVouchers> {
    const row = await this.locked(id);
    if ((row.offAt === null) !== on) {
      await this.db.tx
        .update(vouchers)
        .set({ offAt: on ? null : sql`now()` })
        .where(this.is(row.id));
      await this.log.add([{ action: on ? 'voucher_on' : 'voucher_off', subject: row.code }]);
    }
    return this.done();
  }

  /** Off the page and its code is free again. The row stays for the orders that used it; its item can leave the menu. */
  async remove(id: string): Promise<OwnerVouchers> {
    const row = await this.locked(id);
    await this.db.tx
      .update(vouchers)
      .set({ removedAt: sql`now()`, itemId: null, variantId: null })
      .where(this.is(row.id));
    await this.log.add([{ action: 'voucher_removed', subject: row.code }]);
    return this.done();
  }

  /** Checkout has a place for a code only while a voucher is on. */
  private async done(): Promise<OwnerVouchers> {
    await this.pages.shopChanged();
    return this.list();
  }

  private async shown(rows: readonly Row[]): Promise<OwnerVoucher[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const sums = await this.db.tx
      .select({
        id: voucherUses.voucherId,
        used: sql<number>`count(*)`.mapWith(Number),
        sales: sql<number>`coalesce(sum(${orders.total}), 0)`.mapWith(Number),
        gave: sql<number>`coalesce(sum(${voucherUses.amount}), 0)`.mapWith(Number),
      })
      .from(voucherUses)
      .innerJoin(orders, eq(orders.id, voucherUses.orderId))
      .where(
        and(
          eq(voucherUses.tenantId, this.db.shopId),
          inArray(voucherUses.voucherId, ids),
          isNull(voucherUses.undoneAt),
        ),
      )
      .groupBy(voucherUses.voucherId);
    const sumOf = new Map(sums.map((s) => [s.id, s]));
    const free = rows.flatMap((r) => (r.itemId ? [r.itemId] : []));
    const menu = new Map(
      (free.length ? await this.catalog.listItems(free) : []).map((item) => [item.id, item]),
    );
    const { delivery } = (await this.shops.read()).storefront;
    const dearest = Math.max(
      0,
      ...delivery.distance.map((d) => d.fee),
      ...delivery.zones.map((z) => z.fee),
    );
    return rows.map((row) => {
      const voucher = voucherOf(row);
      const item = menu.get(row.itemId ?? '');
      const sum = sumOf.get(row.id);
      const used = sum?.used ?? 0;
      return {
        ...voucher,
        photo: item?.photos[0] ?? null,
        used,
        sales: sum?.sales ?? 0,
        gave: sum?.gave ?? 0,
        most: mostItCosts(voucher, used, {
          item: item?.variants.find((v) => v.id === row.variantId)?.price ?? 0,
          delivery: dearest,
        }),
        createdAt: new Date(row.createdAt).toISOString(),
      };
    });
  }

  private async columns(input: VoucherInput) {
    const { gives } = input;
    return {
      code: input.code,
      kind: gives.kind,
      amount: gives.kind === 'pesos' ? gives.amount : null,
      percent: gives.kind === 'percent' ? gives.percent : null,
      most: gives.kind === 'percent' ? gives.most : null,
      itemId: gives.kind === 'item' ? gives.itemId : null,
      variantId: gives.kind === 'item' ? gives.variantId : null,
      title: voucherTitle(gives, await this.itemName(gives)),
      minOrder: input.minOrder,
      who: input.who,
      eachMax: input.eachMax,
      totalMax: input.totalMax,
      lastDay: input.lastDay,
    };
  }

  /** The free item, which must be on this shop's menu now. */
  private async itemName(gives: VoucherGives): Promise<string | null> {
    if (gives.kind !== 'item') return null;
    const [itemId, variantId] = [uuidOrNull(gives.itemId), uuidOrNull(gives.variantId)];
    const [found] =
      itemId && variantId
        ? await this.db.tx
            .select({ name: items.name })
            .from(items)
            .innerJoin(itemVariants, eq(itemVariants.itemId, items.id))
            .where(
              and(
                eq(items.tenantId, this.db.shopId),
                eq(items.id, itemId),
                eq(items.status, 'active'),
                eq(itemVariants.id, variantId),
              ),
            )
        : [];
    if (!found) throw new ApiFailure('item_unavailable', 409);
    return found.name;
  }

  private dayAhead(day: string | null): void {
    if (day !== null && day < manilaDate(new Date())) throw new ApiFailure('invalid_input', 422);
  }

  private async codeFree(code: string, except: string | null): Promise<void> {
    const [same] = await this.db.tx
      .select({ id: vouchers.id })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.tenantId, this.db.shopId),
          eq(vouchers.code, code),
          isNull(vouchers.removedAt),
        ),
      );
    if (same && same.id !== except) throw new ApiFailure('voucher_code_taken', 409);
  }

  private async used(id: string): Promise<number> {
    const [n] = await this.db.tx
      .select({ used: sql<number>`count(*)`.mapWith(Number) })
      .from(voucherUses)
      .where(and(eq(voucherUses.tenantId, this.db.shopId), eq(voucherUses.voucherId, id)));
    return n?.used ?? 0;
  }

  private async locked(id: string): Promise<Row> {
    const uuid = uuidOrNull(id);
    const [row] = uuid
      ? await this.db.tx
          .select()
          .from(vouchers)
          .where(and(this.is(uuid), isNull(vouchers.removedAt)))
          .for('update')
      : [];
    if (!row) throw notFound();
    return row;
  }

  private is(id: string) {
    return and(eq(vouchers.tenantId, this.db.shopId), eq(vouchers.id, id));
  }
}

// What stays as it was once a voucher was used. The title follows them.
const FIXED = [
  'code',
  'kind',
  'amount',
  'percent',
  'most',
  'itemId',
  'variantId',
  'minOrder',
  'who',
  'eachMax',
] as const;
