// Locking the screen (T227). The lock screen is a page of its own, outside the shell: nothing of the shop is left
// under it, and what was read is forgotten. The New order cart is kept on the device for the person who made it
// (saved.ts), so locking never costs work.
import { LOCK_WHILE_ASKING_MINUTES, LOCKED_WORK_MINUTES, type StaffFaceData } from '@smartapp/core';
import { z } from 'zod';
import { JOB_HOME, mayOpen } from './job-pages.js';
import { jobOf, type StaffHere } from './me.js';

const MINUTE = 60_000;
// "Ask the manager": the next person opens the order that was on the screen, for this long.
const HAND_OVER_MINUTES = 5;

const LOCK_KEY = 'smartapp:lock';
const BACK_KEY = 'smartapp:lock-back';
const BackSchema = z.object({ who: z.string(), href: z.string(), at: z.number() });
type Back = z.infer<typeof BackSchema>;

let lockInMemory = false;
let backInMemory: Back | null = null;

/** The lock was asked for and the API has not said yes yet: with no signal, a reload must not open the shop again. */
export function lockWanted(): boolean {
  try {
    return window.localStorage.getItem(LOCK_KEY) !== null;
  } catch {
    return lockInMemory;
  }
}

export function setLockWanted(on: boolean): void {
  lockInMemory = on;
  try {
    if (on) window.localStorage.setItem(LOCK_KEY, '1');
    else window.localStorage.removeItem(LOCK_KEY);
  } catch {
    // Storage blocked: it holds until the page closes.
  }
}

// Windows on this page where somebody stands and waits without a tap (a yes for money, T230).
let waiting = 0;

/** Holds the clock back while such a window is open; call what it returns when the window goes. */
export function holdLock(): () => void {
  waiting += 1;
  return () => {
    waiting -= 1;
  };
}

/** How long this screen may go without a tap. */
export function lockAfter(minutes: number): number {
  return waiting > 0 ? Math.max(minutes, LOCK_WHILE_ASKING_MINUTES) : minutes;
}

/** The page under the lock, for the person who comes back to it. */
export function rememberPage(person: StaffFaceData | null, href: string, now = Date.now()): void {
  backInMemory = person ? { who: person.id, href, at: now } : null;
  try {
    if (backInMemory) window.sessionStorage.setItem(BACK_KEY, JSON.stringify(backInMemory));
    else window.sessionStorage.removeItem(BACK_KEY);
  } catch {
    // Storage blocked: kept in memory only.
  }
}

function rememberedPage(): Back | null {
  try {
    const raw = window.sessionStorage.getItem(BACK_KEY);
    if (raw === null) return backInMemory;
    const parsed = BackSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return backInMemory;
  }
}

/** Whether this person left something open here a short while ago. */
export function leftWork(personId: string, now = Date.now()): boolean {
  const back = rememberedPage();
  return back?.who === personId && now - back.at < LOCKED_WORK_MINUTES * MINUTE;
}

/** Where a person goes after their PIN: back to their own page, to the order they were called for, or their first page. */
export function pageAfterLock(staff: StaffHere, now = Date.now()): string {
  const back = rememberedPage();
  const job = jobOf(staff);
  const first = JOB_HOME[job];
  if (!back) return first;
  const [path = '/', search = ''] = back.href.split('?');
  if (!mayOpen(job, path)) return first;
  if (leftWork(staff.person.id, now)) return back.href;
  const order = new URLSearchParams(search).get('order');
  const called = path === '/orders' && order !== null && now - back.at < HAND_OVER_MINUTES * MINUTE;
  return called ? `/orders?${new URLSearchParams({ order }).toString()}` : first;
}
