import { Inject, Injectable } from '@nestjs/common';
import {
  sharedOff,
  voucherCode,
  VoucherSchema,
  type Quote,
  type Voucher,
  type VoucherAsk,
  type VoucherOnOrder,
} from '@smartapp/core';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { orders, vouchers, voucherUses } from '../db/generated/schema.js';

type Row = typeof vouchers.$inferSelect;

/** Who asks to use a code. `unknown`: nobody picked a member or typed a mobile yet. */
export interface VoucherCustomer {
  memberId: string | null;
  phone: string | null;
}

function givesOf(row: Row): unknown {
  switch (row.kind) {
    case 'pesos':
      return { kind: row.kind, amount: row.amount };
    case 'percent':
      return { kind: row.kind, percent: row.percent, most: row.most };
    case 'item':
      return { kind: row.kind, itemId: row.itemId, variantId: row.variantId };
    default:
      return { kind: row.kind };
  }
}

/** A row as the rules in core read it. A removed one let its item go, so its gift is only a name by then. */
export function voucherOf(row: Row): Voucher {
  const gone = row.kind === 'item' && row.itemId === null;
  return VoucherSchema.parse({
    id: row.id,
    code: row.code,
    gives: gone ? { kind: 'item', itemId: 'removed', variantId: 'removed' } : givesOf(row),
    title: row.title,
    minOrder: row.minOrder,
    who: row.who,
    eachMax: row.eachMax,
    totalMax: row.totalMax,
    lastDay: row.lastDay,
    on: row.offAt === null && row.removedAt === null,
  });
}

/**
 * Vouchers on orders (T241). An order has one voucher, or a prize, or a discount from the counter. How often a voucher was used
 * is counted from its orders, never kept; whoever uses it holds the voucher until their order is saved, so the last use can't
 * go to two phones.
 */
@Injectable()
export class OrderVouchers {
  constructor(@Inject(Db) private readonly db: Db) {}

  /** What the rules need to say yes or no to a code. `hold` keeps the voucher until this order is saved. */
  async ask(
    typed: string | null | undefined,
    customer: VoucherCustomer,
    hold = false,
  ): Promise<VoucherAsk | null> {
    const code = voucherCode(typed ?? '');
    if (code === '') return null;
    const query = this.db.tx
      .select()
      .from(vouchers)
      .where(
        and(
          eq(vouchers.tenantId, this.db.shopId),
          eq(vouchers.code, code),
          isNull(vouchers.removedAt),
        ),
      );
    const [row] = hold ? await query.for('update') : await query;
    const [facts] = await this.facts(row ? [row.id] : [], customer);
    const voucher = row ? voucherOf(row) : null;
    return {
      voucher,
      facts: {
        used: facts?.used ?? 0,
        usedByThem: facts?.byThem ?? 0,
        member: customer.memberId !== null,
        unknown: customer.memberId === null && customer.phone === null,
        ordered: voucher?.who === 'first' && (await this.ordered(customer)),
      },
    };
  }

  /** How often each of these was used, by everyone and by this customer. */
  async facts(
    ids: readonly string[],
    customer: VoucherCustomer,
  ): Promise<{ id: string; used: number; byThem: number }[]> {
    if (ids.length === 0) return [];
    const rows = await this.db.tx
      .select({
        id: voucherUses.voucherId,
        used: sql<number>`count(*)`.mapWith(Number),
        byThem: sql<number>`count(*) filter (where ${this.theirs(customer)})`.mapWith(Number),
      })
      .from(voucherUses)
      .innerJoin(orders, eq(orders.id, voucherUses.orderId))
      .where(
        and(
          eq(voucherUses.tenantId, this.db.shopId),
          inArray(voucherUses.voucherId, [...ids]),
          isNull(voucherUses.undoneAt),
        ),
      )
      .groupBy(voucherUses.voucherId);
    return rows;
  }

  /** Whether they ordered here before; a cancelled or expired order does not count. */
  async ordered(customer: VoucherCustomer): Promise<boolean> {
    const [before] = await this.db.tx
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.db.shopId),
          sql`${orders.status} not in ('cancelled', 'expired')`,
          this.theirs(customer),
        ),
      )
      .limit(1);
    return before !== undefined;
  }

  /** Writes the use of a checked voucher on its order. */
  async use(orderId: string, voucher: Quote['voucher'] | undefined): Promise<void> {
    if (!voucher) return;
    await this.db.tx.insert(voucherUses).values({
      orderId,
      tenantId: this.db.shopId,
      voucherId: voucher.id,
      amount: voucher.amount,
    });
  }

  /** The voucher that is on each of these orders. A cancelled order still says which one it had, if it did not give it up. */
  async on(orderIds: readonly string[]): Promise<ReadonlyMap<string, VoucherOnOrder>> {
    if (orderIds.length === 0) return new Map();
    const rows = await this.db.tx
      .select({ orderId: voucherUses.orderId, amount: voucherUses.amount, voucher: vouchers })
      .from(voucherUses)
      .innerJoin(vouchers, eq(vouchers.id, voucherUses.voucherId))
      .innerJoin(orders, eq(orders.id, voucherUses.orderId))
      .where(
        and(
          eq(voucherUses.tenantId, this.db.shopId),
          inArray(voucherUses.orderId, [...orderIds]),
          sql`(${voucherUses.undoneAt} is null or (${voucherUses.amount} > 0 and ${orders.status} in ('cancelled', 'expired')))`,
        ),
      );
    return new Map(
      rows.map((r) => {
        const { id, code, gives, title, minOrder } = voucherOf(r.voucher);
        return [r.orderId, { id, code, gives, title, minOrder, amount: r.amount }];
      }),
    );
  }

  /** The order's items changed: what its voucher saves follows. */
  async resize(orderId: string, kept: VoucherOnOrder | null, amount: number): Promise<void> {
    if (kept === null || kept.amount === amount) return;
    await this.db.tx.update(voucherUses).set({ amount }).where(this.of(orderId));
  }

  /** The order is over, or gave it up for a discount (then it saved nothing): somebody else can use it. */
  async giveBack(orderId: string, gaveUp = false): Promise<void> {
    await this.db.tx
      .update(voucherUses)
      .set({ undoneAt: sql`now()`, ...(gaveUp ? { amount: 0 } : {}) })
      .where(and(this.of(orderId), isNull(voucherUses.undoneAt)));
  }

  private of(orderId: string) {
    return and(eq(voucherUses.tenantId, this.db.shopId), eq(voucherUses.orderId, orderId));
  }

  /** The orders of this customer: their card's, and their mobile's. */
  private theirs({ memberId, phone }: VoucherCustomer) {
    return sql`(${orders.memberId} = ${memberId}::uuid or ${orders.customerPhone} = ${phone}::text)`;
  }
}

/** What an open order's items cost before a discount from the counter: a voucher makes place for one, a prize stays. */
export function leftForDiscount(view: {
  row: { subtotal: number; discount: number };
  given: { amount: number } | null;
  voucher: VoucherOnOrder | null;
}): number {
  const { subtotal, discount } = view.row;
  return view.voucher ? subtotal : subtotal - (discount - (view.given?.amount ?? 0));
}

/** The part of the discount every item of the order shares, for money back (T230). */
export const sharedDiscount = (view: {
  given: { amount: number } | null;
  voucher: VoucherOnOrder | null;
}): number =>
  sharedOff(view.given, view.voucher && { ...view.voucher, kind: view.voucher.gives.kind });
