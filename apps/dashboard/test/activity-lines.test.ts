import { describe, expect, it } from 'vitest';
import { activityAmount, type ActivityLine } from '@smartapp/core';
import { lineLook, lineWords } from '../src/features/team/line-look.js';

const base = { id: 'x-1', at: '2026-12-27T04:00:00.000Z', by: { kind: 'owner' as const } };
const order = { id: 'o1', orderNo: 7 };
const member = { id: 'm1', name: 'Ana Cruz' };

const says = (line: ActivityLine) => {
  const { text, detail } = lineWords(line);
  return [text, activityAmount(line), detail];
};

describe('Activity sentences (T226)', () => {
  it('money that went back names the amount, the order and the way', () => {
    expect(says({ ...base, kind: 'give_back', order, amount: 18900, method: 'gcash' })).toEqual([
      'gave money back',
      18900,
      'Order #007 · GCash',
    ]);
    expect(says({ ...base, kind: 'cancelled', order, amount: 6900, note: 'Out of buns' })).toEqual([
      'cancelled order #007 and gave back',
      6900,
      'Out of buns',
    ]);
  });

  it('a cancel nobody had paid shows no amount and stays quiet', () => {
    const line: ActivityLine = { ...base, kind: 'cancelled', order, amount: 0, note: null };
    expect(says(line)).toEqual(['cancelled order #007', null, null]);
    expect(lineLook(line).tone).toContain('bg-muted');
  });

  it('stamps say how many, who and why, and taking them off reads the other way round', () => {
    const stamps = { ...base, kind: 'stamps' as const, member, reason: 'correction' as const };
    expect(says({ ...stamps, count: 2, note: 'Forgot to scan' })).toEqual([
      'gave Ana Cruz 2 stamps',
      null,
      'Correction · Forgot to scan',
    ]);
    expect(says({ ...stamps, count: -1, note: null })).toEqual([
      'took 1 stamp from Ana Cruz',
      null,
      'Correction',
    ]);
  });

  it('a pasted list of members is one line with the count', () => {
    expect(
      says({ ...base, kind: 'member_changed', member: null, count: 12, what: 'added' }),
    ).toEqual(['added 12 members', null, null]);
  });

  it('a price and a way to pay say what changed', () => {
    expect(
      says({
        ...base,
        kind: 'price_changed',
        itemId: 'i1',
        subject: 'Kanto Fries',
        before: 6900,
        after: 7900,
      }),
    ).toEqual(['changed the price of Kanto Fries', null, '₱69 to ₱79']);
    expect(says({ ...base, kind: 'account_changed', subject: 'GCash ending 4821' })).toEqual([
      'changed a way to pay',
      null,
      'GCash ending 4821',
    ]);
  });
});
