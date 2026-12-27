// Starter and Pro (T225): which plan a shop is on today, what its next payment pays for, and the bill for moving
// up. Pure functions shared by the mock and NestJS, so the money is worked out in one place.
import { PLAN_MONTH_CHOICES, type PlanMonths, type PlanTier } from '../schemas/enums.js';
import type { PlanMove, PlanPayment } from '../schemas/settings.js';
import { PLAN_CATALOG, planAmount } from './platform.js';
import { planCoversUntil, planStatus } from './settings.js';
import { addDays, manilaDate } from './time.js';

const DAY = 86_400_000;
const PESO = 100;

/** What the database keeps about a shop's plan. */
export interface PlanBook {
  tier: PlanTier;
  // The Starter price the shop signed up at, and the Pro price it was promised (null before its first Pro day).
  priceMonthly: number;
  proPriceMonthly: number | null;
  // A planned move down and its first day; both or neither.
  nextTier: PlanTier | null;
  nextTierFrom: string | null;
  trialEndsAt: string | null;
  paidUntil: string | null;
}

/**
 * The plan on a Manila day. A planned move counts from its first day by itself, so a nightly job that is late
 * (or never ran) never gives extra days of Pro.
 */
export function planTierOn(
  book: Pick<PlanBook, 'tier' | 'nextTier' | 'nextTierFrom'>,
  now: string | Date,
): PlanTier {
  return book.nextTier && book.nextTierFrom && book.nextTierFrom <= manilaDate(now)
    ? book.nextTier
    : book.tier;
}

/** The planned move while it is still ahead, else null. */
export function planNext(
  book: Pick<PlanBook, 'tier' | 'nextTier' | 'nextTierFrom'>,
  now: string | Date,
): { tier: PlanTier; from: string } | null {
  return book.nextTier && book.nextTierFrom && book.nextTierFrom > manilaDate(now)
    ? { tier: book.nextTier, from: book.nextTierFrom }
    : null;
}

/** A month of a plan for this shop: the price it was promised, else today's price for that plan. */
export function planPrice(
  book: Pick<PlanBook, 'priceMonthly' | 'proPriceMonthly'>,
  tier: PlanTier,
): number {
  if (tier === 'starter') return book.priceMonthly;
  return tier === 'pro' && book.proPriceMonthly !== null
    ? book.proPriceMonthly
    : PLAN_CATALOG[tier].priceMonthly;
}

/** Both plans' prices for this shop, side by side. */
export function planPrices(book: Pick<PlanBook, 'priceMonthly' | 'proPriceMonthly'>) {
  return { starter: planPrice(book, 'starter'), pro: planPrice(book, 'pro') };
}

/** What a normal payment pays for: the plan that follows the paid days, at this shop's price. */
export function planRenewal(
  book: Pick<PlanBook, 'tier' | 'nextTier' | 'nextTierFrom' | 'priceMonthly' | 'proPriceMonthly'>,
  now: string | Date,
): { tier: PlanTier; priceMonthly: number } {
  const tier = planNext(book, now)?.tier ?? planTierOn(book, now);
  return { tier, priceMonthly: planPrice(book, tier) };
}

/**
 * True when this shop's owner may move to Pro. Pro is not sold yet (T136), so only a shop Super Admin marked as
 * a test sees it; a pilot shop is moved by Super Admin.
 */
export function planProOpen(shop: { isTest: boolean }): boolean {
  return PLAN_CATALOG.pro.sold || shop.isTest;
}

/** The last day the shop has now: the paid day, else the trial's last day. */
function lastDay(book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>): string | null {
  return book.paidUntil ?? (book.trialEndsAt ? manilaDate(book.trialEndsAt) : null);
}

/** The first day of Starter when the owner goes back now: after the paid days, or today when none are left. */
export function planBackFrom(
  book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>,
  now: string | Date,
): string {
  const today = manilaDate(now);
  const end = lastDay(book);
  return end && end >= today ? addDays(end, 1) : today;
}

/**
 * Where a planned move goes, while it is still ahead, when the shop's days change (extra days, Undo, Void). `pro` days move it by the same
 * number of days; Starter days, paid ahead for after the move, never do: they would make Pro longer for the
 * Starter price.
 */
export function planNextFromAfter(
  book: Pick<PlanBook, 'nextTierFrom' | 'paidUntil' | 'trialEndsAt'>,
  after: { paidUntil: string | null; trialEndsAt: string | null },
  days: 'pro' | 'starter' | 'extra',
  now: string | Date,
): string | null {
  // A move that already happened stays where it is: extra days in the grace never bring Pro back.
  if (!book.nextTierFrom || book.nextTierFrom <= manilaDate(now)) return book.nextTierFrom;
  const before = lastDay(book);
  const next = lastDay(after);
  if (!before || !next) return book.nextTierFrom;
  // Extra days are Pro days until the shop has already paid for Starter after them.
  const pro = days === 'pro' || (days === 'extra' && book.nextTierFrom === addDays(before, 1));
  return pro ? addDays(book.nextTierFrom, daysBetween(before, next)) : book.nextTierFrom;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

/** The parts of a payment the bill needs. */
export type PaidPart = Pick<
  PlanPayment,
  'status' | 'tier' | 'months' | 'amount' | 'coversFrom' | 'coversUntil'
>;

/** The day a payment counts on from; one made before that day was kept: its months back from its last day. */
function coversFromOf(p: PaidPart): string {
  if (p.coversFrom) return p.coversFrom;
  const [y = 0, m = 1, d = 1] = p.coversUntil.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - p.months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - p.months, Math.min(d, last))).toISOString().slice(0, 10);
}

/**
 * The days after today a shop still has, split in two: days it paid for, worth what each payment really cost
 * (6 months for the price of 5 is cheaper a day), and free days (a trial, extra days we gave), worth nothing in
 * money. Whole pesos, so the amount is easy to type in GCash.
 */
export function planUnused(
  book: Pick<PlanBook, 'paidUntil'>,
  payments: readonly PaidPart[],
  today: string,
): { days: number; credit: number; freeDays: number } {
  const left = book.paidUntil ? Math.max(0, daysBetween(today, book.paidUntil)) : 0;
  let days = 0;
  let worth = 0;
  for (const p of payments) {
    if (p.status !== 'approved') continue;
    const from = coversFromOf(p);
    const total = daysBetween(from, p.coversUntil);
    if (total <= 0) continue;
    const unused = Math.min(total, daysBetween(from > today ? from : today, p.coversUntil));
    if (unused <= 0) continue;
    days += unused;
    worth += (p.amount * unused) / total;
  }
  // A voided payment took days off the end: the rest are worth their share, never more days than the shop has.
  if (days > left) {
    worth = days === 0 ? 0 : (worth * left) / days;
    days = left;
  }
  return { days, credit: Math.floor(worth / PESO) * PESO, freeDays: left - days };
}

/** The last day of a move: a month (or more) from the bill's day, and the free days the shop still had. */
export function planMoveCovers(
  book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>,
  payments: readonly PaidPart[],
  months: number,
  asOf: string | Date,
): { from: string; until: string } {
  const today = manilaDate(asOf);
  if (book.paidUntil && book.paidUntil >= today) {
    const { freeDays } = planUnused(book, payments, today);
    return { from: today, until: addDays(planCoversUntil(null, months, today), freeDays) };
  }
  // On the trial, in the 7 days of grace or paused: the same days as any payment.
  const until = planCoversUntil(book.paidUntil, months, asOf, book.trialEndsAt);
  return { from: planCoversFrom(book, asOf), until };
}

/**
 * The days an approved payment pays for. It counts as of when the owner sent it, so a slow check never adds or
 * loses days; one sent after the pause counts from the approval (T162, audit M1). A move keeps its bill's day
 * and the free days the shop was given while it waited.
 */
export function planApprovalCovers(
  book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>,
  payments: readonly PaidPart[],
  payment: { months: number; sentAt: string | Date; coversFrom: string | null; moves: boolean },
  now: string | Date,
): { from: string; until: string } {
  const inTime = planStatus(book, payment.sentAt) !== 'paused';
  const at = inTime ? payment.sentAt : now;
  if (!payment.moves)
    return {
      from: planCoversFrom(book, at),
      until: planCoversUntil(book.paidUntil, payment.months, at, book.trialEndsAt),
    };
  // A bill opened before midnight and sent after it still starts on its own day.
  const billDay = payment.coversFrom;
  const own = inTime && billDay && book.paidUntil && billDay <= manilaDate(at) ? billDay : at;
  return planMoveCovers(book, payments, payment.months, own);
}

/** The day a normal payment counts on from (planCoversUntil's start). */
export function planCoversFrom(
  book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>,
  at: string | Date,
): string {
  return planCoversUntil(book.paidUntil, 0, at, book.trialEndsAt);
}

/**
 * The bill for moving to Pro: its price less the paid Starter days not used yet. Choices that would cost nothing
 * are left out (a shop paid far ahead picks more months), so paid days are never lost.
 */
export function planMove(
  book: Pick<PlanBook, 'priceMonthly' | 'proPriceMonthly' | 'paidUntil' | 'trialEndsAt'>,
  payments: readonly PaidPart[],
  sixMonthBonus: boolean,
  asOf: string | Date,
): PlanMove {
  const today = manilaDate(asOf);
  const priceMonthly = planPrice(book, 'pro');
  const unused = planUnused(book, payments, today);
  return {
    tier: 'pro',
    priceMonthly,
    asOf: today,
    ...unused,
    choices: PLAN_MONTH_CHOICES.flatMap((months: PlanMonths) => {
      const amount = planAmount(months, priceMonthly, sixMonthBonus) - unused.credit;
      if (amount < PESO) return [];
      return [{ months, amount, coversUntil: planMoveCovers(book, payments, months, asOf).until }];
    }),
  };
}

/**
 * The newest payment a payment's days went into, or null: an approved move to Pro after it that took unused days
 * off. That one is voided first, or the same days would come off twice.
 */
export function planMoveAfter<
  P extends Pick<PlanPayment, 'id' | 'status' | 'credit' | 'submittedAt'>,
>(payments: readonly P[], payment: Pick<PlanPayment, 'id' | 'submittedAt'>): P | null {
  return (
    payments.find(
      (p) =>
        p.id !== payment.id &&
        p.status === 'approved' &&
        p.credit > 0 &&
        p.submittedAt > payment.submittedAt,
    ) ?? null
  );
}
