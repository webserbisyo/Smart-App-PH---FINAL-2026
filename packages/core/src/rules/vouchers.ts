// The rules of a voucher (T241): the mock and NestJS check and price one with these, so both answer the same.
import type { Voucher, VoucherGives, VoucherInput } from '../schemas/vouchers.js';
import { manilaDate } from './time.js';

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

export const VOUCHER_PROBLEMS = [
  'voucher_unknown',
  'voucher_ended',
  'voucher_all_used',
  'voucher_members',
  'voucher_first',
  'voucher_who',
  'voucher_once',
  'voucher_min',
  'voucher_item',
  'voucher_delivery',
  'voucher_alone',
] as const;
export type VoucherProblem = (typeof VOUCHER_PROBLEMS)[number];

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

export type VoucherAnswer =
  // `off` comes off the items; `fee` is the delivery fee nobody pays. One of the two is always 0.
  | { ok: true; off: number; fee: number }
  // `amount`: how much more the items must cost (voucher_min). `day`: when it ended.
  | { ok: false; code: VoucherProblem; amount: number | null; day: string | null };

const no = (
  code: VoucherProblem,
  amount: number | null = null,
  day: string | null = null,
): VoucherAnswer => ({ ok: false, code, amount, day });

/** Whether this code works on this basket for this customer, and what it takes off. */
export function useVoucher({ voucher, facts }: VoucherAsk, basket: VoucherBasket): VoucherAnswer {
  if (!voucher) return no('voucher_unknown');
  const state = voucherState(voucher, facts.used, basket.now);
  if (state === 'ended') return no('voucher_ended', null, voucher.lastDay);
  if (state === 'all_used') return no('voucher_all_used');
  if (state === 'off') return no('voucher_ended');
  if (voucher.who === 'members' && !facts.member) return no('voucher_members');
  if (facts.unknown && (voucher.who === 'first' || voucher.eachMax !== null)) {
    return no('voucher_who');
  }
  if (voucher.who === 'first' && facts.ordered) return no('voucher_first');
  if (voucher.eachMax !== null && facts.usedByThem >= voucher.eachMax) return no('voucher_once');
  if (basket.subtotal < voucher.minOrder) {
    return no('voucher_min', voucher.minOrder - basket.subtotal);
  }
  const { gives } = voucher;
  if (gives.kind === 'delivery') {
    return basket.deliveryFee === null
      ? no('voucher_delivery')
      : { ok: true, off: 0, fee: basket.deliveryFee };
  }
  if (gives.kind === 'item') {
    return basket.freePrice === null || !basket.lines.some((l) => l.variantId === gives.variantId)
      ? no('voucher_item')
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
