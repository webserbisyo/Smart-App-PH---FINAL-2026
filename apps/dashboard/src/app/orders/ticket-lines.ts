import type { BoardOrder, OwnerOrder } from '@smartapp/core';
import {
  balanceWay,
  formatClock,
  formatManila,
  formatPeso,
  isPartPaid,
  manilaDate,
  ordersWords,
  ownerPaymentWord,
  pointsWords,
  words,
} from '@smartapp/core';

/** "12:04 AM" today, "Sat, Nov 29, 3:30 PM" on any other day. */
export function clockOrDay(value: string, now: Date): string {
  return manilaDate(value) === manilaDate(now)
    ? formatClock(value)
    : formatManila(value, 'datetime');
}

/** Beside the customer's name: Member n/goal from the board card, else Member or First order. */
export function ticketWho(
  order: Pick<OwnerOrder, 'isMember' | 'isFirstOrder'>,
  memberStamps: BoardOrder['memberStamps'] | undefined,
): string | null {
  if (memberStamps?.unit === 'point') return pointsWords.ticket(memberStamps.have);
  if (memberStamps) return ordersWords.print.memberStamps(memberStamps.have, memberStamps.goal);
  if (order.isMember) return ordersWords.ticket.member;
  if (order.isFirstOrder) return ordersWords.ticket.firstOrder;
  return null;
}

// Moved to core in T256 with the shop's receipt, which reads them too.
export { lineDetails, ticketIsVoid, ticketShowsCode } from '@smartapp/core/rules/receipt-paper';

type TicketPayment = Pick<
  OwnerOrder,
  'type' | 'paymentMethod' | 'balanceMethod' | 'paymentStatus' | 'paidAmount' | 'totals'
>;

/**
 * What the counter or rider still collects: unpaid cash or cash on delivery, or the rest after a downpayment
 * sent any way (T195); else 0.
 */
function owedInCash(order: TicketPayment): number {
  const collects =
    order.paymentMethod === 'cash' || order.paymentMethod === 'cod' || isPartPaid(order);
  const owed = order.totals.total - order.paidAmount;
  return order.paymentStatus === 'unpaid' && collects && owed > 0 ? owed : 0;
}

/**
 * The ticket's payment line beside the QR (T131): cash or cash on delivery not yet paid says what the counter
 * or rider still collects ("Cash · COLLECT ₱457", less any part already paid); everything else says the
 * method and its status ("GCash · Paid").
 */
export function ticketPaymentLine(order: TicketPayment): string {
  const owed = owedInCash(order);
  // What is left after a downpayment is collected in cash, whatever way the first part came.
  const way = isPartPaid(order) ? balanceWay(order) : order.paymentMethod;
  const method = words.shop.paymentMethod[way];
  if (owed > 0) return ordersWords.print.collect(method, formatPeso(owed));
  return ordersWords.print.payment(method, ownerPaymentWord(order.paymentStatus));
}

/**
 * The state box under the order number (T170), so the kitchen sees at a glance what it must not miss:
 * CANCELLED or EXPIRED first, then PAID, PAYMENT PHOTO TO CHECK, NOT PAID · COLLECT ₱x for cash, PART PAID ·
 * COLLECT ₱x after a downpayment (T195), or
 * NOT PAID YET · CHECK GCASH for an online payment that has not come in.
 */
export function ticketStateLine(order: TicketPayment & Pick<OwnerOrder, 'status'>): string {
  const S = ordersWords.print.state;
  if (order.status === 'cancelled') {
    return order.paymentStatus === 'refunded' ? S.cancelledRefunded : S.cancelled;
  }
  if (order.status === 'expired') return S.expired;
  switch (order.paymentStatus) {
    case 'paid':
      return S.paid;
    case 'refunded':
      return S.refunded;
    case 'pending':
      return S.checking;
    case 'unpaid': {
      const owed = owedInCash(order);
      if (owed > 0)
        return isPartPaid(order) ? S.part(formatPeso(owed)) : S.collect(formatPeso(owed));
      return S.notPaid(words.shop.paymentMethod[order.paymentMethod]);
    }
  }
}
