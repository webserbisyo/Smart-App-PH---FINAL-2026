// The downpayment (T195): a shop can ask for part of the money ahead on orders booked for later, for
// caterers and cakes. Off by default: every order is paid in full. One place for the amount, so checkout,
// NestJS, the mock and the receipt always agree.
import type { OrderType, PaymentMethod, PaymentStatus } from '../schemas/enums.js';
import type { Downpayment, Storefront } from '../schemas/storefront.js';
import { isTransfer, paidStatusFor } from './order-rules.js';

/** The quick picks in Settings (20% since T204); anything else is typed under Other. */
export const DOWNPAYMENT_PICKS = [20, 30, 50] as const;

type PaysAhead = Pick<Storefront, 'payments'>;

/** A downpayment is sent before the order is made, so it needs a way to pay online. QR Ph needs its QR. */
export function takesTransfers(sf: PaysAhead): boolean {
  return sf.payments.some((p) => isTransfer(p.method) && (p.method !== 'qr_ph' || Boolean(p.qr)));
}

/** True when this order is paid ahead: the shop asks for it, the order is booked, and it can be sent. */
export function asksDownpayment(
  sf: PaysAhead & Pick<Storefront, 'downpayment'>,
  scheduledAt: string | null,
): boolean {
  return sf.downpayment !== null && scheduledAt !== null && takesTransfers(sf);
}

/** The part to send now, rounded up to a whole peso so nobody sends centavos. Never above the total. */
export function downpaymentAmount(rule: Downpayment, total: number): number {
  const raw = rule.kind === 'percent' ? (total * rule.value) / 100 : rule.value;
  return Math.min(total, Math.ceil(raw / 100) * 100);
}

/** What the customer sends now for this order, or null when the whole total is due as usual. */
export function downpaymentFor(
  sf: PaysAhead & Pick<Storefront, 'downpayment'>,
  scheduledAt: string | null,
  total: number,
): number | null {
  if (sf.downpayment === null || total <= 0 || !asksDownpayment(sf, scheduledAt)) return null;
  const amount = downpaymentAmount(sf.downpayment, total);
  return amount < total ? amount : null;
}

export interface MoneySoFar {
  total: number;
  paidAmount: number;
  downpayment: number | null;
}

/** The next amount the customer owes: the downpayment first, then whatever is left. */
export function amountDueNow(order: MoneySoFar): number {
  const left = Math.max(0, order.total - order.paidAmount);
  if (order.paidAmount > 0 || order.downpayment === null) return left;
  return Math.min(order.downpayment, left);
}

export interface MoneySplit {
  // The downpayment, or what was paid so far.
  first: number;
  firstPaid: boolean;
  rest: number;
}

/** The two amounts of an order paid in parts. Null for one payment, and once all of it is in. */
export function splitOf(order: MoneySoFar & { paymentStatus: PaymentStatus }): MoneySplit | null {
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') return null;
  const firstPaid = order.paidAmount > 0;
  const first = firstPaid ? order.paidAmount : order.downpayment;
  if (first === null || first >= order.total) return null;
  return { first, firstPaid, rest: order.total - first };
}

/** The way the rest is usually paid: cash to the rider on delivery, else cash at the counter. */
export function balanceWay(order: {
  type: OrderType;
  balanceMethod?: PaymentMethod | null | undefined;
}): PaymentMethod {
  return order.balanceMethod ?? (order.type === 'delivery' ? 'cod' : 'cash');
}

export interface PaymentColumns {
  paidAmount: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  downpayment: number | null;
  balanceMethod: PaymentMethod | null;
}

/**
 * What one more payment changes on an order (NestJS and the mock save the same thing). The first payment
 * keeps its own way to pay; when it is only a part, its amount is remembered as the downpayment and the
 * later one goes to `balanceMethod`, so Home can count each part where it was paid.
 */
export function afterPayment(
  order: MoneySoFar & Pick<PaymentColumns, 'paymentMethod' | 'balanceMethod'>,
  add: number,
  method: PaymentMethod,
): PaymentColumns {
  const paidAmount = order.paidAmount + add;
  const paymentStatus = paidStatusFor(order.total, paidAmount);
  return order.paidAmount === 0
    ? {
        paidAmount,
        paymentStatus,
        paymentMethod: method,
        downpayment: keptDownpayment(paidAmount, order.total),
        balanceMethod: null,
      }
    : {
        paidAmount,
        paymentStatus,
        paymentMethod: order.paymentMethod,
        downpayment: order.downpayment ?? order.paidAmount,
        balanceMethod: method,
      };
}

/** An edit can make an order smaller than its downpayment: then the whole total is simply due. */
export function keptDownpayment(downpayment: number | null, total: number): number | null {
  return downpayment !== null && downpayment < total ? downpayment : null;
}
