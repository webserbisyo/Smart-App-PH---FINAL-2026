import { ordersWords } from '@smartapp/core';
import { openMinutes, type DayFacts, type ScheduleRules, clockOf } from './calendar-facts.js';

// The columns of the laptop week (T193): the parts of a day a shop cooks and packs for. Minutes from
// Manila midnight.

export const DAY_PARTS = ['morning', 'lunch', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export const PART_STARTS: Record<DayPart, number> = {
  morning: 0,
  lunch: 11 * 60,
  afternoon: 14 * 60,
  evening: 18 * 60,
};
export const PART_ENDS: Record<DayPart, number> = {
  morning: 11 * 60,
  lunch: 14 * 60,
  afternoon: 18 * 60,
  evening: 24 * 60,
};

export interface PartHours {
  part: DayPart;
  // When the shop is open in it, over the days on screen; null when only orders put it there.
  from: number | null;
  to: number | null;
}

export function partOf(minutes: number): DayPart {
  return DAY_PARTS.find((p) => minutes < PART_ENDS[p]) ?? 'evening';
}

/** The minutes a day is open inside one part of it, or null. */
function openIn(rules: ScheduleRules, day: string, part: DayPart): [number, number] | null {
  let from = Infinity;
  let to = -Infinity;
  for (const [a, b] of openMinutes(rules, day)) {
    const start = Math.max(a, PART_STARTS[part]);
    const end = Math.min(b, PART_ENDS[part]);
    if (start < end) {
      from = Math.min(from, start);
      to = Math.max(to, end);
    }
  }
  return from < to ? [from, to] : null;
}

export function opensIn(rules: ScheduleRules, day: string, part: DayPart): boolean {
  return openIn(rules, day, part) !== null;
}

/** The parts worth a column: the shop is open in it on a day on screen, or an order is due in it. */
export function dayParts(
  days: readonly string[],
  rules: ScheduleRules,
  facts: DayFacts,
): PartHours[] {
  const used = new Set(
    days.flatMap((d) => (facts.byDay.get(d) ?? []).map((o) => partOf(clockOf(o.dueAt)))),
  );
  return DAY_PARTS.flatMap((part): PartHours[] => {
    const open = days.flatMap((d) => {
      const hours = openIn(rules, d, part);
      return hours ? [hours] : [];
    });
    if (open.length === 0) return used.has(part) ? [{ part, from: null, to: null }] : [];
    return [
      {
        part,
        from: Math.min(...open.map(([from]) => from)),
        to: Math.max(...open.map(([, to]) => to)),
      },
    ];
  });
}

/** "8", "11", "2:30" for a column's hours; the column's name says the part of the day. */
export function hourWord(minutes: number): string {
  if (minutes % (24 * 60) === 0) return ordersWords.bookings.midnight;
  const hour = Math.floor(minutes / 60) % 12 || 12;
  const min = minutes % 60;
  return min === 0 ? String(hour) : `${hour}:${String(min).padStart(2, '0')}`;
}
