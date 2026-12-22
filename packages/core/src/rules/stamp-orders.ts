// Which open orders still earn a stamp (T199). Its own file: the storefront's first JavaScript never needs it.
import type { StampRule } from '../schemas/loyalty.js';
import { periodStart } from './stamps.js';

/**
 * The open orders that will earn a stamp once they are finished (T199), soonest due first. Each day, week or
 * month gives at most the card's limit, counting the stamps already earned in it, so two orders for today
 * under "1 a day" promise one stamp, not two. An order counts on the day it is due, never before today.
 */
export function ordersEarning<Order extends { dueAt: string }>(
  rule: Pick<StampRule, 'maxEarned' | 'period'>,
  open: readonly Order[],
  earnedAt: readonly string[],
  now: string | Date,
): Order[] {
  const { maxEarned, period } = rule;
  const soonest = [...open].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  if (maxEarned === null || period === null) return soonest;
  const used = new Map<string, number>();
  const count = (key: string) => used.get(key) ?? 0;
  for (const at of earnedAt) {
    const key = periodStart(period, at);
    used.set(key, count(key) + 1);
  }
  const today = new Date(now).getTime();
  return soonest.filter((order) => {
    const key = periodStart(period, new Date(Math.max(new Date(order.dueAt).getTime(), today)));
    if (count(key) >= maxEarned) return false;
    used.set(key, count(key) + 1);
    return true;
  });
}
