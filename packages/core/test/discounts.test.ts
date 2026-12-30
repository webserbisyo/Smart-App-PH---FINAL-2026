import { describe, expect, it } from 'vitest';
import {
  AskInputSchema,
  cardEnding,
  discountLabel,
  DiscountInputSchema,
  discountOff,
  discountSum,
  OwnerOrderPayloadSchema,
  ShopKind,
  TAKES_CARDS,
} from '../src/index.js';

const cards = (n: number, people: number) => ({
  kind: 'cards' as const,
  percent: 20,
  people,
  cards: n,
});

describe('what a card takes off (T231)', () => {
  it('is 20% of the whole bill for somebody who eats alone', () => {
    expect(discountOff(cards(1, 1), 50_000)).toBe(10_000);
  });

  it('is 20% of the card holders’ own share of a bill for more people', () => {
    expect(discountOff(cards(1, 4), 100_000)).toBe(5_000);
    expect(discountOff(cards(2, 4), 100_000)).toBe(10_000);
    expect(discountOff(cards(4, 4), 100_000)).toBe(20_000);
  });

  it('goes up to the next whole peso, so it is never less than the law gives', () => {
    // 20% of 189 is 37.80.
    expect(discountOff(cards(1, 1), 18_900)).toBe(3_800);
    expect(discountOff(cards(1, 3), 18_900)).toBe(1_300);
    for (let left = 100; left < 40_000; left += 731) {
      for (const [n, people] of [
        [1, 1],
        [1, 3],
        [2, 7],
      ] as const) {
        const off = discountOff(cards(n, people), left);
        const law = (left * 20 * n) / (100 * people);
        expect(off).toBeGreaterThanOrEqual(Math.min(law, left));
        expect(off - law).toBeLessThan(100);
        expect(off % 100 === 0 || off === left).toBe(true);
      }
    }
  });

  it('never takes off more than there is', () => {
    expect(discountOff(cards(1, 1), 50)).toBe(50);
    expect(discountOff(cards(1, 1), 0)).toBe(0);
    expect(discountOff({ kind: 'pesos', amount: 30_000, from: null }, 25_000)).toBe(25_000);
    expect(discountOff({ kind: 'pesos', amount: 30_000, from: null }, 0)).toBe(0);
  });

  it('is offered by every kind of shop the law names, and each kind has an answer', () => {
    expect(ShopKind.map((kind) => TAKES_CARDS[kind])).toEqual([true, false]);
  });
});

describe('what a screen may send', () => {
  const card = { kind: 'senior', idNo: 'ab 12-3456', name: ' Maya Santos ' };

  it('saves a card number one way, however it was typed', () => {
    const input = DiscountInputSchema.parse({ kind: 'cards', people: 1, cards: [card] });
    expect(input).toEqual({
      kind: 'cards',
      people: 1,
      cards: [{ kind: 'senior', idNo: 'AB12-3456', name: 'Maya Santos' }],
    });
    expect(discountSum(input)).toEqual(cards(1, 1));
    expect(cardEnding('AB12-3-456')).toBe('3456');
  });

  it('refuses more cards than people, the same card twice, and a card without a number or a name', () => {
    const ok = (people: number, list: unknown[]) =>
      DiscountInputSchema.safeParse({ kind: 'cards', people, cards: list }).success;
    expect(ok(1, [card, { ...card, idNo: '99887' }])).toBe(false);
    expect(ok(2, [card, { ...card, idNo: '99887' }])).toBe(true);
    expect(ok(2, [card, { ...card, idNo: 'AB12-3456' }])).toBe(false);
    expect(ok(2, [card, { ...card, kind: 'pwd' }])).toBe(true);
    expect(ok(1, [{ ...card, idNo: '...1' }])).toBe(false);
    expect(ok(1, [{ ...card, name: ' ' }])).toBe(false);
    expect(ok(21, [card])).toBe(false);
    expect(ok(1, [])).toBe(false);
  });

  it('asks about an order or about a sale, never both and never neither', () => {
    const sale = OwnerOrderPayloadSchema.parse({
      type: 'walk_in',
      scheduledAt: null,
      lines: [{ itemId: 'a', variantId: 'b', optionIds: [], qty: 1, note: '' }],
      customer: { kind: 'guest', name: '', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
    });
    const ask = { cause: 'discount', amount: 30_000, why: 'suki', orderId: null, sale: null };
    expect(AskInputSchema.safeParse(ask).success).toBe(false);
    expect(AskInputSchema.safeParse({ ...ask, sale }).success).toBe(true);
    expect(AskInputSchema.safeParse({ ...ask, orderId: 'o' }).success).toBe(true);
    expect(AskInputSchema.safeParse({ ...ask, orderId: 'o', sale }).success).toBe(false);
  });
});

describe('a yes for pesos off', () => {
  const sum = discountSum({ kind: 'pesos', amount: 30_000, why: 'suki', askId: 'a' }, 124_000);
  it('is for that much at most, and gives a smaller sale less in the same measure', () => {
    expect(discountOff(sum, 124_000)).toBe(30_000);
    expect(discountOff(sum, 500_000)).toBe(30_000);
    expect(discountOff(sum, 100_000)).toBe(24_100);
    expect(discountOff(sum, 30_000)).toBe(7_200);
    expect(discountOff(sum, 300)).toBe(0);
  });
});

describe('the discount row of an order', () => {
  it('names the cards, and says when a prize is in it', () => {
    expect(discountLabel(['senior'], 0)).toBe('Senior discount');
    expect(discountLabel(['pwd', 'senior', 'senior'], 0)).toBe('Senior and PWD discount');
    expect(discountLabel(['pwd'], 9_900)).toBe('Prize + PWD discount');
    expect(discountLabel([], 9_900)).toBeNull();
  });
});
