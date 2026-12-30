// The shop's paper receipt as blocks, top to bottom (T234), moved here from the dashboard in T256 so the printer,
// the dashboard's Receipt window, the saved picture and the customer's slip on the storefront all read one source and
// can never disagree. Pure: no React, no drawing. The dashboard draws the blocks for its printer; the storefront draws
// them on the receipt page.
import { freeDeliveryLabel } from '../customer-money-words.js';
import { pointsWords } from '../points-words.js';
import { receiptWords } from '../receipt-words.js';
import type { OwnerOrder } from '../schemas/owner-orders.js';
import type { ReceiptLook, ReceiptSettings } from '../schemas/receipt.js';
import { orderChangeWords, ordersWords, words } from '../words.js';
import { balanceWay } from './downpayment.js';
import { formatPeso } from './money.js';
import { paidWays, paymentStateWord } from './order-summary.js';
import { isPartPaid } from './order-rules.js';
import { ownerPaymentWord } from './owner-home.js';
import { formatClock, formatManila, manilaDate } from './time.js';

/**
 * One paper from top to bottom, before anybody decides how it comes out: on a screen, as a picture, or as what a
 * receipt printer understands. Sizes are dots on the small 58 mm roll, the paper every shop starts with.
 */
export type TextSize = 16 | 18 | 20 | 24 | 26 | 40;

export type PrintBlock =
  | { kind: 'logo'; src: string }
  | {
      kind: 'text';
      text: string;
      size: TextSize;
      bold?: boolean;
      center?: boolean;
      indent?: boolean;
    }
  // A name that wraps on the left, an amount on the right.
  | { kind: 'pair'; left: string; right: string; size: TextSize; bold?: boolean }
  // Bold words in a thick frame: what the kitchen must not miss.
  | { kind: 'box'; text: string }
  | { kind: 'stamps'; have: number; goal: number }
  | { kind: 'qr'; value: string; label: string }
  | { kind: 'rule' }
  | { kind: 'gap'; size: number };

export type PrintDoc = readonly PrintBlock[];

/** One stamp on the card and the space after it, on the small roll. */
export const STAMP = { size: 28, gap: 8, perRow: 10 } as const;

/** The card in rows of ten, true for a stamp they have. */
export function stampRows(have: number, goal: number): boolean[][] {
  const rows: boolean[][] = [];
  for (let from = 0; from < goal; from += STAMP.perRow) {
    const length = Math.min(STAMP.perRow, goal - from);
    rows.push(Array.from({ length }, (_, i) => from + i < have));
  }
  return rows;
}

/** Size, then each add-on, then the line's own note: one indented line each on the printed ticket (T131). */
export function lineDetails(
  line: Pick<OwnerOrder['lines'][number], 'variantLabel' | 'optionLabels' | 'note'>,
): string[] {
  const details: string[] = [];
  if (line.variantLabel) details.push(line.variantLabel);
  for (const option of line.optionLabels) details.push(`+ ${option}`);
  const note = line.note.trim();
  if (note) details.push(ordersWords.print.lineNote(note));
  return details;
}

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

/** A cancelled or expired order: its ticket hides the pickup code so nobody hands it over (T170). */
export function ticketIsVoid(order: Pick<OwnerOrder, 'status'>): boolean {
  return order.status === 'cancelled' || order.status === 'expired';
}

/** Whether somebody still has to say the code at the counter: not for a void order, nor a walk-in already handed over. */
export function ticketShowsCode(order: Pick<OwnerOrder, 'status' | 'type'>): boolean {
  return !ticketIsVoid(order) && !(order.type === 'walk_in' && order.status === 'completed');
}

/** "#012": the order number as the owner and customer see it. */
export function orderNoLabel(orderNo: number): string {
  return `#${String(orderNo).padStart(3, '0')}`;
}

/**
 * The part of an order the receipt reads. The owner's order and the customer's receipt both fit, so the sample in
 * Settings needs no made-up customer or chat. Who took it and the member's card are left out where nobody knows them.
 */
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
> & {
  takenBy?: OwnerOrder['takenBy'] | undefined;
  memberStamps?: OwnerOrder['memberStamps'] | undefined;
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
