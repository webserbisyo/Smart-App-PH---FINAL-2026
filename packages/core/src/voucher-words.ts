// Words for vouchers a customer reads, and the counter too (T241). Their own file: checkout loads them only when a voucher is
// used or looked for (T31).
import type { VoucherGives, VoucherWho } from './schemas/vouchers.js';
import type { VoucherProblem } from './schemas/voucher-enums.js';
import { formatPeso } from './rules/money.js';
import { receiptDate } from './rules/time.js';

export const VOUCHER_TITLE_MAX = 60;

/** What a voucher gives, in a few words: "₱50 off", "10% off, up to ₱100". */
export function voucherTitle(gives: VoucherGives, itemName: string | null): string {
  switch (gives.kind) {
    case 'pesos':
      return `${formatPeso(gives.amount)} off`;
    case 'percent':
      return gives.percent === 100
        ? `Free, up to ${formatPeso(gives.most)}`
        : `${gives.percent}% off, up to ${formatPeso(gives.most)}`;
    case 'item':
      return `Free ${itemName ?? 'item'}`.slice(0, VOUCHER_TITLE_MAX);
    case 'delivery':
      return 'Free delivery';
  }
}

/** A day as receipts write it: "Thu, Dec 31". */
export const voucherDay = (day: string) =>
  receiptDate(`${day}T04:00:00Z`).split(',').slice(0, 2).join(',');

const WHO: Readonly<Record<VoucherWho, string>> = {
  all: 'Everyone',
  members: 'Members',
  first: 'First order',
};

export const voucherWords = {
  title: 'Voucher',
  who: WHO,
  // Under the title of a ticket.
  from: (amount: string) => `Orders from ${amount}`,
  anyOrder: 'Any order',
  until: (day: string) => `Until ${voucherDay(day)}`,
  noEnd: 'No end date',
  // Checkout.
  pickTitle: 'Vouchers',
  pickBoth: 'Prizes and vouchers',
  pickLine: 'Type a code or pick one',
  pickOne: 'One for each order',
  code: 'Voucher code',
  placeholder: 'SUKI50',
  use: 'Use',
  using: 'Checking…',
  yours: 'For you',
  yourPrizes: 'Your prizes',
  none: 'Use nothing',
  saved: (amount: string) => `You save ${amount}`,
  change: 'Change',
  // Rewards and a link that brings a code.
  rewardsTitle: 'Vouchers for you',
  useIt: 'Order with it',
  linkTitle: 'You have a voucher',
  linkLine: (shop: string) => `It comes off at checkout when you order at ${shop}.`,
  linkMenu: 'See the menu',
  linkMeta: (shop: string) => `A voucher from ${shop}`,
} as const;

/**
 * Why a code does not work, with what to do next. `code` is the code as it is saved. `counter`: read by the person at the
 * counter, not by the customer.
 */
export function voucherNo(
  problem: {
    code: VoucherProblem;
    amount: number | null;
    day?: string | undefined;
    item?: { itemId: string } | undefined;
  },
  code: string,
  // The free item's name.
  itemName: string | null = null,
  counter = false,
): string {
  switch (problem.code) {
    case 'voucher_unknown':
      return counter
        ? `No voucher called ${code}. Check the letters.`
        : `We don’t have a code ${code}. Check the letters and try again.`;
    case 'voucher_ended':
      return problem.day ? `${code} ended on ${voucherDay(problem.day)}.` : `${code} is off now.`;
    case 'voucher_all_used':
      return `${code} is all used.`;
    case 'voucher_members':
      return counter
        ? `${code} is for members. Pick the member first.`
        : `${code} is for members. Log in or join free, then use it.`;
    case 'voucher_first':
      return counter
        ? `${code} is for a first order. This customer ordered before.`
        : `${code} is for your first order here.`;
    case 'voucher_who':
      return counter
        ? `${code} needs a name. Pick the member or type a mobile number.`
        : `Type your mobile number first, then use ${code}.`;
    case 'voucher_once':
      return counter ? `This customer already used ${code}.` : `You already used ${code}.`;
    case 'voucher_min':
      return `Add ${formatPeso(problem.amount ?? 0)} more to use ${code}.`;
    case 'voucher_item':
      return problem.item
        ? `Add ${itemName ?? 'the free item'} to the order to use ${code}.`
        : `The free item is sold out now, so ${code} can’t be used.`;
    case 'voucher_delivery':
      return `${code} is for delivery orders.`;
    case 'voucher_alone':
      return 'One prize or voucher for each order.';
  }
}
