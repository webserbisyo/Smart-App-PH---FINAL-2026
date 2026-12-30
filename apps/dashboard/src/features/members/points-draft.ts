// The numbers behind the points editor (T240): what a prize gives back, prizes to start with, and what a stamp is worth.
import {
  formatPeso,
  pointsWords,
  type OwnerItem,
  type PointPrize,
  type PointsCard,
  type PointsDraft,
  type StampCardSettings,
} from '@smartapp/core';
import { freeItemReward, prizeWorth } from '@/app/stamp-card/card-cost';

export type DraftPrize = Omit<PointPrize, 'id'> & {
  // Set for a saved prize; `key` names a row either way.
  id: string | null;
  key: string;
};

export interface PointsState {
  pesosPerPoint: number;
  prizes: DraftPrize[];
}

export const POINT_STEP = 5;
const POINTS_MAX = 5000;
// What a new prize gives back: ₱5 for every ₱100 they spend.
const SHARE = 0.05;
export const EVERY_PICKS = [20, 50, 100] as const;
const EVERY_START = 50;

/** What a prize takes off or sells for, in centavos; null when the item is gone. */
export function worthOf(
  prize: Pick<PointPrize, 'kind' | 'amount' | 'itemId' | 'variantId'>,
  items: readonly OwnerItem[],
): number | null {
  if (prize.kind === 'discount') return prize.amount;
  const item = items.find((i) => i.id === prize.itemId);
  return item?.variants.find((v) => v.id === prize.variantId)?.price ?? null;
}

/** Centavos a member spends to reach this many points. */
export function spendFor(points: number, pesosPerPoint: number): number {
  return points * pesosPerPoint * 100;
}

/** What a prize gives back, as a percent of what they spent for it. */
export function shareOf(worth: number, points: number, pesosPerPoint: number): number {
  return (worth / spendFor(points, pesosPerPoint)) * 100;
}

/** The points that give back the usual share, rounded to a step and never a number another prize has. */
export function fairPoints(
  worth: number,
  pesosPerPoint: number,
  taken: readonly { points: number }[],
): number {
  const fair = worth / 100 / SHARE / pesosPerPoint;
  let points = Math.min(
    POINTS_MAX,
    Math.max(POINT_STEP, Math.round(fair / POINT_STEP) * POINT_STEP),
  );
  while (taken.some((p) => p.points === points)) points += POINT_STEP;
  return points;
}

// Two new prizes can be the same thing, so a row's name is only its turn.
let made = 0;
function newKey(): string {
  made += 1;
  return `new-${made}`;
}

export function itemPrize(item: OwnerItem, variantId: string | null, points: number): DraftPrize {
  const {
    title,
    itemId,
    variantId: size,
    image,
  } = freeItemReward(item, variantId, EMPTY_REWARD, pointsWords.addPrize.itemTitle);
  return {
    id: null,
    key: newKey(),
    points,
    kind: 'free_item',
    amount: null,
    itemId,
    variantId: size,
    title,
    image,
  };
}

const EMPTY_REWARD = {
  kind: 'free_item',
  title: '',
  description: null,
  image: null,
  amount: null,
  itemId: null,
  variantId: null,
  quantityTotal: null,
  quantityLeft: null,
  onePerCustomer: false,
} as const;

export function offPrize(amount: number, points: number): DraftPrize {
  return {
    id: null,
    key: newKey(),
    points,
    kind: 'discount',
    amount,
    itemId: null,
    variantId: null,
    title: pointsWords.addPrize.offTitle(formatPeso(amount)),
    image: null,
  };
}

export function stateOf(points: PointsCard): PointsState {
  return {
    pesosPerPoint: points.pesosPerPoint,
    prizes: points.prizes.map((p) => ({ ...p, key: p.id })),
  };
}

/** Prizes to start with: a cheap item, ₱100 off, and something worth coming back for. */
export function startingState(items: readonly OwnerItem[]): PointsState {
  const sold = items
    .filter((i) => i.status === 'active' && i.variants.length > 0)
    .sort((a, b) => a.basePrice - b.basePrice);
  const small = sold[Math.floor(sold.length * 0.2)];
  const big = sold[Math.floor(sold.length * 0.75)];
  const prizes: DraftPrize[] = [];
  const add = (worth: number, make: (points: number) => DraftPrize) =>
    prizes.push(make(fairPoints(worth, EVERY_START, prizes)));
  if (small) add(small.basePrice, (n) => itemPrize(small, null, n));
  add(10_000, (n) => offPrize(10_000, n));
  if (big && big !== small) add(big.basePrice, (n) => itemPrize(big, null, n));
  return { pesosPerPoint: EVERY_START, prizes: sorted(prizes) };
}

export function sorted(prizes: readonly DraftPrize[]): DraftPrize[] {
  return [...prizes].sort((a, b) => a.points - b.points);
}

/**
 * What a stamp should become when a shop changes over: a full card gives as many points as its prize is worth, and
 * always enough for the first prize, so nobody loses a reward they earned.
 */
export function stampWorth(
  card: Pick<StampCardSettings, 'rule' | 'reward'>,
  items: readonly OwnerItem[],
  state: PointsState,
): number {
  const { stampsNeeded } = card.rule;
  const first = Math.min(...state.prizes.map((p) => p.points), POINTS_MAX);
  const reward =
    prizeWorth(
      card.reward,
      items.find((i) => i.id === card.reward.itemId),
    ) ?? 0;
  const fair = Math.round(reward / 100 / SHARE / state.pesosPerPoint / stampsNeeded);
  return Math.min(100, Math.max(1, Math.ceil(first / stampsNeeded), fair));
}

export function toDraft(state: PointsState, perStamp: number): PointsDraft {
  return {
    pesosPerPoint: state.pesosPerPoint,
    perStamp,
    prizes: state.prizes.map(({ id, points, kind, amount, itemId, variantId, title }) => ({
      id,
      points,
      kind,
      amount,
      itemId,
      variantId,
      title,
    })),
  };
}

/** Two prizes at one number would leave a member guessing which one they get. */
export function samePoints(prizes: readonly DraftPrize[]): number | null {
  const seen = new Set<number>();
  for (const { points } of prizes) {
    if (seen.has(points)) return points;
    seen.add(points);
  }
  return null;
}
