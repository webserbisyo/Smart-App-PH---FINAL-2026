import { describe, expect, it } from 'vitest';
import {
  giveBackParts,
  paidFromRows,
  paymentAccount,
  soldFor,
  type MoneyRow,
} from '../src/index.js';

const row = (over: Partial<MoneyRow> & Pick<MoneyRow, 'method' | 'amount'>): MoneyRow => ({
  kind: 'payment',
  cause: null,
  accountId: null,
  ...over,
});
const cash = { paymentMethod: 'cash' } as const;

describe('what the rows of an order add up to (T226)', () => {
  it('counts payments, less change given back after an edit', () => {
    const rows = [
      row({ method: 'cash', amount: 20000 }),
      row({ method: 'gcash', amount: 10000 }),
      row({ kind: 'give_back', cause: 'smaller_order', method: 'gcash', amount: 5000 }),
    ];
    expect(paidFromRows(rows)).toEqual({ paid: 25000, refunded: 0, returned: 0 });
  });

  it('keeps what was paid and shows the refund of a cancelled order beside it', () => {
    const rows = [
      row({ method: 'cash', amount: 20000 }),
      row({ kind: 'give_back', cause: 'cancelled', method: 'cash', amount: 20000 }),
    ];
    expect(paidFromRows(rows)).toEqual({ paid: 20000, refunded: 20000, returned: 0 });
  });

  it('keeps what was paid beside the money for items that came back (T230)', () => {
    const rows = [
      row({ method: 'gcash', amount: 50000 }),
      row({ kind: 'give_back', cause: 'returned', method: 'cash', amount: 15000 }),
    ];
    expect(paidFromRows(rows)).toEqual({ paid: 50000, refunded: 0, returned: 15000 });
    expect(soldFor({ total: 50000, returnedAmount: 15000 })).toBe(35000);
  });

  it('is zero without rows', () => {
    expect(paidFromRows([])).toEqual({ paid: 0, refunded: 0, returned: 0 });
  });
});

describe('how money goes back (T226)', () => {
  it('goes back the way it came, the last way first', () => {
    const rows = [
      row({ method: 'cash', amount: 20000 }),
      row({ method: 'gcash', amount: 10000, accountId: 'gcash-1' }),
    ];
    expect(giveBackParts(rows, 12000, cash)).toEqual([
      { method: 'gcash', amount: 10000, accountId: 'gcash-1' },
      { method: 'cash', amount: 2000, accountId: null },
    ]);
  });

  it('does not give back twice from the same place', () => {
    const rows = [
      row({ method: 'cash', amount: 20000 }),
      row({ method: 'gcash', amount: 10000, accountId: 'gcash-1' }),
      row({
        kind: 'give_back',
        cause: 'smaller_order',
        method: 'gcash',
        amount: 10000,
        accountId: 'gcash-1',
      }),
    ];
    expect(giveBackParts(rows, 20000, cash)).toEqual([
      { method: 'cash', amount: 20000, accountId: null },
    ]);
  });

  it('tells two accounts of the same kind apart', () => {
    const rows = [
      row({ method: 'bank', amount: 5000, accountId: 'bpi' }),
      row({ method: 'bank', amount: 7000, accountId: 'bdo' }),
    ];
    expect(giveBackParts(rows, 12000, cash)).toEqual([
      { method: 'bank', amount: 7000, accountId: 'bdo' },
      { method: 'bank', amount: 5000, accountId: 'bpi' },
    ]);
  });

  it('falls back to how the order was paid when the rows show less', () => {
    expect(giveBackParts([], 9000, { paymentMethod: 'gcash' })).toEqual([
      { method: 'gcash', amount: 9000, accountId: null },
    ]);
    expect(giveBackParts([row({ method: 'cash', amount: 4000 })], 9000, cash)).toEqual([
      { method: 'cash', amount: 9000, accountId: null },
    ]);
  });

  it('always adds up to the amount asked', () => {
    const rows = [
      row({ method: 'cash', amount: 12345 }),
      row({ method: 'maya', amount: 678, accountId: 'm' }),
      row({ kind: 'give_back', cause: 'smaller_order', method: 'cash', amount: 345 }),
    ];
    for (const amount of [1, 678, 679, 12678, 20000])
      expect(giveBackParts(rows, amount, cash).reduce((n, p) => n + p.amount, 0)).toBe(amount);
  });

  it('writes an account only for money sent', () => {
    expect(paymentAccount('gcash', 'a')).toBe('a');
    expect(paymentAccount('cash', 'a')).toBeNull();
    expect(paymentAccount('cod', 'a')).toBeNull();
  });
});
