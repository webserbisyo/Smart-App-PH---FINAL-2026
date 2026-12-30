import { describe, expect, it } from 'vitest';
import { fairPoints, offPrize, shareOf, sorted, stampWorth } from './points-draft';

const card = {
  rule: { minOrderTotal: 0, stampsNeeded: 10, welcomeStamps: 1, maxEarned: 1, period: 'day' },
  reward: {
    kind: 'discount',
    title: '₱100 off',
    description: null,
    image: null,
    amount: 10_000,
    itemId: null,
    variantId: null,
    quantityTotal: null,
    quantityLeft: null,
    onePerCustomer: false,
  },
} as const;

describe('points the editor suggests', () => {
  it('gives back ₱5 for every ₱100 spent', () => {
    const points = fairPoints(10_000, 50, []);
    expect(points).toBe(40);
    expect(shareOf(10_000, points, 50)).toBe(5);
  });

  it('never suggests a number another prize has', () => {
    expect(fairPoints(10_000, 50, [{ points: 40 }, { points: 45 }])).toBe(50);
  });

  it('makes a full stamp card enough for the first prize', () => {
    const state = { pesosPerPoint: 50, prizes: [offPrize(20_000, 95)] };
    expect(stampWorth(card, [], state) * card.rule.stampsNeeded).toBeGreaterThanOrEqual(95);
  });

  it('keeps the smallest prize first', () => {
    expect(sorted([offPrize(20_000, 80), offPrize(10_000, 40)]).map((p) => p.points)).toEqual([
      40, 80,
    ]);
  });
});
