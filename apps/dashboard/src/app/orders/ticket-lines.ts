import type { BoardOrder, OwnerOrder } from '@smartapp/core';
import { formatClock, formatManila, manilaDate, ordersWords, pointsWords } from '@smartapp/core';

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
export {
  lineDetails,
  ticketIsVoid,
  ticketPaymentLine,
  ticketShowsCode,
  ticketStateLine,
} from '@smartapp/core/rules/receipt-paper';
