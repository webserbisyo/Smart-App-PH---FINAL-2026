// How a cash drawer is named and what its count says (T232), for Team, Home and Activity.
import {
  activityWords,
  addDays,
  formatManila,
  formatPeso,
  manilaDate,
  teamDrawerWords,
} from '@smartapp/core';

const W = teamDrawerWords;

/** "Jen’s drawer", "Your drawer", "The owner’s drawer". `name` is how this reader names the person. */
export function whoseDrawer(name: string): string {
  if (name === activityWords.you) return W.yours;
  if (name === activityWords.owner) return W.owners;
  return W.whose(name);
}

/** The same inside a sentence: "closed your drawer". */
export function whoseInLine(name: string): string {
  const whose = whoseDrawer(name);
  const person = name !== activityWords.you && name !== activityWords.owner;
  return person ? whose : whose.charAt(0).toLowerCase() + whose.slice(1);
}

/** "Exact", "₱50 short", "₱5 extra", or "Not counted". */
export function gapText(gap: number | null): string {
  if (gap === null) return W.gap.none;
  if (gap === 0) return W.gap.exact;
  return (gap < 0 ? W.gap.short : W.gap.extra)(formatPeso(Math.abs(gap)));
}

/** "Today", "Yesterday", or the day. */
export function dayText(at: string, now: Date): string {
  const [day, today] = [manilaDate(at), manilaDate(now)];
  if (day === today) return activityWords.today;
  return day === addDays(today, -1) ? activityWords.yesterday : formatManila(at, 'date');
}

/** The day inside a sentence: "was ₱50 short yesterday", "still open since Sat 26 Dec". */
export function dayInText(at: string, now: Date): string {
  const day = dayText(at, now);
  return day === activityWords.today || day === activityWords.yesterday ? day.toLowerCase() : day;
}
