import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyDrawer } from '@smartapp/core';
import { asksFirstCount } from '../src/app/drawers/first-count.js';
import {
  dayInText,
  dayText,
  gapText,
  whoseDrawer,
  whoseInLine,
} from '../src/app/drawers/drawer-text.js';

const mine = (patch: Partial<MyDrawer>): MyDrawer => ({
  open: null,
  counts: false,
  streak: 0,
  today: { orders: 0, stamps: 0, members: 0 },
  lines: [],
  ...patch,
});
const at = (day: string) => new Date(`${day}T09:00:00+08:00`);

describe('where a cashier starts (T232)', () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => saved.get(k) ?? null,
        setItem: (k: string, v: string) => void saved.set(k, v),
      },
    });
  });

  it('always at the count in a shop that counts its cash, and never while a drawer is open', () => {
    expect(asksFirstCount(mine({ counts: true }), at('2026-12-30'))).toBe(true);
    expect(asksFirstCount(mine({ counts: true }), at('2026-12-30'))).toBe(true);
    const open = {
      id: 'd1',
      by: { kind: 'owner' as const },
      mine: false,
      openedAt: '2026-12-30T00:00:00.000Z',
      again: false,
    };
    expect(asksFirstCount(mine({ counts: true, open }), at('2026-12-30'))).toBe(false);
  });

  it('once at a drawer that somebody forgot to close yesterday', () => {
    const open = {
      id: 'd1',
      by: { kind: 'owner' as const },
      mine: false,
      openedAt: '2026-12-29T09:00:00.000Z',
      again: false,
    };
    expect(asksFirstCount(mine({ counts: true, open }), at('2026-12-30'))).toBe(true);
    expect(asksFirstCount(mine({ counts: true, open }), at('2026-12-30'))).toBe(false);
  });

  it('once a day in a shop that never counted', () => {
    expect(asksFirstCount(mine({}), at('2026-12-28'))).toBe(true);
    expect(asksFirstCount(mine({}), at('2026-12-28'))).toBe(false);
    expect(asksFirstCount(mine({}), at('2026-12-29'))).toBe(true);
  });
});

describe('how a drawer is named (T232)', () => {
  const now = new Date('2026-12-30T01:00:00.000Z');

  it('whose it is, at the start of a line and inside one', () => {
    expect(whoseDrawer('Jen')).toBe('Jen’s drawer');
    expect(whoseDrawer('You')).toBe('Your drawer');
    expect(whoseInLine('You')).toBe('your drawer');
    expect(whoseInLine('The owner')).toBe('the owner’s drawer');
    expect(whoseInLine('Jen')).toBe('Jen’s drawer');
  });

  it('what the count said', () => {
    expect([gapText(0), gapText(-5000), gapText(500), gapText(null)]).toEqual([
      'Exact',
      '₱50 short',
      '₱5 extra',
      'Not counted',
    ]);
  });

  it('the Manila day, also just after midnight', () => {
    expect(dayText('2026-12-29T17:00:00.000Z', now)).toBe('Today');
    expect(dayInText('2026-12-29T15:00:00.000Z', now)).toBe('yesterday');
    expect(dayText('2026-12-27T15:00:00.000Z', now)).toContain('27 Dec');
  });
});
