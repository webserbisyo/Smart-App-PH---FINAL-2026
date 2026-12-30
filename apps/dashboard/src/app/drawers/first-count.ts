// Whether a cashier starts at My drawer after their PIN (T232). Nobody's is open: always in a shop that counts its cash,
// and once a day on a device of one that doesn't, so it is offered and never nags. One that somebody forgot to close
// yesterday: once a day too, because it can only be counted by whoever is here.
import { leftOpen, manilaDate, type MyDrawer } from '@smartapp/core';

const KEY = 'smartapp:drawer-asked';
let inMemory: string | null = null;

/** True once a day; asking writes it down. */
function firstToday(now: Date): boolean {
  const today = manilaDate(now);
  let asked = inMemory;
  try {
    asked = window.localStorage.getItem(KEY) ?? inMemory;
    window.localStorage.setItem(KEY, today);
  } catch {
    // Storage blocked: kept until the page closes.
  }
  inMemory = today;
  return asked !== today;
}

export function asksFirstCount({ open, counts }: MyDrawer, now = new Date()): boolean {
  if (open) return leftOpen(open.openedAt, now) && firstToday(now);
  return counts || firstToday(now);
}
