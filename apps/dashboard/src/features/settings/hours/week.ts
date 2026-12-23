import {
  WEEKDAYS,
  formatClock,
  manilaToDate,
  settingsWords,
  weekdayName,
  words,
  type DayTimes,
  type Weekday,
} from '@smartapp/core';

const W = settingsWords.hours;

/** Monday first, like a printed week. */
export const WEEK: readonly Weekday[] = [...WEEKDAYS.slice(1), WEEKDAYS[0]];

/** A day number as one of the seven; the calendar's own numbers always are. */
export const weekday = (n: number): Weekday => WEEKDAYS.find((d) => d === n) ?? WEEKDAYS[0];

export const dayName = (day: Weekday): string =>
  words.storefrontShell.info.dayNames[day] ?? weekdayName(day);

/** "9 AM", "9:30 PM", "12 MN". Any one date does: only the clock shows. */
export const clockText = (clock: string): string => formatClock(manilaToDate('2026-01-05', clock));

/** "9 AM to 2 PM, 5 PM to 10 PM", or "Closed". */
export const timesText = (times: readonly DayTimes[]): string =>
  times.length === 0
    ? W.closed
    : times.map((t) => W.range(clockText(t.open), clockText(t.close))).join(', ');
