import { describe, expect, it } from 'vitest';
import { SHOP_PACKS } from '@smartapp/core';
import { oneTapType } from './one-tap';

const kanto = SHOP_PACKS['kanto-smash'].storefront;
// Sun 25 Oct 2026, noon Manila: Kanto is open.
const OPEN_NOW = '2026-10-25T04:00:00.000Z';

describe('One tap on an order type at checkout (T220)', () => {
  const cake = { name: 'Ube Macapuno Cake', noticeDays: 2 };
  const NIGHT = '2026-10-24T18:00:00.000Z'; // 2 AM Manila: closed.
  it('is enough for walk-in and pickup while the shop can make it now', () => {
    expect(oneTapType(kanto, 'walk_in', null, OPEN_NOW)).toBe(true);
    expect(oneTapType(kanto, 'pickup', null, OPEN_NOW)).toBe(true);
  });
  it('asks for the address, and for a time when the order cannot be made now', () => {
    expect(oneTapType(kanto, 'delivery', null, OPEN_NOW)).toBe(false);
    expect(oneTapType(kanto, 'pickup', cake, OPEN_NOW)).toBe(false);
    expect(oneTapType(kanto, 'pickup', null, NIGHT)).toBe(false);
    expect(oneTapType(kanto, 'walk_in', null, NIGHT)).toBe(false);
    const busy = { ...kanto, pause: { busyUntil: '2026-10-25T05:00:00.000Z', paused: false } };
    expect(oneTapType(busy, 'pickup', null, OPEN_NOW)).toBe(false);
  });
});
