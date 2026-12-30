import {
  freeDeliveryLabel,
  formatClock,
  formatManila,
  formatPeso,
  manilaDate,
  orderChangeWords,
  type OwnerOrder,
  type ReceiptLook,
  type ReceiptSettings,
  receiptWords,
  words,
  pointsWords,
} from '@smartapp/core';
import { paidWays, paymentStateWord } from '@smartapp/core/rules/order-summary';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import {
  lineDetails,
  ticketIsVoid,
  ticketShowsCode,
  ticketStateLine,
} from '../orders/ticket-lines.js';
import type { PrintBlock, PrintDoc, TextSize } from './print-doc.js';

/** The part of an order the receipt reads, so the sample in Settings needs no made-up customer or chat. */
export type ReceiptOrder = Pick<
  OwnerOrder,
  | 'orderNo'
  | 'type'
  | 'status'
  | 'placedAt'
  | 'dueAt'
  | 'scheduledAt'
  | 'customerName'
  | 'totals'
  | 'discountLabel'
  | 'voucher'
  | 'rewardTitle'
  | 'paymentMethod'
  | 'balanceMethod'
  | 'paymentStatus'
  | 'paidAmount'
  | 'returnedAmount'
  | 'pickupCode'
  | 'takenBy'
  | 'memberStamps'
> & {
  lines: readonly Pick<
    OwnerOrder['lines'][number],
    'name' | 'variantLabel' | 'optionLabels' | 'note' | 'qty' | 'lineTotal'
  >[];
};

export interface ReceiptFacts {
  order: ReceiptOrder;
  shopName: string;
  // The shop's logo, when it has one.
  logo: string | null;
  // The shop's own page, for "Your app".
  shopUrl: string;
  settings: ReceiptSettings;
  // Cash handed over, known only right after the sale; 0 when nobody typed it.
  received?: number | undefined;
}

/** Where the QR goes; null when the shop picked none, or the link it needs was taken away since. */
export function receiptQrLink(
  look: ReceiptLook,
  settings: Pick<ReceiptSettings, 'reviewUrl' | 'facebookUrl'>,
  shopUrl: string,
): string | null {
  switch (look.qr) {
    case 'app':
      return shopUrl;
    case 'review':
      return settings.reviewUrl;
    case 'facebook':
      return settings.facebookUrl;
    case 'none':
      return null;
  }
}

/** "Mika" for Mika Santos: a customer reads it, so never the whole name. Nothing when the owner took it. */
function servedBy(order: ReceiptOrder): string | null {
  if (order.takenBy?.kind !== 'staff') return null;
  return order.takenBy.person.name.trim().split(/\s+/)[0] || null;
}

/** The shop's receipt for one order (T234), top to bottom, with only what the owner left on. */
export function receiptDoc({
  order,
  shopName,
  logo,
  shopUrl,
  settings,
  received = 0,
}: ReceiptFacts): PrintDoc {
  const { look } = settings;
  const P = receiptWords.paper;
  const doc: PrintBlock[] = [];
  const pair = (left: string, right: string, size: TextSize, bold = false) =>
    doc.push({ kind: 'pair', left, right, size, bold });
  const middle = (text: string, size: TextSize, bold = false) =>
    doc.push({ kind: 'text', text, size, bold, center: true });
  const rule = () => doc.push({ kind: 'rule' });
  const isVoid = ticketIsVoid(order);

  if (look.logo && logo) doc.push({ kind: 'logo', src: logo });
  middle(shopName, 26, true);
  if (look.address && settings.address) middle(settings.address, 16);

  rule();
  const type = words.shop.orderType[order.type];
  pair(P.order(orderNoLabel(order.orderNo), type), formatClock(order.placedAt), 18);
  const by = look.served ? servedBy(order) : null;
  const day = formatManila(order.placedAt, 'full');
  if (by) pair(P.served(by), day, 18);
  else doc.push({ kind: 'text', text: day, size: 18 });
  const name = order.customerName.trim();
  if (name && name !== orderChangeWords.walkIn)
    doc.push({ kind: 'text', text: P.for(name), size: 18 });
  if (order.scheduledAt && order.type !== 'walk_in' && !isVoid)
    doc.push({
      kind: 'text',
      text: P.when(type, dayOrClock(order.scheduledAt, order.placedAt)),
      size: 18,
      bold: true,
    });
  if (isVoid) {
    doc.push({ kind: 'gap', size: 6 });
    doc.push({ kind: 'box', text: ticketStateLine(order) });
  }

  rule();
  for (const line of order.lines) {
    pair(`${line.qty}× ${line.name}`, formatPeso(line.lineTotal), 20);
    for (const detail of lineDetails(line))
      doc.push({ kind: 'text', text: detail, size: 16, indent: true });
    doc.push({ kind: 'gap', size: 4 });
  }
  if (order.rewardTitle) doc.push({ kind: 'text', text: P.prize(order.rewardTitle), size: 18 });

  rule();
  const { subtotal, discount, deliveryFee, total } = order.totals;
  if (discount > 0 || deliveryFee > 0) pair(P.subtotal, formatPeso(subtotal), 18);
  if (discount > 0) pair(order.discountLabel ?? P.discount, formatPeso(-discount), 18);
  const free = freeDeliveryLabel(order.voucher);
  if (deliveryFee > 0 || free) pair(free ?? P.delivery, formatPeso(deliveryFee), 18);
  pair(P.total, formatPeso(total), 24, true);
  if (order.returnedAmount > 0) pair(P.givenBack, formatPeso(-order.returnedAmount), 18);
  if (!isVoid) doc.push(...payment(order, received));

  if (ticketShowsCode(order) && order.status !== 'completed') {
    rule();
    middle(P.code(order.type === 'delivery'), 18);
    middle(order.pickupCode, 40, true);
  }

  if (look.stamps && order.memberStamps && !isVoid) {
    const { have, goal, unit } = order.memberStamps;
    rule();
    if (unit === 'point') {
      const words = pointsWords.receipt;
      middle(words.line(have), 18, true);
      middle(have >= goal ? words.ready : words.more(goal - have), 16);
    } else {
      middle(P.stamps(have, goal), 18, true);
      doc.push({ kind: 'gap', size: 6 }, { kind: 'stamps', have, goal });
      if (have >= goal) middle(P.ready, 16);
    }
  }

  const link = receiptQrLink(look, settings, shopUrl);
  if (look.qr !== 'none' && link) {
    const under = receiptWords.qr.under[look.qr];
    rule();
    doc.push({ kind: 'qr', value: link, label: under }, { kind: 'gap', size: 8 });
    middle(under, 18, true);
  }
  const last = look.lastLine.trim();
  if (last) {
    if (look.qr === 'none' || !link) rule();
    else doc.push({ kind: 'gap', size: 8 });
    middle(last, 20, true);
  }
  doc.push({ kind: 'gap', size: 8 });
  middle(P.footer, 16);
  return doc;
}

/** "3 PM" on the day it was ordered, "Sat 2 Jan, 3 PM" on any other. */
function dayOrClock(value: string, orderedAt: string): string {
  return manilaDate(value) === manilaDate(orderedAt) ? formatClock(value) : formatManila(value);
}

/** What was paid and what is left. The cash handed over and the change only stand on the receipt of the sale itself. */
function payment(order: ReceiptOrder, received: number): PrintBlock[] {
  const P = receiptWords.paper;
  const { total } = order.totals;
  const way = paidWays(order);
  const row = (left: string, right: string, bold = false): PrintBlock => ({
    kind: 'pair',
    left,
    right,
    size: bold ? 20 : 18,
    bold,
  });
  switch (order.paymentStatus) {
    case 'paid':
      return received > total
        ? [row(P.paid(way, formatPeso(received)), P.change(formatPeso(received - total)))]
        : [row(way, formatPeso(order.paidAmount || total))];
    case 'unpaid': {
      const left = Math.max(0, total - order.paidAmount);
      return [
        ...(order.paidAmount > 0 ? [row(way, formatPeso(order.paidAmount))] : []),
        ...(left > 0 ? [row(P.left, formatPeso(left), true)] : []),
      ];
    }
    case 'pending':
    case 'refunded':
      return [row(way, paymentStateWord(order))];
  }
}
