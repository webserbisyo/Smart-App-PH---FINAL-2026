// Stock counts on sample data (T235): the same rules from core as NestJS. The database settles each order as it is saved;
// here every read first settles the orders that changed since the last one, which comes to the same numbers.
import {
  addDays,
  AddStockInputSchema,
  CountStockInputSchema,
  FEW_LEFT,
  manilaDate,
  roleAllows,
  STOCK_FULL_FROM,
  STOCK_SPEED_DAYS,
  stockLasts,
  StockBookSchema,
  StopStockInputSchema,
  type ErrorCode,
  type Item,
  type PlanTier,
  type StockBook,
} from '@smartapp/core';
import type { OwnerStockAdapter } from '../adapters/types';
import { withoutKey } from './asks';
import { prizeSizes } from './points.js';
import { addMinutes, type OrderRecord, type ShopState } from './state';
import { logStock } from './team';
import { mockActor } from './team-browser';
import { hasSampleTeam, sampleWho } from './team-sample';

export interface StockUnit {
  counting: boolean;
  left: number;
  // What each order took, by its id.
  taken: Record<string, number>;
  // Orders placed from here on take from it, besides the ones in `taken`.
  since: string;
  // How many there were after each delivery and each count, newest first.
  came: number[];
  counted: number[];
  // A sample's speed: its sales of the last two weeks are only totals here.
  perDay?: number | undefined;
}

export interface StockState {
  // Off on Starter: the counts wait there for the shop to come back.
  on: boolean;
  units: Record<string, StockUnit>;
}

const closed = (o: OrderRecord) =>
  o.receipt.status === 'cancelled' || o.receipt.status === 'expired';
const waits = (o: OrderRecord) => o.receipt.status === 'placed' || o.receipt.status === 'preparing';

/** How many of a size an order has, only the lines that pass. */
function qtyOf(o: OrderRecord, variantId: string, which: (index: number) => boolean = () => true) {
  return o.receipt.lines.reduce(
    (n, l, i) => (l.variantId === variantId && which(i) ? n + l.qty : n),
    0,
  );
}

function wants(o: OrderRecord, variantId: string): number {
  if (!closed(o)) return qtyOf(o, variantId);
  if (o.itemsGone === undefined) return 0;
  return qtyOf(o, variantId, (i) => o.itemsGone === 'all' || Boolean(o.made?.[i]));
}

function settle(s: ShopState, variantId: string, unit: StockUnit): void {
  for (const o of s.orders) {
    const had = unit.taken[o.id] ?? 0;
    if (had === 0 && o.receipt.placedAt < unit.since) continue;
    const need = wants(o, variantId) - had;
    if (need === 0 || (need > 0 && closed(o))) continue;
    unit.left -= need;
    unit.taken[o.id] = had + need;
  }
}

/** Puts today's numbers on the menu itself, where every screen reads them. */
export function syncStock(s: ShopState): void {
  if (!s.stock) return;
  for (const item of s.shop.catalog.items) {
    for (const variant of item.variants) {
      const unit = s.stock.units[variant.id];
      if (unit?.counting && s.stock.on) {
        settle(s, variant.id, unit);
        variant.left = unit.left;
      } else delete variant.left;
    }
  }
}

const held = (s: ShopState, variantId: string) =>
  s.orders.filter(waits).reduce((n, o) => n + qtyOf(o, variantId, (i) => !o.made?.[i]), 0);

function speedOf(s: ShopState, variantId: string, now: Date): number {
  const today = manilaDate(now);
  const from = addDays(today, -STOCK_SPEED_DAYS);
  const recent = s.orders.filter((o) => {
    const day = manilaDate(o.receipt.placedAt);
    return !closed(o) && day >= from && day < today;
  });
  const days = new Set(recent.map((o) => manilaDate(o.receipt.placedAt))).size;
  return recent.reduce((n, o) => n + qtyOf(o, variantId), 0) / Math.max(1, days);
}

interface Deps {
  run: <T>(area: 'catalog', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
}

export function createStockMock(deps: Deps): OwnerStockAdapter {
  const at = async <T>(fn: (s: ShopState, stock: StockState) => T): Promise<T> => {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    return deps.run('catalog', () => {
      const s = deps.requireShop(slug);
      s.stock ??= { on: true, units: {} };
      s.stock.on = tier !== 'starter';
      if (tier === 'starter') return deps.fail('plan_needed', 403);
      const me = mockActor();
      if (me.kind === 'staff' && !roleAllows(me.person.role, 'stock:manage'))
        return deps.fail('not_allowed', 403);
      syncStock(s);
      return fn(s, s.stock);
    });
  };
  const sizeOf = (s: ShopState, variantId: string): { item: Item; name: string } => {
    const item =
      s.shop.catalog.items.find((i) => i.variants.some((v) => v.id === variantId)) ??
      deps.fail('not_found', 404);
    const values = item.variants.find((v) => v.id === variantId)?.values ?? [];
    return { item, name: [item.name, ...values].join(', ') };
  };

  const book = (s: ShopState, stock: StockState): StockBook => {
    syncStock(s);
    return StockBookSchema.parse({
      sizes: s.shop.catalog.items
        .filter((i) => i.status !== 'archived')
        .flatMap((item) =>
          item.variants.flatMap((v) => {
            const unit = stock.units[v.id];
            if (!unit?.counting) return [];
            const perDay = unit.perDay ?? speedOf(s, v.id, deps.now());
            const shelves = unit.came.length > 0 ? unit.came : unit.counted;
            return {
              itemId: item.id,
              variantId: v.id,
              left: unit.left,
              shelf: unit.left + held(s, v.id),
              full: Math.max(0, ...shelves.slice(0, STOCK_FULL_FROM)),
              perDay,
              lasts: stockLasts({ left: unit.left, perDay }, s.shop.storefront, deps.now()),
            };
          }),
        ),
    });
  };

  return {
    getStock: () => at(book),
    countStock: (body) =>
      at((s, stock) => {
        const input = CountStockInputSchema.safeParse(withoutKey(body));
        if (!input.success) return deps.fail('invalid_input', 422);
        const { lines } = input.data;
        const names = lines.map((l) => sizeOf(s, l.variantId).name);
        // All of them, or none.
        for (const l of lines) {
          const unit = stock.units[l.variantId];
          if (unit?.counting && unit.left + held(s, l.variantId) !== l.seen)
            return deps.fail('count_changed', 409);
        }
        const now = deps.now().toISOString();
        const off = { started: 0, counted: 0, missing: 0, extra: 0 };
        for (const l of lines) {
          const was = stock.units[l.variantId];
          const left = l.shelf - held(s, l.variantId);
          const delta = was?.counting ? left - was.left : 0;
          off[was?.counting ? 'counted' : 'started'] += 1;
          off.missing += Math.max(0, -delta);
          off.extra += Math.max(0, delta);
          stock.units[l.variantId] = {
            counting: true,
            left,
            // Orders that are still open take what they have now, so a cancel gives it back.
            taken: Object.fromEntries(
              s.orders
                .filter((o) => !closed(o) && qtyOf(o, l.variantId) > 0)
                .map((o) => [o.id, qtyOf(o, l.variantId)]),
            ),
            since: now,
            came: was?.came ?? [],
            counted: [left, ...(was?.counted ?? [])],
            perDay: was?.perDay,
          };
        }
        const subject = names.length === 1 ? (names[0] ?? null) : null;
        if (off.started > 0)
          logStock(
            s,
            { kind: 'stock_started', count: off.started, subject, missing: 0, extra: 0 },
            now,
          );
        if (off.counted > 0) {
          const { missing, extra } = off;
          logStock(s, { kind: 'stock_counted', count: off.counted, subject, missing, extra }, now);
        }
        return book(s, stock);
      }),
    addStock: (body) =>
      at((s, stock) => {
        const input = AddStockInputSchema.safeParse(withoutKey(body));
        if (!input.success) return deps.fail('invalid_input', 422);
        const { variantId, qty } = input.data;
        const { name } = sizeOf(s, variantId);
        const unit = stock.units[variantId];
        if (!unit?.counting) return deps.fail('count_changed', 409);
        // Sold below empty: what came is all there.
        unit.left += qty + Math.max(0, -(unit.left + held(s, variantId)));
        unit.came = [unit.left, ...unit.came];
        logStock(s, { kind: 'stock_added', subject: name, qty }, deps.now().toISOString());
        return book(s, stock);
      }),
    stopStock: (body) =>
      at((s, stock) => {
        const input = StopStockInputSchema.safeParse(body);
        if (!input.success) return deps.fail('invalid_input', 422);
        for (const id of input.data.variantIds) {
          sizeOf(s, id);
          const unit = stock.units[id];
          if (unit) unit.counting = false;
        }
        return book(s, stock);
      }),
  };
}

// Always the same number for the same size, so a sample looks alive and never jumps.
function steady(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h / 9973;
}

const SAMPLE_ITEMS = 12;

/**
 * A sample shop on Pro counts the last dozen items of its menu (drinks and sides come last): most are fine, a few run low,
 * one shows customers "Only 3 left" and one ran out.
 */
export function sampleStock(s: ShopState, now: Date): void {
  if (!hasSampleTeam()) return;
  const units: StockState['units'] = {};
  const items = s.shop.catalog.items.filter((i) => i.status === 'active').slice(-SAMPLE_ITEMS);
  const gifts = prizeSizes(s.shop.storefront.stampCard).map((p) => p.variantId);
  items.forEach((item, index) => {
    for (const variant of item.variants) {
      const luck = steady(variant.id);
      const full = 20 + Math.round(luck * 4) * 10;
      const first = variant === item.variants[0];
      const safe = item.variants.some((v) => gifts.includes(v.id));
      const share = 0.35 + luck * 0.55;
      const left =
        first && !safe && index === items.length - 2
          ? 0
          : first && !safe && index === items.length - 4
            ? FEW_LEFT - 2
            : first && !safe && index % 5 === 1
              ? Math.max(FEW_LEFT + 1, Math.round(full * 0.17))
              : Math.max(FEW_LEFT + 1, Math.round(full * share));
      units[variant.id] = {
        counting: true,
        left,
        taken: Object.fromEntries(
          s.orders
            .filter((o) => !closed(o) && qtyOf(o, variant.id) > 0)
            .map((o) => [o.id, qtyOf(o, variant.id)]),
        ),
        since: now.toISOString(),
        came: [full],
        counted: [full],
        perDay: 4 + Math.round(luck * 20),
      };
    }
  });
  s.stock = { on: true, units };
  const by = sampleWho(s.shop.storefront.slug, 'stock', 'manager');
  const [added, short] = items;
  if (!added || !short) return;
  logStock(s, { kind: 'stock_added', subject: added.name, qty: 24 }, addMinutes(now, -200), by);
  const count = { count: 1, subject: short.name, missing: 2, extra: 0 };
  logStock(s, { kind: 'stock_counted', ...count }, addMinutes(now, -190), by);
}
