// Stamp card rules (N5, N27, S20 to S26, S34).
import type { PointsCard, Reward, StampRule } from '../schemas/loyalty.js';
import type { RewardState, StampCardStatus, StampPeriod } from '../schemas/enums.js';
import { goalOf, type LoyaltyCard } from './points.js';
import { addDays, manilaDate, manilaToDate, weekdayOf } from './time.js';

export interface StampProgress {
  filled: number;
  needed: number;
  left: number;
  ready: boolean;
  fraction: number;
}

export function stampProgress(balance: number, needed: number): StampProgress {
  const filled = Math.max(0, Math.min(balance, needed));
  return {
    filled,
    needed,
    left: Math.max(0, needed - balance),
    ready: balance >= needed,
    fraction: needed > 0 ? filled / needed : 0,
  };
}

export type EarnCheck = { earns: true } | { earns: false; reason: 'below_min' | 'cap_reached' };

/** One stamp per completed paid order over the minimum, up to the cap per period (default 1 per day). */
export function earnsStamp(
  rule: Pick<StampRule, 'minOrderTotal' | 'maxEarned'>,
  subtotal: number,
  earnedInPeriod: number,
): EarnCheck {
  if (subtotal < rule.minOrderTotal) return { earns: false, reason: 'below_min' };
  if (rule.maxEarned !== null && earnedInPeriod >= rule.maxEarned)
    return { earns: false, reason: 'cap_reached' };
  return { earns: true };
}

/** Start of the current Manila day, week (Monday) or month, as ISO UTC. */
export function periodStart(period: StampPeriod, now: string | Date): string {
  const today = manilaDate(now);
  if (period === 'day') return manilaToDate(today, '00:00').toISOString();
  if (period === 'week') {
    const back = (weekdayOf(today) + 6) % 7;
    return manilaToDate(addDays(today, -back), '00:00').toISOString();
  }
  return manilaToDate(`${today.slice(0, 8)}01`, '00:00').toISOString();
}

/**
 * End of the Manila day, week or month that holds `at` (the next one's start), as ISO UTC. With
 * `periodStart` it gives the period a sale belongs to, so a sale sent late counts in its own period (T178).
 */
export function periodEnd(period: StampPeriod, at: string | Date): string {
  const start = manilaDate(periodStart(period, at));
  if (period === 'day') return manilaToDate(addDays(start, 1), '00:00').toISOString();
  if (period === 'week') return manilaToDate(addDays(start, 7), '00:00').toISOString();
  const [y = 0, m = 1] = start.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return manilaToDate(next, '00:00').toISOString();
}

export interface RewardStateInput {
  card: LoyaltyCard & { status: StampCardStatus; reward: Reward };
  member: { balance: number; pendingStamps: number } | null;
  // For a free-item reward: whether that item can be ordered right now.
  freeItemAvailable?: boolean | undefined;
}

/**
 * What the reward card shows. A ready reward stays usable while the card is paused; a limited prize at 0 is
 * all claimed (stamps stay safe); a free item that is sold out today is kept for next time.
 */
export function rewardState({
  card,
  member,
  freeItemAvailable = true,
}: RewardStateInput): RewardState {
  const balance = member?.balance ?? 0;
  const pending = member?.pendingStamps ?? 0;
  const needed = goalOf(card);
  const ready = balance >= needed;
  if (ready && card.points) return 'ready';
  if (ready) {
    if (card.reward.quantityLeft === 0) return 'all_claimed';
    if (card.reward.kind === 'free_item' && !freeItemAvailable) return 'free_item_sold_out';
    return 'ready';
  }
  if (card.status === 'paused') return 'paused';
  if (balance + pending >= needed) return 'pending';
  return 'not_ready';
}

export type QuantityLabel =
  | { kind: 'only'; total: number }
  | { kind: 'left'; left: number }
  | { kind: 'all_claimed'; total: number };

/** "Only 100 pieces", then "23 left" at 20% or less, then "All 100 claimed". Null for an unlimited reward. */
export function quantityLabel(
  reward: Pick<Reward, 'quantityTotal' | 'quantityLeft'>,
): QuantityLabel | null {
  const total = reward.quantityTotal;
  const left = reward.quantityLeft;
  if (total === null || left === null) return null;
  if (left <= 0) return { kind: 'all_claimed', total };
  if (left <= total * 0.2) return { kind: 'left', left };
  return { kind: 'only', total };
}

/**
 * The card with the prize's picture filled in (2026-12-05): the owner's prize photo, else, for a free item,
 * that item's first menu photo, so a free item never shows a plain gift while the menu has its picture.
 * Display only: the owner's saved card keeps its own photo choice.
 */
export function withPrizePhoto<Card extends { reward: Pick<Reward, 'kind' | 'itemId' | 'image'> }>(
  card: Card,
  items: readonly { id: string; photos: readonly string[] }[],
): Card {
  const { reward } = card;
  if (reward.image || reward.kind !== 'free_item' || !reward.itemId) return card;
  const photo = items.find((item) => item.id === reward.itemId)?.photos[0];
  return photo ? { ...card, reward: { ...reward, image: photo } } : card;
}

/** The same for a points shop (T240): every free item shows its menu photo. */
export function withPrizePhotos<
  Card extends {
    reward: Pick<Reward, 'kind' | 'itemId' | 'image'>;
    points?: PointsCard | null | undefined;
  },
>(card: Card, items: readonly { id: string; photos: readonly string[] }[]): Card {
  const { points } = card;
  if (!points) return withPrizePhoto(card, items);
  const photo = (id: string | null) => items.find((item) => item.id === id)?.photos[0] ?? null;
  return {
    ...card,
    points: { ...points, prizes: points.prizes.map((p) => ({ ...p, image: photo(p.itemId) })) },
  };
}

/**
 * The shop gives a welcome stamp to a new member who turns on notifications (T141). The storefront's install
 * icon, Get the app and the dashboard's App poster promise "1 free stamp" only when this is true (T161).
 */
export function welcomeStampOffered(card: {
  status: StampCardStatus;
  rule: Pick<StampRule, 'welcomeStamps'>;
}): boolean {
  return card.status === 'on' && card.rule.welcomeStamps > 0;
}
