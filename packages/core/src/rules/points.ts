// Points (T240): a shop gives stamps or points, never both. A stamp card has one goal and one prize; points have up to six
// prizes, and a member picks which one to use.
import type { LoyaltyUnit } from '../schemas/enums.js';
import type { PointPrize, PointsCard, StampRule } from '../schemas/loyalty.js';

export interface LoyaltyCard {
  rule: Pick<StampRule, 'stampsNeeded'>;
  points?: PointsCard | null | undefined;
}

export function unitOf(card: LoyaltyCard): LoyaltyUnit {
  return card.points ? 'point' : 'stamp';
}

/** What a member needs for a first prize: the stamps on the card, or the points of the cheapest prize. */
export function goalOf(card: LoyaltyCard): number {
  if (!card.points) return card.rule.stampsNeeded;
  return Math.min(...card.points.prizes.map((p) => p.points), 5000);
}

/**
 * Where a balance stands on the way to the first prize: a stamp card has one step for each stamp, points have ten. The
 * last step is "enough".
 */
export const POINT_STEPS = 10;

export function stepsOf(card: LoyaltyCard): number {
  return card.points ? POINT_STEPS : card.rule.stampsNeeded;
}

export function stepOf(card: LoyaltyCard, balance: number): number {
  const goal = goalOf(card);
  if (balance >= goal) return stepsOf(card);
  return card.points ? Math.floor((balance * POINT_STEPS) / goal) : balance;
}

/** The points for an order: whole points only, on what was really paid for the items (never the delivery fee). */
export function pointsFor(points: Pick<PointsCard, 'pesosPerPoint'>, paidForItems: number): number {
  return Math.max(0, Math.floor(paidForItems / 100 / points.pesosPerPoint));
}

/** The prize a member can use now, or null: the balance is too low, or the owner took it off meanwhile. */
export function prizeFor(
  points: Pick<PointsCard, 'prizes'>,
  prizeId: string | null | undefined,
  balance: number,
): PointPrize | null {
  return points.prizes.find((p) => p.id === prizeId && p.points <= balance) ?? null;
}

/** The first prize that is still out of reach, or null when a member has enough for all of them. */
export function nextPrize<P extends { points: number }>(
  points: { prizes: readonly P[] },
  balance: number,
): P | null {
  return points.prizes.find((p) => p.points > balance) ?? null;
}

/** The points that go back when items come back: the same share as their money, so all of it takes all of them. */
export function pointsBack(earned: number, paidForItems: number, moneyBack: number): number {
  if (paidForItems <= 0) return 0;
  return Math.floor((earned * Math.min(moneyBack, paidForItems)) / paidForItems);
}
