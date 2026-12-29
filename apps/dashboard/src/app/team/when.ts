import {
  formatClock,
  formatManila,
  manilaDate,
  receiptDate,
  receiptDateWords,
  teamWords,
} from '@smartapp/core';

const MINUTE = 60_000;

/** "just now", "6 min ago", then the clock, then the day: when someone or something was last here. */
export function sinceText(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(at).getTime()) / MINUTE);
  if (minutes < 1) return teamWords.justNowSmall;
  if (minutes < 60) return teamWords.minutesAgo(minutes);
  return dayOrClock(at, now);
}

/** The clock for today, the day for anything older. */
export const dayOrClock = (at: string, now: Date): string =>
  manilaDate(at) === manilaDate(now) ? formatClock(at) : formatManila(at, 'date');

/** The day and the clock inside a sentence: "until tomorrow, 9 PM". */
export function dayInLine(at: string, now: Date): string {
  const said = receiptDate(at, now);
  const { today, tomorrow } = receiptDateWords;
  return said.startsWith(today) || said.startsWith(tomorrow)
    ? said.charAt(0).toLowerCase() + said.slice(1)
    : said;
}
