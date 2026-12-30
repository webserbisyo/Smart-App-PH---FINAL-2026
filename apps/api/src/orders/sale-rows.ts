import { Inject, Injectable } from '@nestjs/common';
import {
  homePayState,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  type HomeSale,
  type HomeSaleLine,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';

// One order as Home and Sales count it (T69, T233): the columns both read, so the two pages can never disagree.
export const SaleRowSchema = z.object({
  id: z.string(),
  due_at: z.string(),
  pay_by: z.string().nullable(),
  total: z.number(),
  type: OrderTypeEnum,
  status: OrderStatusEnum,
  payment_method: PaymentMethodEnum,
  payment_status: PaymentStatusEnum,
  payment_account_id: z.string().nullable(),
  paid_amount: z.number(),
  downpayment: z.number().nullable(),
  balance_method: PaymentMethodEnum.nullable(),
  member: z.boolean(),
  returned_amount: z.number(),
});
export type SaleRow = z.infer<typeof SaleRowSchema>;

export const SALE_COLUMNS = sql`o.id, o.due_at, o.pay_by, o.total, o.type, o.status, o.payment_method,
  o.payment_status, o.payment_account_id, o.paid_amount, o.downpayment, o.balance_method, o.returned_amount,
  o.member_id is not null as member`;

// Money for items that came back (T230), and the account it left.
const ReturnedSchema = z.object({
  method: PaymentMethodEnum,
  accountId: z.string().nullable(),
  amount: z.number(),
});
export type ReturnedMoney = z.infer<typeof ReturnedSchema>;

/** A list of ids for `= any(...::uuid[])`. */
export const uuidList = (rows: readonly { id: string }[]): string =>
  `{${rows.map((r) => r.id).join(',')}}`;

/** What `countsAsSale` asks about an order (H2). */
export function saleCheck(o: SaleRow) {
  return {
    status: o.status,
    paymentStatus: o.payment_status,
    paymentMethod: o.payment_method,
    expiresAt: o.status === 'placed' && o.payment_status === 'unpaid' && o.pay_by ? o.pay_by : null,
  };
}

export function saleOf<L extends HomeSaleLine>(
  o: SaleRow,
  returned: readonly ReturnedMoney[],
  lines: readonly L[],
): Omit<HomeSale, 'lines'> & { lines: readonly L[] } {
  return {
    dueAt: new Date(o.due_at).toISOString(),
    total: o.total - o.returned_amount,
    returned,
    type: o.type,
    method: o.payment_method,
    pay: homePayState(o.payment_status, o.payment_method),
    accountId: o.payment_account_id,
    paidAmount: o.paid_amount,
    downpayment: o.downpayment,
    balanceMethod: o.balance_method,
    member: o.member,
    lines,
  };
}

/** Where the money for items that came back left from, by order. */
@Injectable()
export class SaleMoney {
  constructor(@Inject(Db) private readonly db: Db) {}

  async returnedBy(
    orders: readonly { id: string }[],
  ): Promise<ReadonlyMap<string, ReturnedMoney[]>> {
    const out = new Map<string, ReturnedMoney[]>();
    if (orders.length === 0) return out;
    const found = await this.db.tx.execute(sql`
      select order_id, method, account_id as "accountId", amount
      from public.order_payments
      where tenant_id = ${this.db.shopId} and order_id = any(${uuidList(orders)}::uuid[])
        and cause = 'returned'`);
    for (const row of z.array(ReturnedSchema.extend({ order_id: z.string() })).parse(found.rows)) {
      const { order_id: orderId, ...money } = row;
      const list = out.get(orderId);
      if (list) list.push(money);
      else out.set(orderId, [money]);
    }
    return out;
  }
}

const TakerRowSchema = z.object({
  order_id: z.string(),
  by: z.string(),
  staff_id: z.string().nullable(),
});

/** Who took an order: whoever is on its first step. An order a customer made in the app is in no list. */
@Injectable()
export class SaleTakers {
  constructor(@Inject(Db) private readonly db: Db) {}

  async of(orders: readonly { id: string }[], owner: string): Promise<ReadonlyMap<string, string>> {
    if (orders.length === 0) return new Map();
    const found = await this.db.tx.execute(sql`
      select distinct on (e.order_id) e.order_id, e.by, e.staff_id
      from public.order_events e
      where e.tenant_id = ${this.db.shopId} and e.order_id = any(${uuidList(orders)}::uuid[])
        and e.status = 'placed'
      order by e.order_id, e.at`);
    return new Map(
      z
        .array(TakerRowSchema)
        .parse(found.rows)
        .filter((r) => r.by !== 'customer')
        // Before the team had logins every order at the counter was the owner's.
        .map((r) => [r.order_id, r.staff_id ?? owner]),
    );
  }
}
