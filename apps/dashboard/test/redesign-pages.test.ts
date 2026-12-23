import { describe, expect, it, vi } from 'vitest';
import { homeWords, settingsWords, type BoardOrder, type PaymentAccount } from '@smartapp/core';
import { helloLine } from '../src/features/home/home-hello';
import { oldLine } from '../src/features/home/needs-card';
import { nextUp } from '../src/app/orders/next-up';
import { CatalogSearchSchema } from '../src/features/catalog/tabs';
import { complete, wayLine } from '../src/features/settings/ways';

vi.mock('../src/app/env.js', () => ({ env: {} }));

const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();
const NOW = new Date(mnl('2026-12-23 11:30'));

function order(id: string, dueAt: string, patch: Partial<BoardOrder> = {}): BoardOrder {
  return {
    id,
    token: `t-${id}`,
    orderNo: 1,
    type: 'pickup',
    status: 'placed',
    paymentStatus: 'paid',
    paymentMethod: 'gcash',
    paidAmount: 10000,
    source: 'storefront',
    scheduledAt: null,
    placedAt: dueAt,
    customerName: 'Ana Cruz',
    customerAvatar: null,
    isFirstOrder: false,
    isMember: false,
    hasReward: false,
    itemsSummary: '1 × Burger',
    total: 10000,
    dueAt,
    startBy: dueAt,
    pickupCode: 'ABCD',
    seenAt: null,
    lines: [],
    moreLines: 0,
    note: null,
    ownerNote: null,
    deliveryArea: null,
    lastStepAt: dueAt,
    expiresAt: null,
    memberStamps: null,
    ...patch,
  };
}

describe('Home (T194)', () => {
  it('lists the next order due first and puts ones left from earlier days last', () => {
    const list = [
      order('late', mnl('2026-12-23 11:00')),
      order('old', mnl('2026-12-18 12:00')),
      order('soon', mnl('2026-12-23 11:45')),
    ];
    expect(nextUp(list, NOW).map((o) => o.id)).toEqual(['late', 'soon', 'old']);
  });

  it('says which days old orders are from and what they still owe', () => {
    const fri = order('a', mnl('2026-12-18 12:00'));
    const owed = order('b', mnl('2026-12-19 12:00'), {
      paymentStatus: 'unpaid',
      paymentMethod: 'cash',
      paidAmount: 0,
    });
    expect(oldLine([fri])).toBe('Fri 18 Dec · all paid');
    expect(oldLine([owed, fri])).toBe('Fri 18 Dec and Sat 19 Dec · ₱100 to collect');
    expect(oldLine([fri, owed, order('c', mnl('2026-12-20 12:00'))])).toContain('Since Fri 18 Dec');
  });

  it('greets with the date and time while the shop is open', () => {
    expect(helloLine(undefined, null, NOW)).toBe(homeWords.hello.now('Wed 23 Dec', '11:30 AM'));
  });
});

describe('Menu address (T194)', () => {
  it('keeps the category and the open item, and drops a bad value', () => {
    expect(CatalogSearchSchema.parse({ cat: 'sides', item: 'fries', filter: 'sold_out' })).toEqual({
      cat: 'sides',
      item: 'fries',
      filter: 'sold_out',
    });
    expect(CatalogSearchSchema.parse({ cat: '', item: 5, filter: 'gone' })).toEqual({});
  });
});

describe('Ways to pay (T194)', () => {
  const account = (patch: Partial<PaymentAccount>): PaymentAccount => ({
    id: 'pay-1',
    method: 'gcash',
    bank: null,
    accountName: 'Paolo R.',
    accountNumber: '0917 000 0001',
    qr: null,
    sample: false,
    ...patch,
  });

  it('says what is set now on one line', () => {
    expect(wayLine('gcash', [], null)).toBe(settingsWords.payments.help.gcash);
    expect(wayLine('gcash', [account({})], null)).toBe('Paolo R., 0917 000 0001');
    expect(wayLine('cod', [account({ method: 'cod' })], 500000)).toBe('Orders up to ₱5,000');
    expect(wayLine('cod', [account({ method: 'cod' })], null)).toBe(
      settingsWords.payments.help.cod,
    );
    expect(
      wayLine(
        'bank',
        [account({ method: 'bank', bank: 'bdo' }), account({ method: 'bank', bank: 'bpi' })],
        null,
      ),
    ).toBe('BDO and BPI');
  });

  it('keeps a way open while something is missing', () => {
    expect(complete(account({}))).toBe(true);
    expect(complete(account({ accountNumber: ' ' }))).toBe(false);
    expect(complete(account({ method: 'bank' }))).toBe(false);
    expect(complete(account({ method: 'qr_ph' }))).toBe(false);
    expect(complete(account({ method: 'cash', accountName: null, accountNumber: null }))).toBe(
      true,
    );
  });
});
