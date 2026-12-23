import { describe, expect, it } from 'vitest';
import { planTimeLeft, type PlanPayment } from '../src/index.js';

const now = '2026-12-23T04:00:00.000Z';
const paid = (months: PlanPayment['months']): PlanPayment => ({
  id: 'p1',
  months,
  amount: 39900,
  method: 'gcash',
  reference: '2285172163974',
  status: 'approved',
  submittedAt: '2026-12-22T04:00:00.000Z',
  coversUntil: '2027-01-22',
  rejectReason: null,
  proofUrl: null,
  receiptNo: null,
  voidReason: null,
});
const plan = { trialEndsAt: null, paidUntil: null, graceUntil: null, history: [] };

describe('planTimeLeft (T203)', () => {
  it('counts the paid days left against what was last paid', () => {
    const one = { ...plan, status: 'active' as const, paidUntil: '2027-01-07' };
    expect(planTimeLeft({ ...one, history: [paid(1)] }, now)).toEqual({
      until: '2027-01-07',
      days: 15,
      left: 0.5,
    });
    expect(planTimeLeft({ ...one, history: [paid(3)] }, now)?.left).toBeCloseTo(1 / 6);
  });

  it('never shows more than a full bar or fewer than no days', () => {
    expect(planTimeLeft({ ...plan, status: 'active', paidUntil: '2027-05-01' }, now)?.left).toBe(1);
    expect(planTimeLeft({ ...plan, status: 'due', paidUntil: '2026-12-20' }, now)?.days).toBe(0);
  });

  it('counts the free trial by the Manila day, and the days of grace', () => {
    // 11 PM in Manila on Jan 2.
    const trial = { ...plan, status: 'trial' as const, trialEndsAt: '2027-01-02T15:00:00.000Z' };
    expect(planTimeLeft(trial, now)).toMatchObject({ until: '2027-01-02', days: 10 });
    expect(
      planTimeLeft({ ...plan, status: 'overdue', graceUntil: '2026-12-26' }, now),
    ).toMatchObject({ days: 3, left: 3 / 7 });
  });

  it('has nothing left once the shop is paused', () => {
    expect(planTimeLeft({ ...plan, status: 'paused', paidUntil: '2026-12-01' }, now)).toBeNull();
  });
});
