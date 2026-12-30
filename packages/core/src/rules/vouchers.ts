// The rules of a voucher (T241): the mock and NestJS check and price one with these, so both answer the same.
import type { Voucher, VoucherGives, VoucherInput } from '../schemas/vouchers.js';
import type { Item } from '../schemas/catalog.js';
import type { UsedVoucher } from '../schemas/order.js';
import type { VoucherProblem } from '../schemas/voucher-enums.js';
import { manilaDate } from './time.js';

/** What checkout sends as the mobile number until the customer typed theirs, so prices show from the start. */
export const NO_PHONE_YET = '+639000000000';

/** What the shop knows about the one asking. */
export interface VoucherFacts {
  // Uses that still count: by everyone, and by this member or mobile.
  used: number;
  usedByThem: number;
  member: boolean;
  // Nobody typed a mobile and nobody is logged in, so "once each" can't be checked.
  unknown: boolean;
  // They ordered here before (a cancelled order does not count).
  ordered: boolean;
}

/** The code somebody typed: `voucher` is null when the shop has no such code. */
export interface VoucherAsk {
  voucher: Voucher | null;
  facts: VoucherFacts;
}

export type VoucherState = 'on' | 'off' | 'ended' | 'all_used';

/** Where a voucher stands today. Its last day counts whole, until midnight in Manila. */
export function voucherState(
  voucher: Pick<Voucher, 'on' | 'lastDay' | 'totalMax'>,
  used: number,
  now: Date,
): VoucherState {
  if (voucher.lastDay !== null && manilaDate(now) > voucher.lastDay) return 'ended';
  if (voucher.totalMax !== null && used >= voucher.totalMax) return 'all_used';
  return voucher.on ? 'on' : 'off';
}

export interface VoucherBasket {
  // What the items cost, before anything comes off.
  subtotal: number;
  lines: readonly { variantId: string }[];
  // The price of the free item's size; null when the menu does not sell it now.
  freePrice: number | null;
  // Null when it is not a delivery.
  deliveryFee: number | null;
  now: Date;
}

/** Why it does not work, as a price check says it (QuoteProblem). */
export interface VoucherNo {
  code: VoucherProblem;
  // How much more the items must cost (voucher_min).
  amount: number | null;
  km: null;
  // When it ended.
  day?: string;
  // The free item to add (voucher_item).
  item?: { itemId: string; variantId: string };
}

export type VoucherAnswer =
  // `off` comes off the items; `fee` is the delivery fee nobody pays. One of the two is always 0.
  { ok: true; off: number; fee: number } | { ok: false; problem: VoucherNo };

const no = (code: VoucherProblem, more: Partial<Omit<VoucherNo, 'code'>> = {}): VoucherAnswer => ({
  ok: false,
  problem: { code, amount: null, km: null, ...more },
});

/** Whether this code works on this basket for this customer, and what it takes off. */
export function applyVoucher({ voucher, facts }: VoucherAsk, basket: VoucherBasket): VoucherAnswer {
  if (!voucher) return no('voucher_unknown');
  const state = voucherState(voucher, facts.used, basket.now);
  if (state === 'ended') return no('voucher_ended', { day: voucher.lastDay ?? '' });
  if (state === 'all_used') return no('voucher_all_used');
  if (state === 'off') return no('voucher_ended');
  if (voucher.who === 'members' && !facts.member) return no('voucher_members');
  if (facts.unknown && (voucher.who === 'first' || voucher.eachMax !== null)) {
    return no('voucher_who');
  }
  if (voucher.who === 'first' && facts.ordered) return no('voucher_first');
  if (voucher.eachMax !== null && facts.usedByThem >= voucher.eachMax) return no('voucher_once');
  if (basket.subtotal < voucher.minOrder) {
    return no('voucher_min', { amount: voucher.minOrder - basket.subtotal });
  }
  const { gives } = voucher;
  if (gives.kind === 'delivery') {
    return basket.deliveryFee === null
      ? no('voucher_delivery')
      : { ok: true, off: 0, fee: basket.deliveryFee };
  }
  if (gives.kind === 'item') {
    const { itemId, variantId } = gives;
    // Sold out: there is nothing to add, and the words say so.
    if (basket.freePrice === null) return no('voucher_item');
    return !basket.lines.some((l) => l.variantId === variantId)
      ? no('voucher_item', { item: { itemId, variantId } })
      : { ok: true, off: Math.min(basket.freePrice, basket.subtotal), fee: 0 };
  }
  return { ok: true, off: voucherOff(gives, basket.subtotal), fee: 0 };
}

/** Pesos or a percent of the items. A percent goes down to whole pesos, so nobody counts centavos. */
export function voucherOff(
  gives: Extract<VoucherGives, { kind: 'pesos' | 'percent' }>,
  subtotal: number,
): number {
  if (gives.kind === 'pesos') return Math.min(gives.amount, subtotal);
  return Math.min(Math.floor((subtotal * gives.percent) / 10_000) * 100, gives.most, subtotal);
}

/**
 * What a voucher on an order saves after the order changed. It stays on the order: too small now, it saves nothing, and it is
 * back when the order grows again.
 */
export function resizedVoucher(
  voucher: Pick<Voucher, 'gives' | 'minOrder'>,
  basket: Omit<VoucherBasket, 'now'>,
): { off: number; fee: number } {
  if (basket.subtotal < voucher.minOrder) return { off: 0, fee: 0 };
  const { gives } = voucher;
  if (gives.kind === 'delivery') return { off: 0, fee: basket.deliveryFee ?? 0 };
  if (gives.kind === 'item') {
    const has = basket.lines.some((l) => l.variantId === gives.variantId);
    return { off: has ? Math.min(basket.freePrice ?? 0, basket.subtotal) : 0, fee: 0 };
  }
  return { off: voucherOff(gives, basket.subtotal), fee: 0 };
}

/** The most it can still cost the shop: every use that is left, at its highest. Null when there is no end to it. */
export function mostItCosts(
  voucher: Pick<VoucherInput, 'gives' | 'totalMax'>,
  used: number,
  prices: { item: number; delivery: number },
): number | null {
  if (voucher.totalMax === null) return null;
  const { gives } = voucher;
  const one =
    gives.kind === 'pesos'
      ? gives.amount
      : gives.kind === 'percent'
        ? gives.most
        : gives.kind === 'item'
          ? prices.item
          : prices.delivery;
  return one * Math.max(0, voucher.totalMax - used);
}

/** The part of an order's discount its items share: from the counter, and a voucher that is not a free item (T230). */
export function sharedOff(
  given: { amount: number } | null | undefined,
  voucher: Pick<UsedVoucher, 'kind' | 'amount'> | null | undefined,
): number {
  const shared = voucher?.kind === 'pesos' || voucher?.kind === 'percent' ? voucher.amount : 0;
  return (given?.amount ?? 0) + shared;
}

/** A voucher that is on an order already, and what it saves there now. */
export interface VoucherOnOrder extends Pick<
  Voucher,
  'id' | 'code' | 'gives' | 'title' | 'minOrder'
> {
  amount: number;
}

export const usedVoucher = (on: VoucherOnOrder): UsedVoucher => ({
  code: on.code,
  kind: on.gives.kind,
  title: on.title,
  amount: on.amount,
});

/** The voucher on New order and Edit order. An edited order keeps the one it has, worked out again. */
export function ownerVoucher(
  order: {
    kept: VoucherOnOrder | null;
    // The code typed at the counter, and what the shop knows about it.
    code: string | null | undefined;
    ask: VoucherAsk | null;
    // A prize or a discount is on the order too.
    other: boolean;
  },
  basket: VoucherBasket,
): {
  voucher: (UsedVoucher & { id: string }) | null;
  problem: VoucherNo | null;
  off: number;
  fee: number;
} {
  const none = { voucher: null, problem: null, off: 0, fee: 0 };
  const { kept, code, ask } = order;
  if (kept) {
    const now = resizedVoucher(kept, basket);
    const amount = now.off + now.fee;
    return { ...none, ...now, voucher: { ...usedVoucher(kept), id: kept.id, amount } };
  }
  if (!code) return none;
  if (order.other) {
    return { ...none, problem: { code: 'voucher_alone', amount: null, km: null } };
  }
  const found = ask?.voucher;
  const answer = ask && applyVoucher(ask, basket);
  if (!found || !answer) {
    return { ...none, problem: { code: 'voucher_unknown', amount: null, km: null } };
  }
  if (!answer.ok) return { ...none, problem: answer.problem };
  const { off, fee } = answer;
  const { id, title, gives } = found;
  return {
    ...none,
    off,
    fee,
    voucher: { id, code: found.code, kind: gives.kind, title, amount: off + fee },
  };
}

/** The line a voucher makes free, for its order lines; undefined when the order has no voucher. */
export const voucherGift = (gives: VoucherGives | undefined): string | null | undefined =>
  gives === undefined ? undefined : gives.kind === 'item' ? gives.variantId : null;

/** The price of a free item's size, or null while the menu does not sell it. */
export function freePrice(
  gives: VoucherGives | undefined,
  items: readonly Item[],
  open: (variant: Item['variants'][number]) => boolean,
): number | null {
  if (gives?.kind !== 'item') return null;
  const variant = items.flatMap((i) => i.variants).find((v) => v.id === gives.variantId);
  return variant && open(variant) ? variant.price : null;
}
