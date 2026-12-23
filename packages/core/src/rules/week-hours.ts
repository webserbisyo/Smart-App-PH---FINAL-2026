// Setting a shop's week (T204): the same hours for the days picked, a break in the middle, and where a
// day's hours sit on the bar beside its name.
import type { Weekday } from '../schemas/enums.js';
import type { OpeningRange } from '../schemas/storefront.js';
import { clockMinutes } from './time.js';

export interface DayTimes {
  open: string;
  close: string;
}

const STEP = 30;
const DAY = 24 * 60;

/** Minutes of the day as "09:00"; the end of the day is "24:00". */
export function clockAt(minutes: number): string {
  const m = Math.min(DAY, Math.max(0, minutes));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** A day's hours, earliest first. */
export function dayTimes(hours: readonly OpeningRange[], day: Weekday): DayTimes[] {
  return hours
    .filter((h) => h.day === day)
    .map(({ open, close }) => ({ open, close }))
    .sort((a, b) => clockMinutes(a.open) - clockMinutes(b.open));
}

/** The week with these days set to the same hours; no hours closes them. */
export function setDays(
  hours: readonly OpeningRange[],
  days: readonly Weekday[],
  times: readonly DayTimes[],
): OpeningRange[] {
  const kept = hours.filter((h) => !days.includes(h.day));
  return [...kept, ...days.flatMap((day) => times.map((t) => ({ day, ...t })))].sort(
    (a, b) => a.day - b.day || clockMinutes(a.open) - clockMinutes(b.open),
  );
}

/** The half hour before or after a time; a time between two half hours goes to the nearest one that way. */
export function stepClock(clock: string, way: 'earlier' | 'later'): string {
  const m = clockMinutes(clock);
  return clockAt(
    way === 'later' ? (Math.floor(m / STEP) + 1) * STEP : (Math.ceil(m / STEP) - 1) * STEP,
  );
}

/** Splits the last hours of a day with a break: 2 to 5 PM when it fits, else an hour in the middle. */
export function addBreak(times: readonly DayTimes[]): DayTimes[] | null {
  const last = times.at(-1);
  if (!last) return null;
  const open = clockMinutes(last.open);
  const close = clockMinutes(last.close);
  if (close - open < 4 * STEP) return null;
  const merienda = open <= 13 * 60 && close >= 18 * 60;
  const middle = Math.round((open + close) / 2 / STEP) * STEP;
  const [from, to] = merienda ? [14 * 60, 17 * 60] : [middle - STEP, middle + STEP];
  return [
    ...times.slice(0, -1),
    { open: last.open, close: clockAt(from) },
    { open: clockAt(to), close: last.close },
  ];
}

export interface WeekScale {
  // Minutes of the day where the bars start and end.
  from: number;
  to: number;
  // The hours written over the bars.
  ticks: string[];
}

/** The bars run from 6 AM to midnight, or the whole day for a shop that opens earlier. */
export function weekScale(hours: readonly OpeningRange[]): WeekScale {
  const early = hours.some((h) => clockMinutes(h.open) < 6 * 60);
  const from = early ? 0 : 6 * 60;
  const ticks: string[] = [];
  for (let m = from; m <= DAY; m += 6 * 60) ticks.push(clockAt(m));
  return { from, to: DAY, ticks };
}

/** Where hours sit on the bar, in whole percent. */
export function barSpan(times: DayTimes, scale: WeekScale): { left: number; width: number } {
  const length = scale.to - scale.from;
  const left = ((clockMinutes(times.open) - scale.from) / length) * 100;
  const width = ((clockMinutes(times.close) - clockMinutes(times.open)) / length) * 100;
  return { left: Math.max(0, Math.round(left)), width: Math.max(0, Math.round(width)) };
}
