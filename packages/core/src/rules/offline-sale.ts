// Pure rules for offline sales (T176): the phone prices a sale from the signed prices in its offline pack
// with the same arithmetic as `quote()` (a size's price plus each add-on's extra, once), and the server
// checks it again (T178). No browser APIs here.
import type { BasketLine } from '../schemas/basket.js';
import type { DiscountInput } from '../schemas/discounts.js';
import type { OfflineTotals, SignedPrice } from '../schemas/offline-sales.js';
import { discountOff, discountSum } from './discounts.js';

export const variantRef = (variantId: string) => `variant:${variantId}`;
export const optionRef = (optionId: string) => `option:${optionId}`;

/** The signed prices one basket line needs: its size, then each add-on once (as `unitPrice` counts them). */
export function priceRefsOf(line: Pick<BasketLine, 'variantId' | 'optionIds'>): string[] {
  return [variantRef(line.variantId), ...[...new Set(line.optionIds)].map(optionRef)];
}

export type OfflinePricing =
  { ok: true; totals: OfflineTotals; used: SignedPrice[] } | { ok: false; missing: string[] };

/**
 * Totals of an offline sale from signed prices. No prize, voucher or delivery offline (decisions 1A, 2A), so what
 * comes off is the discount given at the counter (T248), with the same sum as online. `used` is the prices the sale
 * carries to the server.
 */
export function offlineTotals(
  lines: readonly Pick<BasketLine, 'variantId' | 'optionIds' | 'qty'>[],
  prices: readonly SignedPrice[],
  given: DiscountInput | null = null,
): OfflinePricing {
  const byRef = new Map(prices.map((p) => [p.ref, p]));
  const missing = new Set<string>();
  const used = new Map<string, SignedPrice>();
  let subtotal = 0;
  for (const line of lines) {
    let unit = 0;
    for (const ref of priceRefsOf(line)) {
      const price = byRef.get(ref);
      if (!price) {
        missing.add(ref);
        continue;
      }
      used.set(ref, price);
      unit += price.price;
    }
    subtotal += unit * line.qty;
  }
  if (missing.size > 0) return { ok: false, missing: [...missing] };
  const cost = Math.max(0, subtotal);
  const discount = given ? discountOff(discountSum(given), cost) : 0;
  return {
    ok: true,
    totals: { subtotal: cost, discount, total: cost - discount },
    used: [...used.values()],
  };
}

/**
 * JSON with object keys sorted at every level, so the same sale always gives the same text and the same
 * payload hash on any phone or server (U12). Arrays keep their order; `undefined` fields are left out.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v: unknown = Reflect.get(value, key);
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}

/** The letter the server gives the n-th armed phone of a shop: A to Z, then AA, AB … (0-based). */
export function deviceLabelAt(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/** The short name of an offline sale before it has an order number (decision 5A): "A-12". */
export const offlineSaleLabel = (deviceLabel: string, seq: number) => `${deviceLabel}-${seq}`;

/** Super Admin shows a phone in red past these (blueprint 10.3): an unsent sale older than a day … */
export const OFFLINE_OLD_QUEUE_MS = 24 * 60 * 60 * 1000;
/** … or no word from a phone for 3 days while it still holds unsent sales. */
export const OFFLINE_NOT_SEEN_MS = 72 * 60 * 60 * 1000;

export type OfflineDeviceAlarm = 'not_seen' | 'old_queue';

/**
 * Why a phone needs a look (T182), from its last heartbeat: not seen for 3 days with sales on it (they may be
 * lost) comes first, then an unsent sale older than a day. Null when it is fine.
 */
export function offlineDeviceAlarm(
  d: {
    lastSeenAt: string | null;
    lastQueued: number;
    lastOldestAt: string | null;
    armedAt: string;
  },
  now: Date,
): OfflineDeviceAlarm | null {
  const seen = new Date(d.lastSeenAt ?? d.armedAt).getTime();
  if (d.lastQueued > 0 && now.getTime() - seen > OFFLINE_NOT_SEEN_MS) return 'not_seen';
  if (d.lastOldestAt && now.getTime() - new Date(d.lastOldestAt).getTime() > OFFLINE_OLD_QUEUE_MS)
    return 'old_queue';
  return null;
}

/**
 * Wait before the next try after a lost connection (6.4 rule 5): 5 s, 10 s, 20 s … capped at 5 minutes,
 * ±20 % so many phones coming back at once don't all knock together. `random` is 0 to 1.
 */
export function offlineBackoffMs(failures: number, random: number): number {
  const base = Math.min(5_000 * 2 ** Math.max(0, failures - 1), 300_000);
  const jitter = 1 + (Math.min(1, Math.max(0, random)) * 0.4 - 0.2);
  return Math.round(base * jitter);
}

// Messages between the dashboard and its worker (T179): keep the app shell for offline sales, drop it, and
// let a waiting new version take over when no sale is being sent.
export const OFFLINE_SHELL_ON = 'smartapp:offline-shell-on';
export const OFFLINE_SHELL_OFF = 'smartapp:offline-shell-off';
export const OFFLINE_SHELL_SKIP_WAITING = 'smartapp:offline-shell-skip-waiting';
/** The worker's cache that says this phone sells offline, and the prefix of its saved-shell caches. */
export const OFFLINE_ARMED_CACHE = 'smartapp-offline-armed';
export const OFFLINE_SHELL_PREFIX = 'smartapp-shell-';
