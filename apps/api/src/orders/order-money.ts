import { Inject, Injectable } from '@nestjs/common';
import {
  afterPayment,
  giveBackParts,
  isTransfer,
  paymentAccount,
  PaymentMethodEnum,
  returnWays,
  type GiveBackCause,
  type OrderPaymentKind,
  type PaymentMethod,
} from '@smartapp/core';
import { and, asc, eq } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { orderPayments, orders } from '../db/generated/schema.js';
import { Actors } from '../activity/actors.js';
import { GiveBackLimit } from './give-back-limit.js';
import { OpenDrawer } from './open-drawer.js';
import type { OrderView } from './order-reader.js';

export interface MoneyIn {
  orderId: string;
  method: PaymentMethod;
  amount: number;
  accountId?: string | null;
  proofId?: string | null;
  // When the money was taken; now unless a sale made without internet says so.
  at?: string;
  // Taken without internet, sent later (T177): the drawer that is open now may have been opened after it.
  offline?: boolean;
}

/**
 * The only writer of an order's money (T226): each amount gets its own row, and the order's three copies
 * (`paid_amount`, `refund_amount`, `returned_amount`) change in the same transaction. The callers hold the order's
 * lock, so two phones never record the same peso twice. A nightly check compares the copies with the rows.
 */
@Injectable()
export class OrderMoney {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(GiveBackLimit) private readonly limit: GiveBackLimit,
    @Inject(OpenDrawer) private readonly drawer: OpenDrawer,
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

  /**
   * Change handed back after an edit made a paid order smaller: the order is paid exactly again. `yes` is the
   * question it was asked with (T230); without one it counts against the person's own limit.
   */
  async giveChange(view: OrderView, amount: number, yes: string | null = null): Promise<void> {
    await this.goesBack(view, amount, 'smaller_order', yes);
    await this.db.tx
      .update(orders)
      .set({ paidAmount: view.row.paidAmount - amount })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
  }

  /**
   * Pesos off an order that was paid in full already (T231): the yes to them is the yes to this change too, once and
   * for exactly that much. Null when anything else on the order changed as well.
   */
  async yesOfDiscount(view: OrderView, amount: number): Promise<string | null> {
    const { given } = view;
    if (given?.kind !== 'pesos' || given.yes === null || amount !== given.amount) return null;
    const rows = await this.rows(view.id);
    const after = new Date(given.at).getTime();
    const paidBefore = rows
      .filter((r) => new Date(r.at).getTime() < after)
      .reduce((sum, r) => sum + (r.kind === 'payment' ? r.amount : -r.amount), 0);
    const { askId } = given.yes;
    const wasPaid = paidBefore === view.row.total + given.amount;
    return wasPaid && !rows.some((r) => r.askId === askId) ? askId : null;
  }

  /** A cancelled order gives back everything that was paid, also change that was still owed. */
  async refund(
    view: OrderView,
    reason: string,
    at: string,
    yes: string | null = null,
  ): Promise<void> {
    if (view.row.paidAmount <= 0) return;
    await this.goesBack(view, view.row.paidAmount, 'cancelled', yes, at);
    await this.refunded(view, reason, at);
  }

  /** Money of a cancelled order that was promised for later, sent now in one go (T230). */
  async sendRefund(
    view: OrderView,
    sent: { reason: string; method: PaymentMethod; at: string; yes: string },
  ): Promise<void> {
    await this.write([
      {
        orderId: view.id,
        kind: 'give_back',
        cause: 'cancelled',
        method: sent.method,
        amount: view.row.paidAmount,
        accountId: await this.accountOf(view, sent.method),
        at: sent.at,
        askId: sent.yes,
      },
    ]);
    await this.refunded(view, sent.reason, sent.at);
  }

  /** Money for items of a finished order (T230). What was paid stays as it was; what came back is kept beside it. */
  async giveItems(
    view: OrderView,
    back: { returnId: string; method: PaymentMethod; amount: number; yes: string | null },
  ): Promise<void> {
    if (back.yes === null) await this.limit.check(back.amount);
    await this.write([
      {
        orderId: view.id,
        kind: 'give_back',
        cause: 'returned',
        method: back.method,
        amount: back.amount,
        accountId: await this.accountOf(view, back.method),
        returnId: back.returnId,
        askId: back.yes,
      },
    ]);
    await this.db.tx
      .update(orders)
      .set({ returnedAmount: view.row.returnedAmount + back.amount })
      .where(and(eq(orders.tenantId, this.db.shopId), eq(orders.id, view.id)));
  }

  /** The ways this order's money can go back: how it was paid, and cash. */
  async waysBack(view: OrderView): Promise<PaymentMethod[]> {
    const rows = await this.rows(view.id);
    return returnWays(
      rows.map((r) => ({
        kind: r.kind === 'payment' ? 'payment' : 'give_back',
        method: PaymentMethodEnum.parse(r.method),
      })),
      { paymentMethod: view.receipt.paymentMethod },
    );
  }

  /** The shop's account the customer paid to that way, last; null when they never did. */
  private async accountOf(view: OrderView, method: PaymentMethod): Promise<string | null> {
    if (!isTransfer(method)) return null;
    const rows = await this.rows(view.id);
    return (
      rows.filter((r) => r.kind === 'payment' && r.method === method).at(-1)?.accountId ?? null
    );
  }

  private rows(orderId: string) {
    return this.db.tx
      .select()
      .from(orderPayments)
      .where(and(eq(orderPayments.tenantId, this.db.shopId), eq(orderPayments.orderId, orderId)))
      .orderBy(asc(orderPayments.at));
  }

  private async refunded(view: OrderView, reason: string, at: string): Promise<void> {
    await this.db.tx
      .update(orders)
      .set({
        paymentStatus: 'refunded',
        refundAmount: view.row.paidAmount,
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
    yes: string | null,
    at?: string,
  ): Promise<void> {
    if (yes === null) await this.limit.check(amount);
    const rows = await this.rows(view.id);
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
        askId: yes,
        ...(at ? { at } : {}),
      })),
    );
  }

  private async write(
    rows: readonly (MoneyIn & {
      kind: OrderPaymentKind;
      cause: GiveBackCause | null;
      returnId?: string;
      askId?: string | null;
    })[],
  ): Promise<void> {
    if (rows.length === 0) return;
    const who = await this.actors.current();
    // Cash goes in the open drawer, or comes out of it (T232). With none open it is written down all the same.
    const drawer = rows.some((r) => !isTransfer(r.method)) ? await this.drawer.hold() : null;
    const shifts = new Map<string, string | null>();
    for (const r of rows) {
      if (r.offline && r.at && !shifts.has(r.at))
        shifts.set(r.at, await this.drawerAt(drawer, r.at));
    }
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
        returnId: r.returnId ?? null,
        askId: r.askId ?? null,
        shiftId: isTransfer(r.method)
          ? null
          : r.offline && r.at
            ? (shifts.get(r.at) ?? null)
            : (drawer?.id ?? null),
        ...who,
        ...(r.at ? { at: r.at } : {}),
      })),
    );
  }

  /**
   * A sale made without internet belongs to the drawer that was open when it was made, also when that one is counted by
   * now (T236): its cash was in that count, so without the sale the drawer looks over by exactly that much. For money
   * taken now no time is compared: it waited for this drawer, and the two clocks are not the same.
   */
  private async drawerAt(
    open: { id: string; openedAt: string } | null,
    at: string,
  ): Promise<string | null> {
    if (open !== null && new Date(at) >= new Date(open.openedAt)) return open.id;
    return this.drawer.closedAt(at);
  }
}
