import { describe, expect, it } from 'vitest';
import {
  AskInputSchema,
  CASH_BILLS,
  CASH_COINS,
  countTotal,
  CountDrawerInputSchema,
  DRAWER_MAX,
  drawerGap,
  DrawerMoveInputSchema,
  exactInARow,
  isSpent,
  leftOpen,
  mayLook,
  needsLook,
  OpenDrawerInputSchema,
  piecesOf,
  roleAllows,
  seesOpenDrawer,
  shouldBeInside,
} from '../src/index.js';

const counted = (counted: number | null, shouldBe = 100_000) => ({ counted, shouldBe });

describe('what should be inside a drawer (T232)', () => {
  it('a shift that goes past midnight was not forgotten; one from yesterday morning was', () => {
    const now = new Date('2026-12-30T00:30:00+08:00');
    expect(leftOpen('2026-12-29T17:00:00+08:00', now)).toBe(false);
    expect(leftOpen('2026-12-29T09:00:00+08:00', now)).toBe(true);
    expect(leftOpen('2026-12-30T00:05:00+08:00', new Date('2026-12-30T23:00:00+08:00'))).toBe(
      false,
    );
  });

  it('is the start, plus every cash in, minus every cash out', () => {
    expect(
      shouldBeInside({
        opening: 100_000,
        cashIn: 230_050,
        cashBack: 12_000,
        movedIn: 50_000,
        movedOut: 80_000,
      }),
    ).toBe(288_050);
  });

  it('can be below zero, and a gap says short or extra', () => {
    const none = { opening: 0, cashIn: 0, cashBack: 0, movedIn: 0 };
    expect(shouldBeInside({ ...none, movedOut: 500 })).toBe(-500);
    expect(drawerGap(counted(95_000))).toBe(-5_000);
    expect(drawerGap(counted(100_500))).toBe(500);
    expect(drawerGap(counted(null))).toBeNull();
    expect(drawerGap({ counted: 5, shouldBe: null })).toBeNull();
  });
});

describe('exact drawers in a row', () => {
  it('stops at the first one that was not, and skips one nobody counted', () => {
    const [ok, off, none] = [counted(100_000), counted(99_900), counted(null)];
    expect(exactInARow([ok, none, ok, off, ok])).toBe(2);
    expect(exactInARow([off, ok])).toBe(0);
    expect(exactInARow([none])).toBe(0);
    expect(exactInARow([])).toBe(0);
  });
});

describe('who looks at a drawer', () => {
  const closed = { closedAt: '2026-12-29T14:00:00.000Z', looked: null };
  it('is asked for short, extra and not counted, until somebody looked', () => {
    expect(needsLook({ ...counted(99_900), ...closed })).toBe(true);
    expect(needsLook({ ...counted(100_100), ...closed })).toBe(true);
    expect(needsLook({ ...counted(null), ...closed })).toBe(true);
    expect(needsLook({ ...counted(100_000), ...closed })).toBe(false);
    expect(needsLook({ ...counted(99_900), ...closed, looked: {} })).toBe(false);
    expect(needsLook({ ...counted(null), ...closed, closedAt: null })).toBe(false);
  });

  it('is never the person whose drawer it was, nor a manager who closed it', () => {
    expect(mayLook('owner', 'owner', { by: 'jen', closedBy: 'owner' })).toBe(true);
    expect(mayLook('owner', 'owner', { by: 'owner', closedBy: 'owner' })).toBe(false);
    expect(mayLook('manager', 'mark', { by: 'jen', closedBy: 'jen' })).toBe(true);
    expect(mayLook('manager', 'mark', { by: 'jen', closedBy: 'mark' })).toBe(false);
    expect(mayLook('manager', 'mark', { by: 'mark', closedBy: 'mark' })).toBe(false);
    expect(mayLook('cashier', 'jen', { by: 'rey', closedBy: 'rey' })).toBe(false);
  });

  it('only the owner sees what should be inside while it is open', () => {
    expect((['owner', 'manager', 'cashier'] as const).filter(seesOpenDrawer)).toEqual(['owner']);
    expect(
      (['owner', 'manager', 'cashier', 'kitchen'] as const).map((r) =>
        roleAllows(r, 'drawer:work'),
      ),
    ).toEqual([true, true, true, false]);
  });
});

describe('bills and coins', () => {
  it('add up to the amount they were made from', () => {
    for (const amount of [0, 25, 275, 99_975, 123_456_00, 288_050])
      expect(countTotal(piecesOf(amount))).toBe(amount);
    expect(countTotal(piecesOf(-5))).toBe(0);
    // Nothing smaller than 25 centavos can be counted.
    expect(countTotal(piecesOf(110))).toBe(100);
  });
  it('go from big to small', () => {
    const all = [...CASH_BILLS, ...CASH_COINS];
    expect(all).toEqual([...all].sort((a, b) => b - a));
  });
});

describe('what may be sent', () => {
  it('a count is whole centavos, zero or more, up to a million pesos', () => {
    const ok = (opening: unknown) => OpenDrawerInputSchema.safeParse({ opening }).success;
    expect([ok(0), ok(DRAWER_MAX), ok(-1), ok(1.5), ok(DRAWER_MAX + 1), ok('5')]).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(
      CountDrawerInputSchema.safeParse({ counted: 5, takeOver: false, shouldBe: 5 }).success,
    ).toBe(false);
  });

  it('cash out needs a reason, and words only when the reason is another one', () => {
    const out = { kind: 'out', amount: 15_000, why: 'supplies', note: null, askId: null };
    const ok = (patch: object) => DrawerMoveInputSchema.safeParse({ ...out, ...patch }).success;
    expect(ok({})).toBe(true);
    expect(ok({ amount: 0 })).toBe(false);
    expect(ok({ why: 'other' })).toBe(false);
    expect(ok({ why: 'other', note: 'Barangay permit' })).toBe(true);
    expect(ok({ why: 'float' })).toBe(false);
    expect(ok({ kind: 'in' })).toBe(false);
    expect(
      AskInputSchema.safeParse({ cause: 'cash_out', amount: 60_000, why: 'rider', note: null })
        .success,
    ).toBe(true);
  });

  it('the safe and change are still the shop’s money; the rest is spent', () => {
    expect((['supplies', 'rider', 'staff', 'other'] as const).every(isSpent)).toBe(true);
    expect((['safe', 'change'] as const).some(isSpent)).toBe(false);
  });
});
