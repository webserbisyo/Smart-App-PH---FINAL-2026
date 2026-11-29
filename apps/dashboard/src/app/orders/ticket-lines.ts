import type { OwnerOrder } from '@smartapp/core';
import { formatPeso, ordersWords, words } from '@smartapp/core';

/** Size, then each add-on, then the line's own note: one indented line each on the printed ticket (T131). */
export function lineDetails(line: OwnerOrder['lines'][number]): string[] {
  const details: string[] = [];
  if (line.variantLabel) details.push(line.variantLabel);
  for (const option of line.optionLabels) details.push(`+ ${option}`);
  const note = line.note.trim();
  if (note) details.push(ordersWords.print.lineNote(note));
  return details;
}

/**
 * The ticket's payment line (T131): cash or cash on delivery not yet paid says what the counter or rider
 * still collects ("Cash · COLLECT ₱457", less any part already paid); everything else says the method and
 * its status ("GCash · Paid").
 */
export function ticketPaymentLine(
  order: Pick<OwnerOrder, 'paymentMethod' | 'paymentStatus' | 'paidAmount' | 'totals'>,
): string {
  const method = words.shop.paymentMethod[order.paymentMethod];
  const owed = order.totals.total - order.paidAmount;
  const collects = order.paymentMethod === 'cash' || order.paymentMethod === 'cod';
  if (order.paymentStatus === 'unpaid' && collects && owed > 0) {
    return ordersWords.print.collect(method, formatPeso(owed));
  }
  return ordersWords.print.payment(method, words.shop.paymentStatus[order.paymentStatus]);
}
