// The team's rules (T227): how many people, how long a first PIN and a login last, and how much money a cashier may
// give back alone. The API checks them; the screens only say them.
import type { CashierLimit, ShopDeviceKind, StaffRole } from '../schemas/enums.js';

/** People a Pro shop can have on at the same time, the owner not counted. */
export const STAFF_MAX = 5;

export const STAFF_PIN_LENGTH = 4;

/** The first PIN, handed over by the owner, works for a day and only opens "pick your own PIN". */
export const FIRST_PIN_HOURS = 24;

/**
 * How long a link or QR lets a device in, until someone logs in on it (T242). A tablet is scanned on the spot; a
 * person's own phone gets it by chat, so it lasts as long as their first PIN.
 */
export const DEVICE_LINK_MINUTES: Readonly<Record<ShopDeviceKind, number>> = {
  shared: 15,
  own: FIRST_PIN_HOURS * 60,
};

/** The screen locks after this long without a tap. */
export const LOCK_AFTER_MINUTES: Readonly<Record<ShopDeviceKind, number>> = { shared: 2, own: 30 };

/** While a cashier waits for a yes nobody taps, so the screen stays open a little longer (T230). */
export const LOCK_WHILE_ASKING_MINUTES = 5;

/** A login the API heard nothing from for this long is over (a closed page, a tablet that went to sleep). */
export const IDLE_ENDS_MINUTES: Readonly<Record<ShopDeviceKind, number>> = {
  shared: 15,
  own: 12 * 60,
};

/** The longest a login can last, however busy. */
export const LOGIN_HOURS: Readonly<Record<ShopDeviceKind, number>> = { shared: 16, own: 24 * 30 };

/** Heard from this recently means "on now". */
export const ON_NOW_MINUTES = 5;

/** The cart under a lock screen waits this long for the same person. */
export const LOCKED_WORK_MINUTES = 30;

export interface GiveBackLimit {
  /** Centavos at one time and on one day; null is no limit, 0 is never alone. */
  each: number | null;
  day: number | null;
}

export const GIVE_BACK_LIMITS: Readonly<Record<CashierLimit, GiveBackLimit>> = {
  ask: { each: 0, day: 0 },
  small: { each: 20_000, day: 50_000 },
  big: { each: 50_000, day: 100_000 },
  open: { each: null, day: null },
};

/** Whether this person may give this much back alone, after what they already gave back today. */
export function mayGiveBack(
  role: StaffRole,
  limit: CashierLimit,
  amount: number,
  givenToday: number,
): boolean {
  if (amount <= 0) return true;
  if (role === 'kitchen') return false;
  if (role !== 'cashier') return true;
  const { each, day } = GIVE_BACK_LIMITS[limit];
  return (each === null || amount <= each) && (day === null || givenToday + amount <= day);
}

/** The name on a face: the first word, with the next word's letter when two people share it ("Jen F."). */
export function callName(name: string, everyone: readonly string[]): string {
  const [first = name, second = ''] = name.trim().split(/\s+/);
  const twins = everyone.filter(
    (other) => (other.trim().split(/\s+/)[0] ?? '').toLowerCase() === first.toLowerCase(),
  );
  return twins.length > 1 && second ? `${first} ${second.charAt(0).toUpperCase()}.` : first;
}
