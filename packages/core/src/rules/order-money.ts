// The rows behind an order's money (T226): one for each amount that came in or went back. The order keeps three
// copies (paid so far, refunded, given back for items) for its lists; these rules say what the rows add up to.
import type { GiveBackCause, OrderPaymentKind, PaymentMethod } from '../schemas/enums.js';
import { isTransfer } from './order-rules.js';

/** What the sums need of a row. */
export interface MoneyRow {
  kind: OrderPaymentKind;
  cause: GiveBackCause | null;
  method: PaymentMethod;
  amount: number;
  // The shop's account the customer paid to, for money sent.
  accountId: string | null;
}

/** What the rows say was paid so far, what went back with a cancel, and what went back for returned items. */
export function paidFromRows(rows: readonly Pick<MoneyRow, 'kind' | 'cause' | 'amount'>[]): {
  paid: number;
  refunded: number;
  returned: number;
} {
  let paid = 0;
  let refunded = 0;
  let returned = 0;
  for (const row of rows) {
    if (row.kind === 'payment') paid += row.amount;
    else if (row.cause === 'cancelled') refunded += row.amount;
    else if (row.cause === 'returned') returned += row.amount;
    else paid -= row.amount;
  }
  return { paid, refunded, returned };
}

/** What an order sold for: items that came back are no sale (T230). */
export function soldFor(order: { total: number; returnedAmount: number }): number {
  return order.total - order.returnedAmount;
}

export interface MoneyPart {
  method: PaymentMethod;
  amount: number;
  accountId: string | null;
}

/**
 * How `amount` goes back: the way it came, starting with the last way that was used. Cash is given back in cash and GCash is
 * sent back to GCash, so the drawer and each account keep the right total. `rows` is oldest first. Money the
 * rows don't show (an order from an older version of the app) goes back the way the order was paid.
 */
export function giveBackParts(
  rows: readonly MoneyRow[],
  amount: number,
  order: { paymentMethod: PaymentMethod },
): MoneyPart[] {
  // What is still in each place: payments in, less what already went back from there.
  const left: MoneyPart[] = [];
  for (const row of rows) {
    const place = left.find((p) => p.method === row.method && p.accountId === row.accountId);
    const change = row.kind === 'payment' ? row.amount : -row.amount;
    if (place) place.amount += change;
    else left.push({ method: row.method, amount: change, accountId: row.accountId });
  }
  const parts: MoneyPart[] = [];
  let rest = amount;
  for (const place of left.reverse()) {
    const take = Math.min(rest, Math.max(0, place.amount));
    if (take > 0) parts.push({ ...place, amount: take });
    rest -= take;
  }
  if (rest > 0) {
    const same = parts.find((p) => p.method === order.paymentMethod);
    if (same) same.amount += rest;
    else parts.push({ method: order.paymentMethod, amount: rest, accountId: null });
  }
  return parts;
}

/** The account a payment is written with: only money sent has one. */
export function paymentAccount(method: PaymentMethod, accountId: string | null): string | null {
  return isTransfer(method) ? accountId : null;
}
