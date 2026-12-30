import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAFF_ROLES, type StaffRole } from '@smartapp/core';
import type { StaffHere } from '../src/app/me.js';

vi.mock('../src/app/env.js', () => ({
  env: {
    VITE_API_URL: 'http://localhost:4000',
    VITE_STOREFRONT_URL: 'http://localhost:3000',
    VITE_SHOW_KIT: 'false',
  },
}));

const { router } = await import('../src/app/router.js');
const { JOB_HOME, mayOpen } = await import('../src/app/job-pages.js');
const { leftWork, lockWanted, pageAfterLock, rememberPage, setLockWanted } =
  await import('../src/app/lock.js');

const here = (role: StaffRole, id = role): StaffHere => ({
  person: { id, name: 'Jen Flores', role, avatar: null },
  device: { kind: 'shared', name: 'Counter' },
  limit: role === 'cashier' ? 'small' : null,
});

// Every page inside the dashboard's shell, with its variables filled in.
const PAGES = Object.keys(router.routesByPath)
  .map((path) => path.replace(/\/$/, '').replace(/\$\w+/g, 'x') || '/')
  .filter(
    (path) => !/^\/(admin|login|signup|forgot|second-step|lock|join|editor|kit(\/|$))/.test(path),
  );

describe('pages a job may open (T227)', () => {
  it('a cashier: New order, Orders, Messages, Members, My drawer and nothing else', () => {
    expect(PAGES.filter((path) => mayOpen('cashier', path)).sort()).toEqual([
      '/drawer',
      '/m/x',
      '/members',
      '/members/claims',
      '/messages',
      '/messages/x',
      '/orders',
      '/orders/new',
      '/orders/x',
      '/orders/x/edit',
    ]);
  });

  it('a manager: also Home, Sales, Activity, the closed drawers and the kitchen screen', () => {
    expect(
      PAGES.filter((path) => mayOpen('manager', path) && !mayOpen('cashier', path)).sort(),
    ).toEqual([
      '/',
      // Counting the shelf, the only Menu page they have (T235).
      '/catalog/stock',
      '/kitchen',
      '/sales',
      '/sales/items',
      '/sales/money',
      '/sales/team',
      '/team/activity',
      '/team/drawers',
    ]);
  });

  it('the kitchen: its own screen and nothing else (T228)', () => {
    expect(PAGES.filter((path) => mayOpen('kitchen', path))).toEqual(['/kitchen']);
  });

  it('typing the address of an owner’s page never opens it, however it is written', () => {
    for (const path of ['/settings', '/settings/plan', '/team', '/team/', '/catalog', '/more'])
      for (const job of ['cashier', 'manager', 'kitchen'] as const)
        expect(mayOpen(job, path)).toBe(false);
    expect(mayOpen('cashier', '//')).toBe(false);
    expect(mayOpen('cashier', '/members/news')).toBe(false);
    expect(mayOpen('manager', '/members/stamp-card')).toBe(false);
  });

  it('every job’s first page is one it may open', () => {
    for (const job of STAFF_ROLES) expect(mayOpen(job, JOB_HOME[job])).toBe(true);
  });
});

describe('after the lock (T227)', () => {
  const T0 = Date.parse('2026-12-29T04:00:00Z');
  const minutes = (n: number) => T0 + n * 60_000;
  const saved = new Map<string, string>();
  const storage = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  };
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('window', { localStorage: storage, sessionStorage: storage });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the same person goes back to their page for half an hour', () => {
    const jen = here('cashier', 'jen');
    rememberPage(jen.person, '/orders/new', T0);
    expect(leftWork('jen', minutes(29))).toBe(true);
    expect(pageAfterLock(jen, minutes(29))).toBe('/orders/new');
    rememberPage(jen.person, '/members?member=m1', T0);
    expect(pageAfterLock(jen, minutes(29))).toBe('/members?member=m1');
    expect(pageAfterLock(jen, minutes(31))).toBe('/orders/new');
  });

  it('someone else starts on their own first page, not on what was open', () => {
    rememberPage(here('cashier', 'jen').person, '/members?member=m1', T0);
    expect(pageAfterLock(here('cashier', 'bo'), minutes(1))).toBe('/orders/new');
    expect(pageAfterLock(here('manager', 'mika'), minutes(1))).toBe('/');
  });

  it('a manager called over finds the order open, only for a few minutes', () => {
    rememberPage(here('cashier', 'jen').person, '/orders?order=o1&view=list', T0);
    expect(pageAfterLock(here('manager', 'mika'), minutes(1))).toBe('/orders?order=o1');
    expect(pageAfterLock(here('manager', 'mika'), minutes(6))).toBe('/');
  });

  it('a page this job may not open is never the way back in', () => {
    rememberPage(here('manager', 'mika').person, '/team/activity', T0);
    expect(pageAfterLock(here('cashier', 'mika'), minutes(1))).toBe('/orders/new');
  });

  it('a lock that was asked for survives a reload', () => {
    setLockWanted(true);
    expect(lockWanted()).toBe(true);
    setLockWanted(false);
    expect(lockWanted()).toBe(false);
  });
});
