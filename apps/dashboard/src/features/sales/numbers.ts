import {
  formatManila,
  formatPeso,
  homeWords,
  manilaToDate,
  salesBefore,
  salesWords,
  words,
  weekdayOf,
  type PeriodDates,
  type SalesData,
  type SalesItem,
  type SalesNumbers,
  type SalesSlot,
} from '@smartapp/core';
import type { SalesGroup } from './search.js';

export const METRICS = ['sales', 'orders', 'average', 'left'] as const;
export type Metric = (typeof METRICS)[number];

/** An average, or anything the page calls "about", in whole pesos. */
export const aboutPeso = (n: number): string => formatPeso(Math.round(n / 100) * 100);

/** One number of a slot; an hour or a day without an order has no average, and a bar of nothing. */
export function metricOf(metric: Metric, slot: SalesSlot): number {
  if (metric === 'average')
    return slot.orders === 0 ? 0 : Math.round(slot.sales / slot.orders / 100) * 100;
  return slot[metric] ?? 0;
}

export const totalOf = (metric: Metric, numbers: SalesNumbers): number | null => numbers[metric];

export const slotKey = (slot: SalesSlot): string =>
  slot.hour === null ? slot.date : `${slot.date}-${slot.hour}`;

export const dayText = (date: string): string => formatManila(manilaToDate(date, '12:00'), 'date');
/** "Sat", for the narrow places. */
export const dayShort = (date: string): string =>
  formatManila(manilaToDate(date, '12:00'), 'day').slice(0, 3);
export const weekdayText = (weekday: number): string =>
  words.storefrontShell.info.dayNames[weekday] ?? '';

export const slotText = (slot: SalesSlot): string =>
  slot.hour === null ? dayText(slot.date) : homeWords.hours.hour(slot.hour);

/** What the days on screen are measured against, in words: "than last Friday by this time". */
export function thanText({ from, to }: PeriodDates, today: string, slots: number): string {
  const W = salesWords.overview.than;
  if (salesBefore({ from, to }).kind === 'days') return W.days(slots);
  if (from !== to) return W.lastWeek;
  const weekday = weekdayText(weekdayOf(to));
  return to === today ? W.thisTime(weekday) : W.weekday(weekday);
}

const gain = (item: SalesItem) => item.qty - item.before;

/** The items of one group, the ones to look at first on top. The data comes best seller first. */
export function inGroup(items: readonly SalesItem[], group: SalesGroup): SalesItem[] {
  switch (group) {
    case 'best':
      return items.filter((i) => i.qty > 0);
    case 'rising':
      return items.filter((i) => i.trend === 'up').sort((a, b) => gain(b) - gain(a));
    case 'slowing':
      return items.filter((i) => i.trend === 'down').sort((a, b) => gain(a) - gain(b));
    case 'still':
      return items.filter((i) => i.active && i.qty === 0);
  }
}

/** The weekday that sells least, over the whole days on screen; null while there are too few to say. */
export function slowestDay(
  data: SalesData,
  today: string,
): { weekday: number; sales: number } | null {
  if (data.step !== 'day') return null;
  const days = new Map<number, number[]>();
  for (const slot of data.slots) {
    // Today is not over, and a day without an order was a day off.
    if (slot.date >= today || slot.orders === 0) continue;
    const weekday = weekdayOf(slot.date);
    days.set(weekday, [...(days.get(weekday) ?? []), slot.sales]);
  }
  if (days.size < 5) return null;
  const means = [...days].map(([weekday, sales]) => ({
    weekday,
    sales: Math.round(sales.reduce((n, s) => n + s, 0) / sales.length / 100) * 100,
  }));
  return means.reduce((low, day) => (day.sales < low.sales ? day : low));
}
