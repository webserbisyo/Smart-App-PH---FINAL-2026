import { describe, expect, it } from 'vitest';
import {
  planApprovalCovers,
  planBackFrom,
  planMove,
  planMoveAfter,
  planMoveCovers,
  planNext,
  planNextFromAfter,
  planPrice,
  planProOpen,
  planRenewal,
  planTierOn,
  planUnused,
  planWithoutPayment,
  type PaidPart,
  type PlanBook,
  type PlanPaymentStatus,
} from '../src/index.js';

const mnl = (day: string, clock = '09:00') => new Date(`${day}T${clock}:00+08:00`);
const starter: PlanBook = {
  tier: 'starter',
  priceMonthly: 39_900,
  proPriceMonthly: null,
  nextTier: null,
  nextTierFrom: null,
  trialEndsAt: null,
  paidUntil: '2027-01-10',
};
const pro: PlanBook = { ...starter, tier: 'pro', proPriceMonthly: 99_900 };
const leaving: PlanBook = { ...pro, nextTier: 'starter', nextTierFrom: '2027-01-11' };
const paid = (part: Partial<PaidPart>): PaidPart => ({
  status: 'approved',
  tier: 'starter',
  months: 1,
  amount: 39_900,
  coversFrom: '2026-12-10',
  coversUntil: '2027-01-10',
  ...part,
});

describe('the plan on a day (T225)', () => {
  it('a planned move counts from its first day by itself, never a day late', () => {
    expect(planTierOn(leaving, mnl('2027-01-10', '23:59'))).toBe('pro');
    expect(planTierOn(leaving, mnl('2027-01-11', '00:00'))).toBe('starter');
    expect(planNext(leaving, mnl('2027-01-10'))).toEqual({ tier: 'starter', from: '2027-01-11' });
    expect(planNext(leaving, mnl('2027-01-11'))).toBeNull();
    expect(planTierOn(starter, mnl('2027-01-11'))).toBe('starter');
  });

  it('the next payment is for the plan that follows, at the price this shop was promised', () => {
    const now = mnl('2026-12-27');
    expect(planRenewal(starter, now)).toEqual({ tier: 'starter', priceMonthly: 39_900 });
    expect(planRenewal(pro, now)).toEqual({ tier: 'pro', priceMonthly: 99_900 });
    expect(planRenewal(leaving, now)).toEqual({ tier: 'starter', priceMonthly: 39_900 });
    expect(planPrice({ priceMonthly: 29_900, proPriceMonthly: 79_900 }, 'pro')).toBe(79_900);
    expect(planPrice({ priceMonthly: 29_900, proPriceMonthly: null }, 'starter')).toBe(29_900);
  });

  it('only a test shop sees Pro until it is sold', () => {
    expect(planProOpen({ isTest: false })).toBe(false);
    expect(planProOpen({ isTest: true })).toBe(true);
  });
});

describe('going back to Starter (T225)', () => {
  it('starts after the paid days, or today when none are left', () => {
    expect(planBackFrom(pro, mnl('2026-12-27'))).toBe('2027-01-11');
    expect(planBackFrom(pro, mnl('2027-01-10', '23:59'))).toBe('2027-01-11');
    expect(planBackFrom(pro, mnl('2027-01-13'))).toBe('2027-01-13');
    expect(
      planBackFrom(
        { paidUntil: null, trialEndsAt: mnl('2027-01-02').toISOString() },
        mnl('2026-12-27'),
      ),
    ).toBe('2027-01-03');
  });

  const now = mnl('2026-12-27');
  it('extra days are Pro days until Starter is already paid after them', () => {
    const after = { paidUntil: '2027-01-17', trialEndsAt: null };
    expect(planNextFromAfter(leaving, after, 'extra', now)).toBe('2027-01-18');
    // Starter paid ahead to 10 February: the extra days are Starter days.
    const ahead = { ...leaving, paidUntil: '2027-02-10' };
    expect(
      planNextFromAfter(ahead, { paidUntil: '2027-02-17', trialEndsAt: null }, 'extra', now),
    ).toBe('2027-01-11');
  });

  it('a Starter payment never makes Pro longer, and a Pro payment taken back makes it shorter', () => {
    const paidAhead = { paidUntil: '2027-02-10', trialEndsAt: null };
    expect(planNextFromAfter(leaving, paidAhead, 'starter', now)).toBe('2027-01-11');
    const ahead = { ...leaving, paidUntil: '2027-02-10' };
    expect(
      planNextFromAfter(ahead, { paidUntil: '2027-01-10', trialEndsAt: null }, 'pro', now),
    ).toBe('2026-12-11');
  });

  it('extra days in the grace never bring Pro back', () => {
    expect(
      planNextFromAfter(
        leaving,
        { paidUntil: '2027-01-20', trialEndsAt: null },
        'extra',
        mnl('2027-01-13'),
      ),
    ).toBe('2027-01-11');
    expect(planNextFromAfter(pro, { paidUntil: null, trialEndsAt: null }, 'extra', now)).toBeNull();
  });
});

describe('unused Starter days (T225)', () => {
  it('are worth what each payment really cost, in whole pesos', () => {
    // 14 of 31 days left: 399 × 14 ÷ 31 = 180.19.
    expect(planUnused(starter, [paid({})], '2026-12-27')).toEqual({
      days: 14,
      credit: 18_000,
      freeDays: 0,
    });
    // 6 months for the price of 5: a day costs less, so it is worth less.
    const six = paid({
      months: 6,
      amount: 199_500,
      coversFrom: '2026-12-26',
      coversUntil: '2027-06-26',
    });
    const unused = planUnused({ paidUntil: '2027-06-26' }, [six], '2026-12-27');
    expect(unused.days).toBe(181);
    expect(unused.credit).toBe(198_400);
    expect(unused.credit).toBeLessThanOrEqual(six.amount);
  });

  it('free days stay days and are never money', () => {
    // 7 extra days we gave after the paid ones.
    expect(planUnused({ paidUntil: '2027-01-17' }, [paid({})], '2026-12-27')).toEqual({
      days: 14,
      credit: 18_000,
      freeDays: 7,
    });
    expect(planUnused({ paidUntil: '2027-01-05' }, [], '2026-12-27')).toEqual({
      days: 0,
      credit: 0,
      freeDays: 9,
    });
  });

  it('adds up payments made one after the other, and skips what was not approved', () => {
    const next = paid({ coversFrom: '2027-01-10', coversUntil: '2027-02-10' });
    expect(planUnused({ paidUntil: '2027-02-10' }, [next, paid({})], '2026-12-27')).toEqual({
      days: 45,
      credit: 57_900,
      freeDays: 0,
    });
    const refused = [
      paid({ status: 'rejected' }),
      paid({ status: 'pending' }),
      paid({ status: 'voided' }),
    ];
    expect(planUnused(starter, refused, '2026-12-27').credit).toBe(0);
  });

  it('after a void, never counts more days than the shop has', () => {
    // The first month was voided, so the second one now ends on 10 January.
    const next = paid({ coversFrom: '2027-01-10', coversUntil: '2027-02-10' });
    expect(planUnused(starter, [next, paid({ status: 'voided' })], '2026-12-27')).toEqual({
      days: 14,
      credit: 18_000,
      freeDays: 0,
    });
  });

  it('is nothing on the last paid day, in the grace, or on the trial', () => {
    expect(planUnused(starter, [paid({})], '2027-01-10').credit).toBe(0);
    expect(planUnused(starter, [paid({})], '2027-01-13')).toEqual({
      days: 0,
      credit: 0,
      freeDays: 0,
    });
    expect(planUnused({ paidUntil: null }, [], '2026-12-27')).toEqual({
      days: 0,
      credit: 0,
      freeDays: 0,
    });
  });

  it('reads a payment from before the day was kept', () => {
    expect(planUnused(starter, [paid({ coversFrom: null })], '2026-12-27').credit).toBe(18_000);
    // 31 March less one month is the last day of February.
    const march = paid({ coversFrom: null, coversUntil: '2027-03-31' });
    expect(planUnused({ paidUntil: '2027-03-31' }, [march], '2027-03-01').days).toBe(30);
  });
});

describe('the bill for Pro (T225)', () => {
  it('is Pro less the unused days, and the month starts today', () => {
    const bill = planMove(starter, [paid({})], true, mnl('2026-12-27'));
    expect(bill).toMatchObject({
      priceMonthly: 99_900,
      asOf: '2026-12-27',
      days: 14,
      credit: 18_000,
    });
    expect(bill.choices).toEqual([
      { months: 1, amount: 81_900, coversUntil: '2027-01-27' },
      { months: 3, amount: 281_700, coversUntil: '2027-03-27' },
      { months: 6, amount: 481_500, coversUntil: '2027-06-27' },
    ]);
  });

  it('leaves out a choice that would cost nothing, so no paid day is lost', () => {
    const six = paid({
      months: 6,
      amount: 199_500,
      coversFrom: '2026-12-26',
      coversUntil: '2027-06-26',
    });
    const book = { ...starter, paidUntil: '2027-06-26' };
    const bill = planMove(book, [six], true, mnl('2026-12-27'));
    expect(bill.choices.map((c) => [c.months, c.amount])).toEqual([
      [3, 101_300],
      [6, 301_100],
    ]);
    // Two years paid ahead: nothing to pay, so the owner messages us.
    const years = paid({ amount: 900_000, coversFrom: '2026-12-26', coversUntil: '2028-12-26' });
    expect(
      planMove({ ...starter, paidUntil: '2028-12-26' }, [years], true, mnl('2026-12-27')).choices,
    ).toEqual([]);
  });

  it('keeps the trial, never makes the grace free, and starts today after a pause', () => {
    const now = mnl('2026-12-27');
    const trial = { paidUntil: null, trialEndsAt: mnl('2027-01-02').toISOString() };
    expect(planMoveCovers(trial, [], 1, now)).toEqual({ from: '2027-01-02', until: '2027-02-02' });
    expect(planMoveCovers({ paidUntil: '2026-12-24', trialEndsAt: null }, [], 1, now)).toEqual({
      from: '2026-12-24',
      until: '2027-01-24',
    });
    expect(planMoveCovers({ paidUntil: '2026-12-10', trialEndsAt: null }, [], 1, now)).toEqual({
      from: '2026-12-27',
      until: '2027-01-27',
    });
  });

  it('adds the free days to the end', () => {
    const book = { paidUntil: '2027-01-17', trialEndsAt: null };
    expect(planMoveCovers(book, [paid({})], 1, mnl('2026-12-27')).until).toBe('2027-02-03');
  });

  it('a payment whose days went into a move is voided after it', () => {
    const status: PlanPaymentStatus = 'approved';
    const old = { id: 'a', status, credit: 0, submittedAt: '2026-12-10T01:00:00.000Z' };
    const move = { id: 'b', status, credit: 18_000, submittedAt: '2026-12-27T01:00:00.000Z' };
    expect(planMoveAfter([move, old], old)?.id).toBe('b');
    expect(planMoveAfter([move, old], move)).toBeNull();
    expect(planMoveAfter([{ ...move, status: 'voided' }, old], old)).toBeNull();
  });

  it('taking a move back gives the Starter days back, also after extra days', () => {
    const move = {
      paidUntilBefore: '2027-06-26',
      trialEndsBefore: null,
      paidUntilAfter: '2027-03-27',
    };
    expect(planWithoutPayment({ paidUntil: '2027-03-27', trialEndsAt: null }, move).paidUntil).toBe(
      '2027-06-26',
    );
    expect(planWithoutPayment({ paidUntil: '2027-04-03', trialEndsAt: null }, move).paidUntil).toBe(
      '2027-07-03',
    );
  });
});

describe('approving a payment (T162, audit M1)', () => {
  // Paid until Dec 1: grace to Dec 8, pauses Dec 9.
  const plan = { trialEndsAt: null, paidUntil: '2026-12-01' };
  const until = (book: Pick<PlanBook, 'paidUntil' | 'trialEndsAt'>, sentAt: Date, now: Date) =>
    planApprovalCovers(book, [], { months: 1, sentAt, coversFrom: null, moves: false }, now).until;

  it('counts from the paid-until day when sent before the pause, however late we check', () => {
    const sent = mnl('2026-12-08', '21:00');
    expect(until(plan, sent, mnl('2026-12-08', '22:00'))).toBe('2027-01-01');
    // Approved 2 days later: still Jan 1, so the wait adds no free days.
    expect(until(plan, sent, mnl('2026-12-10', '10:00'))).toBe('2027-01-01');
  });

  it('counts from the approval day when sent after the pause', () => {
    const sent = mnl('2026-12-09', '10:00');
    expect(until(plan, sent, mnl('2026-12-11', '10:00'))).toBe('2027-01-11');
  });

  it('keeps the trial days on a payment sent during the trial', () => {
    const trial = { trialEndsAt: '2026-12-12T07:00:00.000Z', paidUntil: null };
    const sent = mnl('2026-12-05', '10:00');
    expect(until(trial, sent, mnl('2026-12-13', '10:00'))).toBe('2027-01-12');
  });
});
