// The rows behind an order's money on sample data (T226): the same rows NestJS keeps in order_payments.
import type { Actor, GiveBackCause, OrderPayment, PaymentMethod } from '@smartapp/core';
import { giveBackParts, isTransfer } from '@smartapp/core';
import { paidOf, type OrderRecord } from './state';
import { mockActor } from './team-browser';
import { sampleWho } from './team-sample';

/**
 * The order's rows, oldest first. A sample order without any reads them from its own numbers, the way the
 * database copied the orders made before payments had their own rows.
 */
export function paymentsOf(o: OrderRecord): OrderPayment[] {
  if (o.payments) return o.payments;
  const r = o.receipt;
  const rows: OrderPayment[] = [];
  const paid = paidOf(o);
  if (paid > 0) {
    const photo = [...o.proofs].reverse().find((p) => p.status === 'approved');
    const done = r.events.find((e) => e.status === 'completed');
    rows.push({
      id: `${o.id}-pay-1`,
      kind: 'payment',
      cause: null,
      method: r.paymentMethod,
      amount: paid,
      at: photo?.uploadedAt ?? (isTransfer(r.paymentMethod) ? null : done?.at) ?? r.placedAt,
      by: sampleWho(o.slug, o.id, photo ? 'manager' : 'anyone'),
      photo: photo !== undefined,
      yes: null,
      back: null,
    });
  }
  if (r.refund)
    rows.push({
      id: `${o.id}-back-1`,
      kind: 'give_back',
      cause: 'cancelled',
      method: r.paymentMethod,
      amount: r.refund.amount,
      at: r.refund.at,
      by: sampleWho(o.slug, o.id, 'manager'),
      photo: false,
      yes: null,
      back: null,
    });
  return rows;
}

/** Money that came in. Call it before the order's own numbers change. */
export function addPayment(
  o: OrderRecord,
  row: { method: PaymentMethod; amount: number; at: string; photo?: boolean | undefined },
): void {
  const rows = paymentsOf(o);
  o.payments = [
    ...rows,
    {
      id: `${o.id}-pay-${rows.length + 1}`,
      kind: 'payment',
      cause: null,
      method: row.method,
      amount: row.amount,
      at: row.at,
      by: mockActor(),
      photo: row.photo ?? false,
      yes: null,
      back: null,
    },
  ];
}

/** Money that goes back, the way it came, or the one way somebody picked (T230). Call it before the order changes. */
export function addGiveBack(
  o: OrderRecord,
  row: {
    cause: GiveBackCause;
    amount: number;
    at: string;
    method?: PaymentMethod;
    yes?: Actor | null;
    back?: OrderPayment['back'];
  },
): void {
  const rows = paymentsOf(o);
  const parts = row.method
    ? [{ method: row.method, amount: row.amount }]
    : giveBackParts(
        rows.map((r) => ({ ...r, accountId: null })),
        row.amount,
        o.receipt,
      );
  o.payments = [
    ...rows,
    ...parts.map((p, i) => ({
      id: `${o.id}-back-${rows.length + 1 + i}`,
      kind: 'give_back' as const,
      cause: row.cause,
      method: p.method,
      amount: p.amount,
      at: row.at,
      by: mockActor(),
      photo: false,
      yes: row.yes ?? null,
      back: row.back ?? null,
    })),
  ];
}
