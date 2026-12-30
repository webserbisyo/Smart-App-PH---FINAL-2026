import {
  freeDeliveryLabel,
  type BoardOrder,
  formatPeso,
  formatPhPhone,
  ordersWords,
  type OwnerOrder,
} from '@smartapp/core';
import { slipStateWords } from '@smartapp/core/rules/order-summary';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import {
  clockOrDay,
  lineDetails,
  ticketPaymentLine,
  ticketShowsCode,
  ticketStateLine,
  ticketWho,
} from '../orders/ticket-lines.js';
import type { PrintBlock, PrintDoc } from './print-doc.js';

export interface TicketFacts {
  order: OwnerOrder;
  shopName: string;
  receiptUrl: string;
  now: Date;
  memberStamps?: BoardOrder['memberStamps'] | undefined;
}

/** The order ticket (T131, T170) as one paper: the same lines the browser prints from print-ticket.tsx. */
export function ticketDoc({
  order,
  shopName,
  receiptUrl,
  now,
  memberStamps,
}: TicketFacts): PrintDoc {
  const P = ordersWords.print;
  const doc: PrintBlock[] = [];
  const text = (value: string, size: 16 | 18 | 20 | 40, more: { bold?: boolean } = {}) =>
    doc.push({ kind: 'text', text: value, size, ...more });
  const middle = (value: string, size: 16 | 18 | 20 | 40, more: { bold?: boolean } = {}) =>
    doc.push({ kind: 'text', text: value, size, center: true, ...more });
  const rule = () => doc.push({ kind: 'rule' });
  const gap = (size: number) => doc.push({ kind: 'gap', size });

  middle(shopName.toUpperCase(), 20, { bold: true });
  rule();
  doc.push({
    kind: 'pair',
    left: orderNoLabel(order.orderNo),
    right: ordersWords.types[order.type].toUpperCase(),
    size: 40,
    bold: true,
  });
  gap(6);
  doc.push({ kind: 'box', text: ticketStateLine(order) });
  gap(8);
  text(P.due(clockOrDay(order.dueAt, now)), 20, { bold: true });
  text(P.placed(clockOrDay(order.placedAt, now)), 18);
  rule();
  const who = ticketWho(order, memberStamps);
  if (who) doc.push({ kind: 'pair', left: order.customerName, right: who, size: 20, bold: true });
  else text(order.customerName, 20, { bold: true });
  if (order.customerPhone) text(formatPhPhone(order.customerPhone), 18);
  if (order.type === 'delivery' && order.deliveryAddress) {
    text(P.deliverTo(order.deliveryAddress), 18);
  }
  rule();

  for (const line of order.lines) {
    doc.push({
      kind: 'pair',
      left: `${line.qty}x ${line.name}`,
      right: formatPeso(line.lineTotal),
      size: 20,
    });
    for (const detail of lineDetails(line))
      doc.push({ kind: 'text', text: detail, size: 18, indent: true });
    gap(4);
  }
  const { subtotal, deliveryFee, discount, total } = order.totals;
  const free = freeDeliveryLabel(order.voucher);
  if (deliveryFee > 0 || free) {
    doc.push({
      kind: 'pair',
      left: free ?? P.deliveryFee,
      right: formatPeso(deliveryFee),
      size: 20,
    });
  }
  const note = order.note?.trim();
  if (note || order.rewardTitle) {
    rule();
    if (note) text(P.note(note), 20, { bold: true });
    if (order.rewardTitle) text(P.prize(order.rewardTitle), 20, { bold: true });
  }
  rule();
  doc.push({
    kind: 'pair',
    left: P.subtotal,
    right: formatPeso(subtotal + deliveryFee),
    size: 18,
  });
  if (discount > 0) {
    doc.push({
      kind: 'pair',
      left: order.discountLabel ?? P.discount,
      right: formatPeso(-discount),
      size: 18,
    });
  }
  doc.push({ kind: 'pair', left: P.total, right: formatPeso(total), size: 24, bold: true });
  if (order.returnedAmount > 0) {
    doc.push({
      kind: 'pair',
      left: slipStateWords.givenBack,
      right: formatPeso(-order.returnedAmount),
      size: 18,
    });
  }
  rule();
  middle(ticketPaymentLine(order).toUpperCase(), 20, { bold: true });
  rule();

  doc.push({ kind: 'qr', value: receiptUrl, label: P.scan });
  gap(8);
  if (ticketShowsCode(order)) {
    middle(P.code(order.type), 18);
    middle(order.pickupCode, 40, { bold: true });
  }
  middle(P.scan, 18);
  gap(8);
  middle(P.footer, 16);
  return doc;
}
