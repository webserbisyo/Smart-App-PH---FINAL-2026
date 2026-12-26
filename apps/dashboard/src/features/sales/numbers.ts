import {
  addDays,
  type HomePeriodData,
  type HomeSlot,
  type OwnerItem,
  type PeriodDates,
} from '@smartapp/core';
import type { SalesGroup } from './search.js';

// PROTOTYPE numbers. Totals, days, hours, order types and the top 5 are the sample shop's real figures, the same
// ones Home shows, so the two pages always agree. Costs and the items below the top 5 are made up here; the real
// build reads them from the order lines and the item's cost.

/** The same number of days right before these. */
export function daysBefore(dates: PeriodDates): PeriodDates {
  const from = new Date(`${dates.from}T00:00:00Z`).getTime();
  const to = new Date(`${dates.to}T00:00:00Z`).getTime();
  const days = Math.round((to - from) / 86_400_000) + 1;
  return { from: addDays(dates.from, -days), to: addDays(dates.from, -1) };
}

/** Always the same number between 0 and 1 for the same words. */
function steady(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h / 9973;
}

/** What one costs the shop, as a part of its price. */
export function costShare(itemId: string): number {
  return 0.36 + steady(itemId) * 0.18;
}

export interface ItemRow {
  id: string;
  name: string;
  photo: string | null;
  price: number;
  cost: number;
  qty: number;
  sales: number;
  before: number;
  // Sold per day over the days on screen.
  days: readonly number[];
  group: SalesGroup;
  soldOut: boolean;
  pairIds: readonly string[];
}

function spread(qty: number, slots: readonly HomeSlot[], seed: string): number[] {
  const total = slots.reduce((sum, s) => sum + s.orders, 0);
  if (total === 0) return slots.map(() => 0);
  let left = qty;
  return slots.map((s, i) => {
    const wave = 0.75 + steady(`${seed}${i}`) * 0.5;
    const n = Math.min(left, Math.round(((qty * s.orders) / total) * wave));
    left -= n;
    return n;
  });
}

/** Every item for the period, best first, each with its group. */
export function itemRows(
  items: readonly OwnerItem[],
  data: HomePeriodData,
  before: HomePeriodData | undefined,
): ItemRow[] {
  const active = items.filter((i) => i.status === 'active');
  const top = new Map(data.best.map((b) => [b.itemId, b]));
  const topBefore = new Map((before?.best ?? []).map((b) => [b.itemId, b]));
  const last = data.best.at(-1)?.qty ?? 0;
  const rest = active.filter((i) => !top.has(i.id));
  const rows = active.map((item): ItemRow => {
    const best = top.get(item.id);
    const place = rest.findIndex((r) => r.id === item.id);
    const luck = steady(item.id);
    // Below the top 5 each item sells a little less than the one before it; the last quarter sells nothing.
    const quiet = place >= Math.ceil(rest.length * 0.75);
    const guess = quiet
      ? 0
      : Math.max(1, Math.round(last * (0.92 - (place / Math.max(1, rest.length)) * 0.85)));
    const qty = best?.qty ?? (last === 0 ? 0 : guess);
    const sales = best?.sales ?? qty * item.basePrice;
    const change = 0.72 + luck * 0.62;
    const was = topBefore.get(item.id)?.qty ?? Math.max(0, Math.round(qty * change));
    const group: SalesGroup =
      qty === 0 ? 'still' : qty > was ? 'rising' : qty < was ? 'slowing' : 'best';
    return {
      id: item.id,
      name: item.name,
      photo: item.photos[0] ?? best?.photo ?? null,
      price: item.basePrice,
      cost: Math.round((item.basePrice * costShare(item.id)) / 100) * 100,
      qty,
      sales,
      before: was,
      days: spread(qty, data.slots, item.id),
      group,
      soldOut: item.variants.every((v) => v.availability !== 'available'),
      pairIds: item.pairingIds,
    };
  });
  return rows.sort((a, b) => b.qty - a.qty || b.sales - a.sales);
}

export function inGroup(rows: readonly ItemRow[], group: SalesGroup): ItemRow[] {
  switch (group) {
    case 'best':
      return rows.filter((r) => r.qty > 0);
    case 'rising':
      return rows
        .filter((r) => r.group === 'rising')
        .sort((a, b) => b.qty - b.before - (a.qty - a.before));
    case 'slowing':
      return rows
        .filter((r) => r.group === 'slowing')
        .sort((a, b) => a.qty - a.before - (b.qty - b.before));
    case 'still':
      return rows.filter((r) => r.group === 'still');
  }
}

export interface MoneyPath {
  menu: number;
  discounts: number;
  givenBack: number;
  sales: number;
  cost: number;
  left: number;
}

/** From the menu price to what is left: the same sales total Home shows sits in the middle. */
export function moneyPath(data: HomePeriodData, rows: readonly ItemRow[]): MoneyPath {
  const sales = data.money.sales;
  const round = (n: number) => Math.round(n / 100) * 100;
  const discounts = round(sales * 0.021);
  const givenBack = round(sales * 0.009);
  const itemSales = rows.reduce((sum, r) => sum + r.sales, 0);
  const itemCost = rows.reduce((sum, r) => sum + r.qty * r.cost, 0);
  const share = itemSales === 0 ? 0.45 : itemCost / itemSales;
  const cost = round(sales * share);
  return {
    menu: sales + discounts + givenBack,
    discounts,
    givenBack,
    sales,
    cost,
    left: sales - cost,
  };
}

export const METRICS = ['sales', 'orders', 'average', 'left'] as const;
export type Metric = (typeof METRICS)[number];

export function metricOf(metric: Metric, slot: HomeSlot, leftShare: number): number {
  switch (metric) {
    case 'sales':
      return slot.sales;
    case 'orders':
      return slot.orders;
    case 'average':
      return slot.orders === 0 ? 0 : Math.round(slot.sales / slot.orders / 100) * 100;
    case 'left':
      return Math.round((slot.sales * leftShare) / 100) * 100;
  }
}
