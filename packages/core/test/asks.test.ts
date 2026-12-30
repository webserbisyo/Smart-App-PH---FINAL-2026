import { describe, expect, it } from 'vitest';
import { AskInputSchema, askStatus, giveBackRoom, mayGiveBack, mostAlone } from '../src/index.js';

const NOW = new Date('2027-01-05T04:00:00Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const ask = {
  state: 'waiting',
  askedAt: ago(1),
  answeredAt: null,
  usedAt: null,
  promisedAt: null,
} as const;

describe('what a question is now (T230)', () => {
  it('waits for 15 minutes, then it is over by itself', () => {
    expect(askStatus(ask, NOW)).toBe('waiting');
    expect(askStatus({ ...ask, askedAt: ago(14.9) }, NOW)).toBe('waiting');
    expect(askStatus({ ...ask, askedAt: ago(15) }, NOW)).toBe('ended');
  });

  it('a yes works for 15 minutes after the answer, and once', () => {
    const yes = { ...ask, state: 'yes', askedAt: ago(20), answeredAt: ago(10) } as const;
    expect(askStatus(yes, NOW)).toBe('yes');
    expect(askStatus({ ...yes, answeredAt: ago(15) }, NOW)).toBe('ended');
    expect(askStatus({ ...yes, usedAt: ago(1) }, NOW)).toBe('used');
  });

  it('a promise waits without an end, until it is sent or refused', () => {
    const later = { ...ask, askedAt: ago(5000), promisedAt: ago(4990) };
    expect(askStatus(later, NOW)).toBe('promised');
    const sent = { state: 'yes', answeredAt: ago(1), usedAt: ago(1) } as const;
    expect(askStatus({ ...later, ...sent }, NOW)).toBe('sent');
    expect(askStatus({ ...later, state: 'no', answeredAt: ago(1) }, NOW)).toBe('refused');
  });

  it('no, taken back and asked again stay what they are', () => {
    for (const state of ['no', 'stopped', 'ended'] as const)
      expect(askStatus({ ...ask, state }, NOW)).toBe(state);
  });
});

describe('when a cashier has to ask (T230)', () => {
  it('says which rule it is, and what is left of today', () => {
    expect(giveBackRoom('cashier', 'small', 20000, 0)).toEqual({ asks: null, left: 30000 });
    expect(giveBackRoom('cashier', 'small', 20100, 0)).toEqual({ asks: 'each', left: 50000 });
    // Three times 200 is 600: the third one asks.
    expect(giveBackRoom('cashier', 'small', 20000, 40000)).toEqual({ asks: 'day', left: 10000 });
    expect(giveBackRoom('cashier', 'ask', 100, 0)).toEqual({ asks: 'always', left: 0 });
    expect(giveBackRoom('cashier', 'open', 999900, 999900)).toEqual({ asks: null, left: null });
  });

  it('never asks a manager or the owner', () => {
    for (const role of ['manager', 'owner'] as const)
      expect(giveBackRoom(role, 'ask', 100000, 0)).toEqual({ asks: null, left: null });
  });

  it('agrees with the rule the API checks', () => {
    for (const limit of ['ask', 'small', 'big', 'open'] as const)
      for (const amount of [0, 100, 20000, 20100, 50000, 50100])
        for (const given of [0, 30000, 50000, 90000, 200000])
          expect(giveBackRoom('cashier', limit, amount, given).asks === null).toBe(
            mayGiveBack('cashier', limit, amount, given),
          );
  });
});

describe('the most a cashier may take off alone (T231)', () => {
  it('is what is left of the day, up to the limit for one time', () => {
    expect(mostAlone('small', 0)).toBe(20000);
    expect(mostAlone('small', 38000)).toBe(12000);
    expect(mostAlone('small', 60000)).toBe(0);
    expect(mostAlone('ask', 0)).toBe(0);
    expect(mostAlone('open', 900000)).toBeNull();
  });

  it('is always a yes to itself', () => {
    for (const limit of ['small', 'big'] as const)
      for (const given of [0, 30000, 49000])
        expect(mayGiveBack('cashier', limit, mostAlone(limit, given) ?? 0, given)).toBe(true);
  });
});

describe('what a question may be about (T230)', () => {
  const base = { orderId: 'o-1', amount: 100 };
  it('takes exactly what each kind needs', () => {
    const what = { picks: [{ lineId: 'l-1', qty: 1 }], why: 'bad', method: 'cash' };
    expect(AskInputSchema.safeParse({ cause: 'returned', ...base, ...what }).success).toBe(true);
    expect(AskInputSchema.safeParse({ cause: 'returned', ...base }).success).toBe(false);
    expect(AskInputSchema.safeParse({ cause: 'cancelled', ...base, reason: ' ' }).success).toBe(
      false,
    );
    expect(AskInputSchema.safeParse({ cause: 'smaller_order', ...base, reason: 'x' }).success).toBe(
      false,
    );
    expect(AskInputSchema.safeParse({ cause: 'smaller_order', ...base, amount: 0 }).success).toBe(
      false,
    );
  });
});
