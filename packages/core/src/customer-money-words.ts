// What a customer reads when money goes back to them (T230). Its own file, with only the words every shop page
// already carries: the sample shop writes these lines, and the owner's order words must not follow them into the
// customer's download (the 300 KB budget, T31).
import type { UsedVoucher } from './schemas/order.js';
import type { CardKind } from './schemas/ask-enums.js';
import type { PaymentMethod } from './schemas/enums.js';
import { words } from './words.js';

const isCash = (method: PaymentMethod) => method === 'cash' || method === 'cod';

const CARDS: Readonly<Record<CardKind, string>> = { senior: 'Senior', pwd: 'PWD' };

/**
 * What the discount row of an order says (T231): "Senior discount", and "Prize + Senior discount" when a prize is in
 * the same amount. Null = the plain word every row has: pesos off and prizes need no more.
 */
export function discountLabel(cards: readonly CardKind[], prize: number): string | null {
  if (cards.length === 0) return null;
  const kinds = [...new Set(cards)].sort((a, b) => b.localeCompare(a)).map((kind) => CARDS[kind]);
  return `${prize > 0 ? 'Prize + ' : ''}${kinds.join(' and ')} discount`;
}

/** The discount row of an order with a voucher (T241). */
export const voucherLabel = (code: string) => `Voucher ${code}`;

/** The delivery row when a voucher paid it: its fee is ₱0 on the order (T241). */
export const freeDeliveryLabel = (voucher: UsedVoucher | null | undefined): string | null =>
  voucher?.kind === 'delivery' && voucher.amount > 0 ? `Free delivery (${voucher.code})` : null;

/** What the customer reads on their order, and on their phone. */
export const customerMoneyWords = {
  givenBack: (amount: string, method: PaymentMethod) =>
    isCash(method)
      ? `We gave back ${amount} in cash.`
      : `We sent back ${amount} by ${words.shop.paymentMethod[method]}.`,
  // `ending`: the last numbers of the mobile it goes to; null once the shop deleted it.
  promised: (amount: string, ending: string | null) =>
    ending === null
      ? `We said we will send ${amount} to your number.`
      : `We will send ${amount} to your number ending ${ending}.`,
  refused: (amount: string) => `We did not send ${amount}. Message us if this is not right.`,
  push: {
    givenBack: (no: string, amount: string, method: PaymentMethod) =>
      isCash(method)
        ? `Order ${no}: ${amount} given back in cash. Not right? Message us.`
        : `Order ${no}: ${amount} sent back by ${words.shop.paymentMethod[method]}. Not right? Message us.`,
    promised: (no: string, amount: string) => `Order ${no}: we will send you ${amount}.`,
  },
} as const;
