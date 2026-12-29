import { Inject, Injectable } from '@nestjs/common';
import {
  afterPayment,
  giveBackParts,
  isTransfer,
  paymentAccount,
  PaymentMethodEnum,
  type GiveBackCause,
  type OrderPaymentKind,
  type PaymentMethod,
} from '@smartapp/core';
import { and, asc, eq } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { orderPayments, orders } from '../db/generated/schema.js';
import { Actors } from '../activity/actors.js';
import { GiveBackLimit } from './give-back-limit.js';
import type { OrderView } from './order-reader.js';

export interface MoneyIn {
  orderId: string;
  method: PaymentMethod;
  amount: number;
  accountId?: string | null;
  proofId?: string | null;
  // When the money was taken; now unless a sale made without internet says so.
  at?: string;
}

/**
 * The only writer of an order's money (T226): each amount gets its own row, and the order's two copies
 * (`paid_amount`, `refund_amount`) change in the same transaction. The callers hold the order's lock, so two
 * phones never record the same peso twice. A nightly check compares the copies with the rows.
 */
@Injectable()
export class OrderMoney {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(GiveBackLimit) private readonly limit: GiveBackLimit,
  ) {}

  /** The row of money taken as an order was made (New order, a sale made without internet). */
  async taken(money: MoneyIn): Promise<void> {
    if (money.amount <= 0) return;
    await this.write([{ ...money, kind: 'payment', cause: null }]);
  }

  /**
   * One more payment on an order (core `afterPayment`): its row, and what the order says about its money. The
   * account the customer chose stays while the first part came that way; money taken another way has none.
   */
  async take(view: OrderView, amount: number, method: PaymentMethod, proofId?: string) {
    const after = afterPayment(
      {
        total: view.row.total,
        paidAmount: view.row.paidAmount,
        downpayment: view.row.downpayment,
        paymentMethod: view.receipt.paymentMethod,
        balanceMethod: view.receipt.balanceMethod,
      },
      amount,
      method,
    );
    const sameWay = method === view.receipt.paymentMethod;
    if (amount > 0)
      await this.write([
        {
          orderId: view.id,
          kind: 'payment',
          cause: null,
          method,
          amount,
          accountId: sameWay ? view.row.paymentAccountId : null,
          // Only money sent has a photo.
          proofId: isTransfer(method) ? (proofId ?? null) : null,
        },
      ]);
    // Money is in, so the pay-by time ends: the order can start and never expires.
    await this.db.tx
      .update(orders)
      .set({
        ...after,
        payBy: null,
        ...(after.paymentMethod === view.receipt.paymentMethod ? {} : { paymentAccountId: null }),
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
  }

  /** Change handed back after an edit made a paid order smaller: the order is paid exactly again. */
  async giveChange(view: OrderView, amount: number): Promise<void> {
    await this.goesBack(view, amount, 'smaller_order');
    await this.db.tx
      .update(orders)
      .set({ paidAmount: view.row.paidAmount - amount })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
  }

  /** A cancelled order gives back everything that was paid, also change that was still owed. */
  async refund(view: OrderView, reason: string, at: string): Promise<void> {
    const paid = view.row.paidAmount;
    if (paid <= 0) return;
    await this.goesBack(view, paid, 'cancelled', at);
    await this.db.tx
      .update(orders)
      .set({
        paymentStatus: 'refunded',
        refundAmount: paid,
        refundReason: reason,
        refundedAt: at,
      })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
  }

  /** Money goes back the way it came: one row for each way. */
  private async goesBack(
    view: OrderView,
    amount: number,
    cause: GiveBackCause,
    at?: string,
  ): Promise<void> {
    await this.limit.check(amount);
    const rows = await this.db.tx
      .select()
      .from(orderPayments)
      .where(and(eq(orderPayments.tenantId, this.db.shopId), eq(orderPayments.orderId, view.id)))
      .orderBy(asc(orderPayments.at));
    const parts = giveBackParts(
      rows.map((r) => ({
        kind: r.kind === 'payment' ? 'payment' : 'give_back',
        cause: null,
        method: PaymentMethodEnum.parse(r.method),
        amount: r.amount,
        accountId: r.accountId,
      })),
      amount,
      { paymentMethod: view.receipt.paymentMethod },
    );
    await this.write(
      parts.map((part) => ({
        orderId: view.id,
        kind: 'give_back',
        cause,
        method: part.method,
        amount: part.amount,
        accountId: part.accountId,
        ...(at ? { at } : {}),
      })),
    );
  }

  private async write(
    rows: readonly (MoneyIn & { kind: OrderPaymentKind; cause: GiveBackCause | null })[],
  ): Promise<void> {
    if (rows.length === 0) return;
    const who = await this.actors.current();
    await this.db.tx.insert(orderPayments).values(
      rows.map((r) => ({
        tenantId: this.db.shopId,
        orderId: r.orderId,
        kind: r.kind,
        cause: r.cause,
        method: r.method,
        amount: r.amount,
        accountId: paymentAccount(r.method, r.accountId ?? null),
        proofId: r.proofId ?? null,
        ...who,
        ...(r.at ? { at: r.at } : {}),
      })),
    );
  }
}
