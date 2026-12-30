import { describe, expect, it } from 'vitest';
import {
  applyVoucher,
  mostItCosts,
  resizedVoucher,
  sharedOff,
  voucherNo,
  voucherState,
  voucherTitle,
  type Voucher,
  type VoucherAsk,
} from '../src/index.js';

const NOW = new Date('2026-12-29T04:00:00Z');
const voucher: Voucher = {
  id: 'v1',
  code: 'SUKI50',
  gives: { kind: 'pesos', amount: 5_000 },
  title: '₱50 off',
  minOrder: 30_000,
  who: 'all',
  eachMax: 1,
  totalMax: 10,
  lastDay: '2026-12-29',
  on: true,
};
const facts = { used: 0, usedByThem: 0, member: false, unknown: false, ordered: false };
const basket = {
  subtotal: 40_000,
  lines: [{ variantId: 'latte' }],
  freePrice: null,
  deliveryFee: null,
  now: NOW,
};
const ask = (over: Partial<Voucher> = {}, more: Partial<VoucherAsk['facts']> = {}): VoucherAsk => ({
  voucher: { ...voucher, ...over },
  facts: { ...facts, ...more },
});
const why = (a: VoucherAsk, b: Partial<typeof basket> = {}) => {
  const answer = applyVoucher(a, { ...basket, ...b });
  return answer.ok ? 'yes' : answer.problem.code;
};

describe('voucher rules (T241)', () => {
  it('its last day still counts, in Manila', () => {
    expect(voucherState(voucher, 0, new Date('2026-12-29T15:59:00Z'))).toBe('on');
    expect(voucherState(voucher, 0, new Date('2026-12-29T16:00:00Z'))).toBe('ended');
    expect(voucherState(voucher, 10, NOW)).toBe('all_used');
    expect(voucherState({ ...voucher, on: false }, 0, NOW)).toBe('off');
  });

  it('says the first thing that is in the way', () => {
    expect(why({ voucher: null, facts })).toBe('voucher_unknown');
    expect(why(ask({ on: false }))).toBe('voucher_ended');
    expect(why(ask({ who: 'members' }))).toBe('voucher_members');
    expect(why(ask({ who: 'members' }, { member: true }))).toBe('yes');
    expect(why(ask({ who: 'first' }, { ordered: true }))).toBe('voucher_first');
    expect(why(ask({}, { unknown: true }))).toBe('voucher_who');
    expect(why(ask({ eachMax: null }, { unknown: true }))).toBe('yes');
    expect(why(ask({}, { usedByThem: 1 }))).toBe('voucher_once');
    expect(applyVoucher(ask(), { ...basket, subtotal: 25_000 })).toMatchObject({
      problem: { code: 'voucher_min', amount: 5_000 },
    });
    const free = { gives: { kind: 'item', itemId: 'i', variantId: 'mocha' } } as const;
    expect(why(ask(free), { freePrice: 9_000 })).toBe('voucher_item');
    // It names the item, so checkout can add it.
    expect(applyVoucher(ask(free), { ...basket, freePrice: 9_000 })).toMatchObject({
      problem: { item: { itemId: 'i', variantId: 'mocha' } },
    });
    expect(why(ask({ gives: { kind: 'delivery' } }))).toBe('voucher_delivery');
  });

  it('takes off whole pesos, never more than the items cost', () => {
    const ten = ask({ gives: { kind: 'percent', percent: 10, most: 5_000 }, minOrder: 0 });
    expect(applyVoucher(ten, { ...basket, subtotal: 19_950 })).toMatchObject({
      off: 1_900,
      fee: 0,
    });
    expect(applyVoucher(ten, { ...basket, subtotal: 900_000 })).toMatchObject({ off: 5_000 });
    expect(applyVoucher(ask({ minOrder: 0 }), { ...basket, subtotal: 3_000 })).toMatchObject({
      off: 3_000,
    });
    const trip = applyVoucher(ask({ gives: { kind: 'delivery' } }), {
      ...basket,
      deliveryFee: 4_900,
    });
    expect(trip).toMatchObject({ off: 0, fee: 4_900 });
  });

  it('follows an order that changed', () => {
    expect(resizedVoucher(voucher, { ...basket, subtotal: 20_000 })).toEqual({ off: 0, fee: 0 });
    expect(resizedVoucher(voucher, basket)).toEqual({ off: 5_000, fee: 0 });
  });

  it('knows what it can still cost, and which part every item shares', () => {
    expect(mostItCosts(voucher, 4, { item: 0, delivery: 0 })).toBe(30_000);
    expect(mostItCosts({ ...voucher, totalMax: null }, 4, { item: 0, delivery: 0 })).toBeNull();
    expect(sharedOff({ amount: 700 }, null)).toBe(700);
    expect(sharedOff(null, { kind: 'percent', amount: 900 })).toBe(900);
    expect(sharedOff(null, { kind: 'item', amount: 900 })).toBe(0);
  });

  it('names a gift, and says what to do next', () => {
    expect(voucherTitle({ kind: 'percent', percent: 10, most: 10_000 }, null)).toBe(
      '10% off, up to ₱100',
    );
    expect(voucherNo({ code: 'voucher_min', amount: 5_000 }, 'SUKI50')).toBe(
      'Add ₱50 more to use SUKI50.',
    );
  });
});
