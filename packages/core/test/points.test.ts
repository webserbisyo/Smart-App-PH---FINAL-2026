import { describe, expect, it } from 'vitest';
import {
  goalOf,
  isAlmost,
  nextPrize,
  pointsBack,
  pointsFor,
  prizeFor,
  rewardState,
  stepOf,
  stepsOf,
  type PointPrize,
} from '../src/index.js';

const prize = (id: string, points: number): PointPrize => ({
  id,
  points,
  kind: 'discount',
  amount: 5000,
  itemId: null,
  variantId: null,
  title: id,
  image: null,
});
const points = { pesosPerPoint: 50, perStamp: 10, prizes: [prize('small', 30), prize('big', 100)] };
const reward = {
  kind: 'discount',
  amount: 5000,
  itemId: null,
  variantId: null,
  title: '₱50 off',
  description: null,
  image: null,
  quantityTotal: 5,
  quantityLeft: 0,
  onePerCustomer: false,
} as const;
const card = { status: 'on', rule: { stampsNeeded: 10 }, reward, points } as const;

describe('points (T240)', () => {
  it('counts whole points on whole pesos, never below zero', () => {
    expect(pointsFor(points, 50_00)).toBe(1);
    expect(pointsFor(points, 99_99)).toBe(1);
    expect(pointsFor(points, 49_99)).toBe(0);
    expect(pointsFor(points, -100)).toBe(0);
    expect(pointsFor({ pesosPerPoint: 1 }, 1_234_56)).toBe(1234);
  });

  it('the goal is the cheapest prize, or the stamps on the card', () => {
    expect(goalOf(card)).toBe(30);
    expect(goalOf({ rule: { stampsNeeded: 10 } })).toBe(10);
  });

  it('a prize only when it is still there and the points are enough', () => {
    expect(prizeFor(points, 'big', 100)?.id).toBe('big');
    expect(prizeFor(points, 'big', 99)).toBeNull();
    expect(prizeFor(points, 'gone', 500)).toBeNull();
    expect(prizeFor(points, null, 500)).toBeNull();
    expect(nextPrize(points, 30)?.id).toBe('big');
    expect(nextPrize(points, 100)).toBeNull();
  });

  it('a stamp card that ran out of pieces never stops points prizes', () => {
    const member = { balance: 40, pendingStamps: 0 };
    expect(rewardState({ card, member })).toBe('ready');
    expect(rewardState({ card, member: { balance: 20, pendingStamps: 12 } })).toBe('pending');
    expect(rewardState({ card: { ...card, points: null }, member })).toBe('all_claimed');
  });

  it('ten steps to the first prize, and the last one is enough', () => {
    expect(stepsOf(card)).toBe(10);
    expect([0, 2, 3, 29, 30, 500].map((b) => stepOf(card, b))).toEqual([0, 0, 1, 9, 10, 10]);
    expect(stepOf({ rule: { stampsNeeded: 8 } }, 5)).toBe(5);
    expect(isAlmost(24, 30)).toBe(true);
    expect(isAlmost(23, 30)).toBe(false);
  });

  it('points go back in the share of the money, all of them with all of it', () => {
    expect(pointsBack(27, 1350, 150)).toBe(3);
    expect(pointsBack(27, 1350, 1350)).toBe(27);
    expect(pointsBack(27, 1350, 9999)).toBe(27);
    expect(pointsBack(5, 0, 100)).toBe(0);
  });
});
