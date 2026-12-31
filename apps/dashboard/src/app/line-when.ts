import { formatClock, formatManila, manilaDate } from '@smartapp/core';

/** When a chat's newest line came: "9:12 AM" today, "Sun 13 Dec" this year, "13 Dec 2026" before that. */
export function lineWhen(at: string, today: string): string {
  const day = manilaDate(at);
  if (day === today) return formatClock(at);
  return formatManila(at, day.slice(0, 4) === today.slice(0, 4) ? 'date' : 'full');
}
