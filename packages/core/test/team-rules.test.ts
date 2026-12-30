import { describe, expect, it } from 'vitest';
import {
  callName,
  GIVE_BACK_LIMITS,
  mayGiveBack,
  pauseLog,
  PERMISSIONS,
  pinRole,
  roleAllows,
  STAFF_ROLES,
  type Permission,
  type StaffRole,
} from '../src/index.js';

const allowed = (role: StaffRole) => PERMISSIONS.filter((p) => roleAllows(role, p));

describe('what each job may do (T227)', () => {
  it('a cashier sells and serves, and nothing that is about the shop itself', () => {
    expect(allowed('cashier')).toEqual([
      'menu:view',
      'orders:view',
      'orders:sell',
      'menu:sold_out',
      // The cash drawer they count themselves (T232).
      'drawer:work',
      'members:serve',
    ] satisfies Permission[]);
  });

  it('a kitchen login has the board and nothing else: no prices, no numbers, no members', () => {
    expect(allowed('kitchen')).toEqual(['board:work', 'menu:sold_out'] satisfies Permission[]);
  });

  it('a manager adds the day: the board, Busy, payment photos and the numbers', () => {
    expect(allowed('manager').filter((p) => !roleAllows('cashier', p))).toEqual([
      'board:work',
      'orders:pause',
      'payments:check',
      'asks:answer',
      // Count the shelf and add what came (T235).
      'stock:manage',
      'sales:view',
    ] satisfies Permission[]);
  });

  it('settings, prices, the plan and the team need the owner’s email login, never a PIN', () => {
    expect(pinRole('owner')).toBe('manager');
    for (const p of ['settings:manage', 'menu:manage', 'editor:manage', 'team:manage'] as const) {
      expect(roleAllows('owner', p)).toBe(true);
      expect(roleAllows(pinRole('owner'), p)).toBe(false);
    }
  });

  it('no job is ever Super Admin', () => {
    for (const role of STAFF_ROLES) expect(roleAllows(role, 'platform:admin')).toBe(false);
  });
});

describe('money a cashier gives back alone (T227)', () => {
  it('up to the amount each time, the exact amount included', () => {
    expect(mayGiveBack('cashier', 'small', 20_000, 0)).toBe(true);
    expect(mayGiveBack('cashier', 'small', 20_001, 0)).toBe(false);
  });

  it('many small ones stop at the day’s amount', () => {
    expect(mayGiveBack('cashier', 'small', 15_000, 35_000)).toBe(true);
    expect(mayGiveBack('cashier', 'small', 15_000, 35_001)).toBe(false);
  });

  it('"Always ask" is never alone, "No limit" always is, and unpaid orders move no money', () => {
    expect(mayGiveBack('cashier', 'ask', 1, 0)).toBe(false);
    expect(mayGiveBack('cashier', 'ask', 0, 0)).toBe(true);
    expect(mayGiveBack('cashier', 'open', 9_999_999, 9_999_999)).toBe(true);
    expect(mayGiveBack('manager', 'ask', 9_999_999, 0)).toBe(true);
    // A kitchen login never gets this far; if it ever did, it is not a yes.
    expect(mayGiveBack('kitchen', 'open', 100, 0)).toBe(false);
  });

  it('a day is never smaller than one time', () => {
    for (const { each, day } of Object.values(GIVE_BACK_LIMITS))
      expect(day === null || (each !== null && day >= each)).toBe(true);
  });
});

describe('names on the faces', () => {
  it('uses the first name, and a letter more when two people share it', () => {
    const everyone = ['Jen Flores', 'Mika Ramos', 'jen Cruz', 'Bo'];
    expect(callName('Mika Ramos', everyone)).toBe('Mika');
    expect(callName('Jen Flores', everyone)).toBe('Jen F.');
    expect(callName('Bo', everyone)).toBe('Bo');
  });
});

describe('Busy and Pause in Activity (T227)', () => {
  const now = new Date('2026-12-29T04:00:00Z');
  const open = { paused: false, busyUntil: null };
  const busy = { paused: false, busyUntil: '2026-12-29T04:10:00Z' };
  const wasBusy = { paused: false, busyUntil: '2026-12-29T03:50:00Z' };
  const paused = { paused: true, busyUntil: null };

  it('writes each tap that changed something', () => {
    expect(pauseLog('busy_15', open, now)).toBe('shop_busy');
    expect(pauseLog('busy_30', busy, now)).toBe('shop_busy');
    expect(pauseLog('pause', busy, now)).toBe('shop_paused');
    expect(pauseLog('resume', paused, now)).toBe('shop_opened');
    expect(pauseLog('resume', busy, now)).toBe('shop_opened');
  });

  it('writes nothing when the tap changed nothing', () => {
    expect(pauseLog('pause', paused, now)).toBeNull();
    expect(pauseLog('resume', open, now)).toBeNull();
    // Busy that is over by itself: nobody opened the shop again.
    expect(pauseLog('resume', wasBusy, now)).toBeNull();
  });
});
