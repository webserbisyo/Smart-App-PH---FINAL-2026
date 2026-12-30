// The Stock page's rules (T235): what is low, what to buy and how long it lasts. The API and the mock share them.
import type { StockLasts, StockSize } from '../schemas/stock.js';
import type { Storefront } from '../schemas/storefront.js';
import { openingIntervals } from './hours.js';
import { manilaDate } from './time.js';

/** Sales of this many days tell how fast something goes. */
export const STOCK_SPEED_DAYS = 14;
/** A full shelf is the most there was after this many of the last deliveries (or counts, before the first one). */
export const STOCK_FULL_FROM = 3;
// Low is under a fifth of a full shelf, and a shelf of a few counts as ten, so the last two always show.
const LOW_SHARE = 0.2;
const SMALL_SHELF = 10;
// A shelf this big is bought in tens; a smaller one to the piece.
const IN_TENS_FROM = 20;

export type StockLevel = 'ok' | 'low' | 'out';

export function stockLevel(size: Pick<StockSize, 'left' | 'full'>): StockLevel {
  if (size.left <= 0) return 'out';
  return size.left < Math.max(size.full, SMALL_SHELF) * LOW_SHARE ? 'low' : 'ok';
}

/** How many to buy to fill the shelf again; ten of something nobody ever counted above zero. */
export function toBuy(size: Pick<StockSize, 'left' | 'full'>): number {
  if (size.full === 0) return SMALL_SHELF;
  const gap = Math.max(1, size.full - size.left);
  return size.full >= IN_TENS_FROM ? Math.ceil(gap / 10) * 10 : gap;
}

/** How full the shelf is, 0 to 100, for its bar. */
export function stockShare(size: Pick<StockSize, 'left' | 'full'>): number {
  const full = Math.max(size.full, size.left, 1);
  return Math.min(100, Math.max(0, Math.round((size.left / full) * 100)));
}

/**
 * How long it lasts at the speed it sells. Less than a usual day's worth ends at a time today, counted in the hours the
 * shop is still open; when those are too few to sell it all, it lasts today.
 */
export function stockLasts(
  size: { left: number; perDay: number },
  shop: Pick<Storefront, 'hours' | 'closures'>,
  now: Date,
): StockLasts | null {
  if (size.left <= 0 || size.perDay <= 0) return null;
  const days = size.left / size.perDay;
  if (days >= 1) return { kind: 'days', days: Math.round(days) };
  const today = openingIntervals(shop, now, 1).filter(
    (i) => manilaDate(i.start) === manilaDate(now),
  );
  const open = today.reduce((ms, i) => ms + i.end.getTime() - i.start.getTime(), 0);
  // Closed all day: nothing leaves the shelf until the next one.
  if (open === 0) return { kind: 'days', days: 1 };
  let need = days * open;
  for (const i of today) {
    const from = Math.max(i.start.getTime(), now.getTime());
    const here = i.end.getTime() - from;
    if (here <= 0) continue;
    if (need <= here) return { kind: 'until', at: new Date(from + need).toISOString() };
    need -= here;
  }
  return { kind: 'today' };
}
