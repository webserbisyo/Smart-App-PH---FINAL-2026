import { describe, expect, it } from 'vitest';
import { commissionMonth } from '../src/rules/commission.js';
import { PLAN_CATALOG } from '../src/rules/platform.js';

const peso = (n: number) => n * 100;
const fee = PLAN_CATALOG.starter.priceMonthly;

describe('commission against the flat fee (T214)', () => {
  it('takes ₱18,000 of ₱60,000 a month at 30%', () => {
    const month = commissionMonth({ ordersPerDay: 10, averageOrder: peso(200), rate: 30, fee });
    expect(month.sales).toBe(peso(60_000));
    expect(month.commission).toBe(peso(18_000));
    expect(month.keep).toBe(peso(17_601));
    expect(month.oneInFivePays).toBe(true);
  });

  it('says so when commission costs less than the plan: ₱1,500 at 25% is ₱375', () => {
    const month = commissionMonth({ ordersPerDay: 1, averageOrder: peso(50), rate: 25, fee });
    expect(month.sales).toBe(peso(1_500));
    expect(month.commission).toBe(peso(375));
    expect(fee).toBe(peso(399));
    expect(month.keep).toBe(0);
    expect(month.oneInFivePays).toBe(false);
  });
});
