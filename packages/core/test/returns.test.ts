import { describe, expect, it } from 'vitest';
import {
  canReturnItems,
  isWholeOrder,
  paidForLines,
  returnAmount,
  returnWays,
  type PaidLine,
  type ReturnPick,
} from '../src/index.js';

const line = (id: string, qty: number, each: number, isReward = false): PaidLine => ({
  id,
  qty,
  lineTotal: qty * each,
  isReward,
});
const NONE = new Map<string, number>();
const pick = (lineId: string, qty = 1): ReturnPick => ({ lineId, qty });
const paid = (lines: readonly PaidLine[], discount: number) =>
  [...paidForLines(lines, discount).values()].map((l) => l.paid);

describe('what was paid for each line (T230)', () => {
  it('is the price without a discount', () => {
    expect(paid([line('a', 2, 18900), line('b', 1, 4500)], 0)).toEqual([37800, 4500]);
  });

  it('gives every line its share of a discount, in whole pesos, and always adds up', () => {
    const lines = [line('a', 1, 10000), line('b', 1, 10000), line('c', 1, 10000)];
    expect(paid(lines, 10000)).toEqual([6700, 6600, 6700]);
    expect(paid(lines, 10000).reduce((n, x) => n + x, 0)).toBe(20000);
  });

  it('uses centavos only when the order has some', () => {
    expect(paid([line('a', 1, 10050), line('b', 1, 10050)], 5000)).toEqual([7550, 7550]);
  });

  it('puts a free prize on its own line, not on the others', () => {
    expect(paid([line('free', 1, 9900, true), line('b', 1, 18900)], 9900)).toEqual([0, 18900]);
  });

  it('shares what is left of a discount once the prize is free', () => {
    expect(paid([line('free', 1, 10000, true), line('b', 1, 10000)], 12000)).toEqual([0, 8000]);
  });

  it('shares a discount from the counter over every line, and leaves the prize on its own (T231)', () => {
    // 99 free, then 20% of what was left (289) off both lines that cost something.
    const lines = [line('free', 2, 9900, true), line('b', 1, 19000)];
    const off = [...paidForLines(lines, 9900 + 5800, 5800).values()].map((l) => l.paid);
    expect(off).toEqual([7900, 15200]);
    expect(returnAmount(lines, 15700, NONE, [pick('free', 2), pick('b')], 5800)).toBe(23100);
  });

  it('is nothing when everything was free', () => {
    expect(paid([line('a', 1, 10000), line('b', 1, 5000)], 15000)).toEqual([0, 0]);
  });
});

describe('what a customer gets back (T230)', () => {
  const lines = [line('burger', 3, 18900), line('fries', 1, 6500)];

  it('is what they paid for what came back', () => {
    expect(returnAmount(lines, 0, NONE, [pick('burger')])).toBe(18900);
    expect(returnAmount(lines, 0, NONE, [pick('burger', 3), pick('fries')])).toBe(63200);
  });

  it('is never the menu price when there was a discount', () => {
    const all = [pick('burger', 3), pick('fries')];
    expect(returnAmount(lines, 5000, NONE, all)).toBe(63200 - 5000);
  });

  it('adds up to the same in parts as at once, whatever the discount', () => {
    for (const discount of [0, 100, 3333, 5000, 12345, 63200]) {
      let total = 0;
      const back = new Map<string, number>();
      for (const p of [pick('burger'), pick('fries'), pick('burger'), pick('burger')]) {
        const amount = returnAmount(lines, discount, back, [p]);
        expect(amount).not.toBeNull();
        expect(amount).toBeGreaterThanOrEqual(0);
        total += amount ?? 0;
        back.set(p.lineId, (back.get(p.lineId) ?? 0) + p.qty);
      }
      expect(total).toBe(63200 - discount);
    }
  });

  it('gives nothing for a free prize, and counts it last', () => {
    const withPrize = [line('burger', 3, 10000, true)];
    expect(returnAmount(withPrize, 10000, NONE, [pick('burger')])).toBe(10000);
    expect(returnAmount(withPrize, 10000, NONE, [pick('burger', 2)])).toBe(20000);
    expect(returnAmount(withPrize, 10000, NONE, [pick('burger', 3)])).toBe(20000);
    expect(returnAmount(withPrize, 10000, new Map([['burger', 2]]), [pick('burger')])).toBe(0);
  });

  it('refuses more than is left, a line of another order, the same line twice, and nothing', () => {
    expect(returnAmount(lines, 0, NONE, [pick('burger', 4)])).toBeNull();
    expect(returnAmount(lines, 0, new Map([['fries', 1]]), [pick('fries')])).toBeNull();
    expect(returnAmount(lines, 0, NONE, [pick('other')])).toBeNull();
    expect(returnAmount(lines, 0, NONE, [pick('burger'), pick('burger')])).toBeNull();
    expect(returnAmount(lines, 0, NONE, [pick('burger', 0)])).toBeNull();
  });

  it('knows when nothing of the order is left', () => {
    expect(isWholeOrder(lines, NONE, [pick('burger', 3), pick('fries')])).toBe(true);
    expect(isWholeOrder(lines, new Map([['burger', 3]]), [pick('fries')])).toBe(true);
    expect(isWholeOrder(lines, NONE, [pick('burger', 3)])).toBe(false);
  });
});

describe('the ways it can go back (T230)', () => {
  it('is each account they paid to, the last one first, and cash', () => {
    const rows = [
      { kind: 'payment', method: 'gcash' },
      { kind: 'payment', method: 'maya' },
      { kind: 'give_back', method: 'bank' },
    ] as const;
    expect(returnWays(rows, { paymentMethod: 'gcash' })).toEqual(['maya', 'gcash', 'cash']);
  });

  it('is only cash for cash and COD, and the order’s own way without rows', () => {
    expect(returnWays([{ kind: 'payment', method: 'cod' }], { paymentMethod: 'cod' })).toEqual([
      'cash',
    ]);
    expect(returnWays([], { paymentMethod: 'gcash' })).toEqual(['gcash', 'cash']);
  });
});

describe('when items can still come back (T230)', () => {
  const now = new Date('2027-01-31T04:00:00Z');
  const order = {
    status: 'completed',
    paymentStatus: 'paid',
    lastStepAt: '2027-01-30T04:00:00Z',
    lines: [{ qty: 2, back: 1 }],
  } as const;
  it('is after the order is finished and paid, for 30 days, while something is left', () => {
    expect(canReturnItems(order, now)).toBe(true);
    expect(canReturnItems({ ...order, status: 'ready' }, now)).toBe(false);
    expect(canReturnItems({ ...order, paymentStatus: 'refunded' }, now)).toBe(false);
    expect(canReturnItems({ ...order, lastStepAt: '2027-01-01T04:00:00Z' }, now)).toBe(false);
    expect(canReturnItems({ ...order, lines: [{ qty: 2, back: 2 }] }, now)).toBe(false);
  });
});
