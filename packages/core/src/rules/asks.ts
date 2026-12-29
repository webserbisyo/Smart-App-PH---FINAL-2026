// A yes for big money (T230): how long a question waits, what it is now, and when a cashier has to ask. The API
// decides; the screens show the same.
import type { AskState, AskStatus } from '../schemas/ask-enums.js';
import type { CashierLimit, StaffRole } from '../schemas/enums.js';
import { GIVE_BACK_LIMITS } from './team.js';

/** After this nobody should keep a customer standing: the screen offers "Give it back later". */
export const ASK_PATIENCE_MINUTES = 2;

/** A question nobody answered, or a yes nobody used, is over after this. */
export const ASK_ENDS_MINUTES = 15;

/** The customer's number on a promise is deleted this long after the money was sent or refused. */
export const SEND_TO_KEEP_DAYS = 30;

const MINUTE = 60_000;

/** What a question is now. Nothing has to run to end it: the times say it. */
export function askStatus(
  ask: {
    state: AskState;
    askedAt: string;
    answeredAt: string | null;
    usedAt: string | null;
    promisedAt: string | null;
  },
  now: Date,
): AskStatus {
  const over = (since: string) =>
    now.getTime() - new Date(since).getTime() >= ASK_ENDS_MINUTES * MINUTE;
  if (ask.promisedAt !== null) {
    if (ask.state === 'waiting') return 'promised';
    return ask.state === 'yes' ? 'sent' : 'refused';
  }
  if (ask.state === 'waiting') return over(ask.askedAt) ? 'ended' : 'waiting';
  if (ask.state === 'yes') {
    if (ask.usedAt !== null) return 'used';
    return over(ask.answeredAt ?? ask.askedAt) ? 'ended' : 'yes';
  }
  return ask.state;
}

export interface GiveBackRoom {
  // Whether this amount needs a yes, and which rule says so.
  asks: 'always' | 'each' | 'day' | null;
  // What they may still give back alone today after this one; null when there is no limit.
  left: number | null;
}

/** What the owner's limit says about an amount this person is about to give back, after today's others. */
export function giveBackRoom(
  role: StaffRole,
  limit: CashierLimit,
  amount: number,
  givenAlone: number,
): GiveBackRoom {
  const { each, day } = GIVE_BACK_LIMITS[limit];
  if (role !== 'cashier' || each === null || day === null) return { asks: null, left: null };
  const left = Math.max(0, day - givenAlone);
  if (amount <= 0) return { asks: null, left };
  if (each === 0) return { asks: 'always', left: 0 };
  if (amount > each) return { asks: 'each', left };
  if (amount > left) return { asks: 'day', left };
  return { asks: null, left: left - amount };
}

/** The most they may let out alone right now; null when there is no limit. "Take ₱200 off instead" (T231). */
export function mostAlone(limit: CashierLimit, givenAlone: number): number | null {
  const { each, day } = GIVE_BACK_LIMITS[limit];
  return each === null || day === null ? null : Math.max(0, Math.min(each, day - givenAlone));
}
