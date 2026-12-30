// The full order summary as plain text (T154): one source for Copy order details, Continue in Messenger
// and the owner's Messenger button, so all three say the same thing. Never the customer's address or
// phone (privacy wall): the shop already has them, and the text can be pasted anywhere.
import { freeDeliveryLabel } from '../customer-money-words.js';
import { orderSummaryWords as W, slipStateWords as S } from '../order-summary-words.js';

export { receiptChatWords, receiptContactWords, slipStateWords } from '../order-summary-words.js';
import type { OrderReceipt, Totals } from '../schemas/order.js';
import { words } from '../words.js';
import { splitOf } from './downpayment.js';
import { formatPeso } from './money.js';
import { isPartPaid } from './order-rules.js';
import { receiptDate } from './time.js';

/**
 * The money rows of a paper slip (staging test, 12-08). The installed slip has one row after Subtotal:
 * the delivery fee when there is one, else the discount, so the slip reads like checkout. Only when an
 * order has both does the discount sit with the items, and Subtotal is always the sum of the rows above it.
 */
export interface SlipTotals {
  discountRow: number;
  subtotal: number;
  after: { kind: 'deliveryFee' | 'discount'; amount: number } | null;
}

export function slipTotals(t: Totals): SlipTotals {
  if (t.deliveryFee > 0) {
    return {
      discountRow: t.discount,
      subtotal: t.subtotal - t.discount,
      after: { kind: 'deliveryFee', amount: t.deliveryFee },
    };
  }
  return {
    discountRow: 0,
    subtotal: t.subtotal,
    after: t.discount > 0 ? { kind: 'discount', amount: -t.discount } : null,
  };
}

/** Lines past this many fold into "+ N more items", so a Messenger link stays short. */
export const SUMMARY_MAX_LINES = 15;

export type OrderSummaryInput = Pick<
  OrderReceipt,
  | 'orderNo'
  | 'type'
  | 'placedAt'
  | 'scheduledAt'
  | 'customerName'
  | 'lines'
  | 'totals'
  | 'paymentMethod'
  | 'paymentStatus'
  | 'paidAmount'
  | 'downpayment'
  | 'balanceMethod'
  | 'returnedAmount'
  | 'pickupCode'
  | 'rewardTitle'
  | 'discountLabel'
  | 'voucher'
  | 'note'
>;

/** "#012": the order number as the owner and customer see it. */
export function summaryOrderNo(orderNo: number): string {
  return `#${String(Math.max(1, Math.floor(orderNo))).padStart(3, '0')}`;
}

/** The payment state in words: an unpaid cash-on-delivery order reads "Pay on delivery". */
export function paymentStateWord(
  order: Pick<OrderReceipt, 'paymentMethod' | 'paymentStatus' | 'paidAmount'>,
): string {
  if (isPartPaid(order)) return words.shop.paymentStatus.part;
  return order.paymentStatus === 'unpaid' && order.paymentMethod === 'cod'
    ? words.shop.paymentStatus.unpaidCod
    : words.shop.paymentStatus[order.paymentStatus];
}

/** How the order was paid: "GCash", or "GCash + Cash" when the rest came another way (T195). */
export function paidWays(order: Pick<OrderReceipt, 'paymentMethod' | 'balanceMethod'>): string {
  const ways = [order.paymentMethod, order.balanceMethod ?? order.paymentMethod];
  return [...new Set(ways)].map((way) => words.shop.paymentMethod[way]).join(' + ');
}

export interface SlipState {
  /** What the order and its payment are now, in words (shown in capitals). */
  readonly word: string;
  /** Cancelled or expired: the slip hides its pickup code and receipt QR, so nobody shows it at the counter. */
  readonly void: boolean;
}

/**
 * The state line at the top of the customer's paper slip and saved picture (T170): Cancelled or Expired
 * first, otherwise the payment word the receipt already uses (Paid, Unpaid, To verify, Pay on delivery).
 */
export function slipState(
  order: Pick<OrderReceipt, 'status' | 'paymentMethod' | 'paymentStatus' | 'paidAmount'> & {
    readonly refund?: OrderReceipt['refund'] | undefined;
  },
): SlipState {
  if (order.status === 'cancelled') {
    const refunded = order.refund != null || order.paymentStatus === 'refunded';
    return { word: refunded ? S.cancelledRefunded : S.cancelled, void: true };
  }
  if (order.status === 'expired') return { word: S.expired, void: true };
  return { word: paymentStateWord(order), void: false };
}

/**
 * What stands under the total, with its words, for the receipt, the slip, the picture and the copy: the two
 * amounts of an order paid in parts (T195), or what went back for items that came back (T230).
 */
export function splitRows(
  order: Pick<
    OrderReceipt,
    'type' | 'paymentStatus' | 'paidAmount' | 'downpayment' | 'totals' | 'returnedAmount'
  >,
): { label: string; amount: string }[] {
  if (order.returnedAmount > 0)
    return [{ label: S.givenBack, amount: formatPeso(-order.returnedAmount) }];
  const split = splitOf({ ...order, total: order.totals.total });
  if (!split) return [];
  const D = words.shop.downpayment;
  return [
    { label: split.firstPaid ? D.paid : D.title, amount: formatPeso(split.first) },
    { label: D.rest(order.type), amount: formatPeso(split.rest) },
  ];
}

/** One receipt line's name with its version and add-ons: "Ube Milk Tea (Large) + Pearls, Cream". */
export function summaryLineName(line: OrderReceipt['lines'][number]): string {
  const parts = [line.name];
  if (line.variantLabel) parts.push(`(${line.variantLabel})`);
  if (line.optionLabels.length > 0) parts.push(`+ ${line.optionLabels.join(', ')}`);
  return parts.join(' ');
}

/** A tel: link with only the digits and a leading +, so every phone dials it. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function orderSummaryText(input: {
  readonly shopName: string;
  readonly order: OrderSummaryInput;
  readonly receiptUrl: string;
}): string {
  const { shopName, order, receiptUrl } = input;
  const t = order.totals;
  const when =
    order.scheduledAt && order.type !== 'walk_in' ? receiptDate(order.scheduledAt) : null;
  const shown = order.lines.slice(0, SUMMARY_MAX_LINES);
  const hidden = order.lines.length - shown.length;

  const items = shown.flatMap((line) => {
    const row = W.line(line.qty, summaryLineName(line), formatPeso(line.lineTotal));
    return line.note.trim() ? [row, W.lineNote(line.note.trim())] : [row];
  });
  if (hidden > 0) items.push(W.more(hidden));

  const free = freeDeliveryLabel(order.voucher);
  const money = [
    t.deliveryFee > 0 || t.discount > 0 ? W.subtotal(formatPeso(t.subtotal)) : null,
    t.deliveryFee > 0 ? W.deliveryFee(formatPeso(t.deliveryFee)) : null,
    free ? W.part(free, formatPeso(0)) : null,
    t.discount > 0 ? W.discount(formatPeso(t.discount), order.discountLabel) : null,
    order.rewardTitle ? W.reward(order.rewardTitle) : null,
    W.total(formatPeso(t.total)),
    ...splitRows(order).map((row) => W.part(row.label, row.amount)),
    W.payment(paidWays(order), paymentStateWord(order)),
  ];

  const blocks: (string | null)[][] = [
    [
      W.heading(shopName, summaryOrderNo(order.orderNo)),
      W.placed(receiptDate(order.placedAt)),
      W.how(words.shop.orderType[order.type], when),
      W.name(order.customerName),
    ],
    [...items, order.note?.trim() ? W.orderNote(order.note.trim()) : null],
    money,
    [W.code(order.pickupCode, order.type), W.receipt(receiptUrl)],
  ];
  return blocks
    .map((block) => block.filter((row): row is string => row !== null).join('\n'))
    .filter((block) => block.length > 0)
    .join('\n\n');
}

/**
 * The receipt paper colours (tokens.css --paper, --paper-foreground, light --muted-foreground and
 * --border-strong), for pictures drawn on the server where CSS variables don't exist (the saved receipt
 * image, T154). Keep in step with tokens.css.
 */
export const RECEIPT_PAPER = {
  paper: 'oklch(0.979 0.008 91.5)',
  ink: 'oklch(0.27 0 0)',
  muted: 'oklch(0.45 0 0)',
  rule: 'oklch(0.75 0 0)',
} as const;

/**
 * Pure black on white for the owner's ticket picture (T170): a thermal printer prints only black dots, so
 * any grey would come out speckled.
 */
export const PRINT_INK = {
  black: '#000000',
  white: '#ffffff',
} as const;
