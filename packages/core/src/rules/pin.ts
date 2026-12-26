// A member's PIN (T216): how long it is, which ones are too easy, and how many wrong tries it takes to wait.
import { manilaDate } from './time.js';

export const PIN_LENGTHS = [4, 6] as const;
export type PinLength = (typeof PIN_LENGTHS)[number];

// A PIN from the shop works this long, and only opens "set your own PIN".
export const STARTER_PIN_DAYS = 14;
export const PIN_TRIES = 5;
export const PIN_WAIT_MINUTES = 15;
// Wrong tries on one Manila day before the PIN is turned off until the shop gives a new one.
export const PIN_DAY_TRIES = 10;

export type PinProblem = 'length' | 'easy';

/** Too easy to guess: one digit repeated, a run up or down (1234, 9876, 7890), or a short piece repeated (1212). */
export function isEasyPin(pin: string): boolean {
  if (/^(\d)\1*$/.test(pin) || /^(\d{2,3})\1+$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((d, i) => (d - (digits[i] ?? 0) + 10) % 10);
  return steps.every((s) => s === 1) || steps.every((s) => s === 9);
}

export function pinProblem(pin: string, length: PinLength): PinProblem | null {
  if (!/^\d+$/.test(pin) || pin.length !== length) return 'length';
  return isEasyPin(pin) ? 'easy' : null;
}

export interface PinTries {
  fails: number;
  lockedUntil: string | null;
  dayFails: number;
  failsOn: string | null;
  offAt: string | null;
}

/**
 * Counts a try before the PIN is checked, so many tries at once never get more than the limit. Null when
 * this PIN may not be tried now (waiting, or off).
 */
export function countPinTry(state: PinTries, now: Date): PinTries | null {
  if (state.offAt) return null;
  if (state.lockedUntil && new Date(state.lockedUntil) > now) return null;
  const today = manilaDate(now);
  const fails = (state.lockedUntil ? 0 : Math.min(state.fails, PIN_TRIES - 1)) + 1;
  const dayFails = (state.failsOn === today ? state.dayFails : 0) + 1;
  return {
    fails,
    lockedUntil:
      fails >= PIN_TRIES ? new Date(now.getTime() + PIN_WAIT_MINUTES * 60_000).toISOString() : null,
    dayFails,
    failsOn: today,
    offAt: dayFails >= PIN_DAY_TRIES ? now.toISOString() : null,
  };
}

/** The try was not a wrong one after all: the right PIN (`right`), or meant for someone sharing the number. */
export function takeBackPinTry(state: PinTries, right: boolean): PinTries {
  return {
    ...state,
    fails: right ? 0 : Math.max(0, state.fails - 1),
    dayFails: Math.max(0, state.dayFails - 1),
    lockedUntil: null,
    offAt: null,
  };
}
