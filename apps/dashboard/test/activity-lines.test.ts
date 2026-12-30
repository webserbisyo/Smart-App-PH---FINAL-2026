import { describe, expect, it } from 'vitest';
import { activityAmount, type ActivityLine, type Actor } from '@smartapp/core';
import { lineLook, lineWords } from '../src/app/activity/line-look.js';

const base = { id: 'x-1', at: '2026-12-27T04:00:00.000Z', by: { kind: 'owner' as const } };
const order = { id: 'o1', orderNo: 7 };
const member = { id: 'm1', name: 'Ana Cruz' };

const jen: Actor = {
  kind: 'staff',
  person: { id: 'staff-jen', name: 'Jen', role: 'cashier', avatar: null },
};
const nameOf = (actor: Actor) => (actor.kind === 'staff' ? actor.person.name : 'You');

const says = (line: ActivityLine) => {
  const { text, detail } = lineWords(line, nameOf);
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

  it('cash from the drawer says what it was for and who said yes (T232)', () => {
    const line = { ...base, by: jen, kind: 'cash_out' as const, amount: 50000, note: null };
    expect(says({ ...line, why: 'supplies', yes: { kind: 'owner' } })).toEqual([
      'took cash from the drawer',
      50000,
      'Buy supplies · You said yes',
    ]);
    expect(says({ ...line, why: 'other', note: 'Water delivery', yes: null })[2]).toBe(
      'Water delivery',
    );
  });

  it('a closed drawer says whose it was, and only a wrong count stands out (T232)', () => {
    const line = {
      ...base,
      by: jen,
      kind: 'drawer_closed' as const,
      whose: jen,
      shouldBe: 100000,
    };
    const exact = lineWords({ ...line, counted: 100000 }, nameOf);
    expect(exact).toMatchObject({ detail: 'Exact' });
    expect(exact.look ?? null).toBeNull();
    expect(lineWords({ ...line, counted: 95000 }, nameOf).look).toBe('₱50 short');
    expect(lineWords({ ...line, counted: null }, nameOf).look).toBe('Not counted');
    expect(lineWords({ ...line, by: { kind: 'owner' }, counted: 100500 }, nameOf)).toMatchObject({
      text: expect.stringContaining('Jen’s drawer'),
      look: '₱5 extra',
    });
  });
});
