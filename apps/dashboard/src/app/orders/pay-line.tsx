import type { BoardOrder } from '@smartapp/core';
import { isPayLater, needsProofCheck, ordersWords } from '@smartapp/core';
import { cn } from 'cn';

const P = ordersWords.ticket.pay;

type PayOrder = Pick<
  BoardOrder,
  'type' | 'status' | 'paymentStatus' | 'paymentMethod' | 'paidAmount' | 'total'
>;

/** How the order is paid, in words and the tone that goes with it. */
export function payLine(order: PayOrder): { text: string; tone: 'good' | 'check' | 'plain' } {
  const method = ordersWords.ticket.methodShort[order.paymentMethod];
  if (order.paymentStatus === 'paid') return { text: P.paid(method), tone: 'good' };
  if (order.paymentStatus === 'refunded') return { text: P.refunded, tone: 'plain' };
  if (needsProofCheck(order)) return { text: P.toCheck(method), tone: 'check' };
  if (order.paidAmount > 0 && order.paidAmount < order.total) {
    return { text: P.part(method), tone: 'check' };
  }
  if (isPayLater(order.paymentMethod)) return { text: P.cash(order.type), tone: 'plain' };
  return { text: P.notPaid(method), tone: 'plain' };
}

/** The line under a total on a row (T193): "GCash · To check" in amber, "Cash · Paid" in green. */
export function PayLine({ order, className }: { order: PayOrder; className?: string | undefined }) {
  const { text, tone } = payLine(order);
  return (
    <span
      className={cn(
        'truncate text-xs font-semibold',
        tone === 'good'
          ? 'text-success-text'
          : tone === 'check'
            ? 'text-warning-text'
            : 'text-muted-foreground',
        className,
      )}
    >
      {text}
    </span>
  );
}
