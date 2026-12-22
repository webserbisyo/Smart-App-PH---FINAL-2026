import { describe, expect, it } from 'vitest';
import {
  OWNER_MOVE_DAYS,
  ownerScheduleDays,
  pickupSlots,
  scheduleDays,
  SHOP_PACKS,
  type Storefront,
} from '../src/index.js';

// Manila time helper: "2026-10-26 12:00" → ISO UTC. 2026-10-26 is a Monday.
const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();
const noBookings = { slotCounts: {}, itemCounts: {} };

const kanto = SHOP_PACKS['kanto-smash'];
const lola = SHOP_PACKS['lola-remy'];
const cake = lola.catalog.items.find((i) => i.name === 'Chocolate Moist Cake');
const bread = lola.catalog.items.find((i) => i.name === 'Classic Pandesal');
const with_ = (sf: Storefront, patch: Partial<Storefront>): Storefront => ({ ...sf, ...patch });

describe('scheduleDays (decision T48)', () => {
  it('demo cakes need 2 days notice and allow 6 a day', () => {
    expect(cake?.noticeDays).toBe(2);
    expect(cake?.dailyLimit).toBe(6);
  });

  it('demo shops book a realistic number of days ahead (T83)', () => {
    expect(
      Object.fromEntries(
        Object.entries(SHOP_PACKS).map(([slug, p]) => [slug, p.storefront.daysAhead]),
      ),
    ).toMatchObject({
      'kanto-smash': 3,
      'kape-juan': 3,
      aqualinis: 2,
      'tala-apparel': 7,
      'lola-remy': 14,
    });
  });

  it('daysAhead 1 gives today and tomorrow', () => {
    const s = scheduleDays(
      with_(kanto.storefront, { daysAhead: 1 }),
      [],
      kanto.catalog.items,
      noBookings,
      mnl('2026-10-26 10:00'),
    );
    expect(s.days.map((d) => d.date)).toEqual(['2026-10-26', '2026-10-27']);
    expect(s.days[0]?.state).toBe('open');
    expect(s.noticeItem).toBeNull();
  });

  it('today after the last order time says no times left, not too soon (T128)', () => {
    // Saturday 11:56 PM: Kanto closes at midnight and needs 20 minutes, so no time is left today.
    const late = scheduleDays(
      kanto.storefront,
      [],
      kanto.catalog.items,
      noBookings,
      mnl('2026-11-28 23:56'),
    );
    expect(late.days[0]).toMatchObject({ date: '2026-11-28', state: 'no_times', slots: [] });
    expect(late.days[1]?.state).toBe('open');
    // An item's notice days still say too soon.
    if (!cake) throw new Error('Lola needs the cake');
    const notice = scheduleDays(
      lola.storefront,
      [{ itemId: cake.id, qty: 1 }],
      lola.catalog.items,
      noBookings,
      mnl('2026-10-27 10:00'),
    );
    expect(notice.days.slice(0, 2).map((d) => d.state)).toEqual(['too_soon', 'too_soon']);
  });

  it('matches pickupSlots for an open shop on 15-minute slots with no limits', () => {
    const now = mnl('2026-10-26 10:00');
    // pickupSlots covers today and tomorrow, so compare on a one-day-ahead shop.
    const sf = with_(kanto.storefront, { daysAhead: 1 });
    const s = scheduleDays(sf, [], kanto.catalog.items, noBookings, now);
    const slots = s.days.flatMap((d) => d.slots.map((x) => x.at));
    expect(slots).toEqual(pickupSlots(sf, now));
  });

  it('notice pushes the earliest day and names the item', () => {
    if (!cake) throw new Error('missing demo cake');
    const s = scheduleDays(
      lola.storefront,
      [{ itemId: cake.id, qty: 1 }],
      lola.catalog.items,
      noBookings,
      mnl('2026-10-26 10:00'),
    );
    expect(s.days[0]?.state).toBe('too_soon');
    expect(s.days[1]?.state).toBe('too_soon');
    expect(s.days[2]).toMatchObject({ date: '2026-10-28', state: 'open' });
    expect(s.noticeItem).toEqual({ name: 'Chocolate Moist Cake', noticeDays: 2 });
    expect(s.earliest && s.earliest >= mnl('2026-10-28 05:00')).toBe(true);
    // Lola Remy takes orders up to 14 days ahead (T83): today plus 14.
    expect(s.days).toHaveLength(15);
  });

  it('closures and closed weekdays are closed', () => {
    const sf = with_(lola.storefront, { closures: [{ date: '2026-10-27', reason: null }] });
    const s = scheduleDays(sf, [], lola.catalog.items, noBookings, mnl('2026-10-26 10:00'));
    expect(s.days.find((d) => d.date === '2026-10-27')?.state).toBe('closed');
  });

  it('a slot at its limit is full; a day with every slot full is full', () => {
    const now = mnl('2026-10-26 10:00');
    const slot = mnl('2026-10-27 06:00');
    const s = scheduleDays(
      lola.storefront,
      [],
      lola.catalog.items,
      { slotCounts: { [slot]: 4 }, itemCounts: {} },
      now,
    );
    const day = s.days.find((d) => d.date === '2026-10-27');
    expect(day?.slots.find((x) => x.at === slot)?.state).toBe('full');
    expect(day?.state).toBe('open');
  });

  it('each slot says how many orders it can still take (T85)', () => {
    const now = mnl('2026-10-26 10:00');
    const slot = mnl('2026-10-27 06:00');
    const sf = with_(lola.storefront, { ordersPerSlot: 3 });
    const s = scheduleDays(
      sf,
      [],
      lola.catalog.items,
      { slotCounts: { [slot]: 1 }, itemCounts: {} },
      now,
    );
    const day = s.days.find((d) => d.date === '2026-10-27');
    expect(day?.slots.find((x) => x.at === slot)?.left).toBe(2);
    const free = scheduleDays(
      with_(lola.storefront, { ordersPerSlot: null }),
      [],
      lola.catalog.items,
      noBookings,
      now,
    );
    expect(free.days.find((d) => d.date === '2026-10-27')?.slots[0]?.left ?? null).toBeNull();
  });

  it('daily limit counts the basket qty', () => {
    if (!cake) throw new Error('missing demo cake');
    const bookings = { slotCounts: {}, itemCounts: { '2026-10-31': { [cake.id]: 5 } } };
    const one = scheduleDays(
      lola.storefront,
      [{ itemId: cake.id, qty: 1 }],
      lola.catalog.items,
      bookings,
      mnl('2026-10-26 10:00'),
    );
    const two = scheduleDays(
      lola.storefront,
      [{ itemId: cake.id, qty: 2 }],
      lola.catalog.items,
      bookings,
      mnl('2026-10-26 10:00'),
    );
    expect(one.days.find((d) => d.date === '2026-10-31')?.state).toBe('open');
    expect(two.days.find((d) => d.date === '2026-10-31')?.state).toBe('full');
  });

  it('daily limit adds up two lines of the same item (T199)', () => {
    if (!cake) throw new Error('missing demo cake');
    const bookings = { slotCounts: {}, itemCounts: { '2026-10-31': { [cake.id]: 5 } } };
    const split = scheduleDays(
      lola.storefront,
      [
        { itemId: cake.id, qty: 1 },
        { itemId: cake.id, qty: 1 },
      ],
      lola.catalog.items,
      bookings,
      mnl('2026-10-26 10:00'),
    );
    expect(split.days.find((d) => d.date === '2026-10-31')?.state).toBe('full');
  });

  it('busy: no slot before the pause ends plus prep', () => {
    const sf = with_(kanto.storefront, {
      pause: { busyUntil: mnl('2026-10-26 12:00'), paused: false },
    });
    const s = scheduleDays(sf, [], kanto.catalog.items, noBookings, mnl('2026-10-26 11:00'));
    expect(s.earliest).toBe(mnl('2026-10-26 12:30'));
  });

  it('paused: nothing to book', () => {
    const sf = with_(kanto.storefront, { pause: { busyUntil: null, paused: true } });
    expect(
      scheduleDays(sf, [], kanto.catalog.items, noBookings, mnl('2026-10-26 11:00')).days,
    ).toEqual([]);
  });

  it('closed: bookable only while takeOrdersWhileClosed is on (N1)', () => {
    const night = mnl('2026-10-26 23:00');
    const on = scheduleDays(lola.storefront, [], lola.catalog.items, noBookings, night);
    const off = scheduleDays(
      with_(lola.storefront, { takeOrdersWhileClosed: false }),
      [],
      lola.catalog.items,
      noBookings,
      night,
    );
    expect(on.days.some((d) => d.state === 'open')).toBe(true);
    expect(off.days).toEqual([]);
    expect(pickupSlots(with_(lola.storefront, { takeOrdersWhileClosed: false }), night)).toEqual(
      [],
    );
  });

  it('items without notice keep ASAP-style earliest', () => {
    if (!bread) throw new Error('missing demo bread');
    const s = scheduleDays(
      lola.storefront,
      [{ itemId: bread.id, qty: 10 }],
      lola.catalog.items,
      noBookings,
      mnl('2026-10-26 10:00'),
    );
    expect(s.earliest).toBe(mnl('2026-10-26 11:00'));
  });
});

describe('ownerScheduleDays (decision T86)', () => {
  const now = mnl('2026-10-26 10:00');

  it('gives the owner 60 days whatever the customers can book', () => {
    const s = ownerScheduleDays(kanto.storefront, [], kanto.catalog.items, noBookings, now);
    expect(kanto.storefront.daysAhead).toBe(3);
    expect(s.days).toHaveLength(OWNER_MOVE_DAYS + 1);
    expect(s.days.at(-1)?.date).toBe('2026-12-25');
  });

  it('still keeps closed days closed', () => {
    const s = ownerScheduleDays(lola.storefront, [], lola.catalog.items, noBookings, now);
    const closed = s.days.filter((d) => d.state === 'closed');
    for (const d of closed) expect(d.slots).toEqual([]);
  });

  it('counts the orders already on each day and time', () => {
    const at = mnl('2026-10-28 11:00');
    const s = ownerScheduleDays(
      kanto.storefront,
      [],
      kanto.catalog.items,
      { slotCounts: { [at]: 2 }, itemCounts: {} },
      now,
    );
    const day = s.days.find((d) => d.date === '2026-10-28');
    expect(day?.booked).toBe(2);
    expect(day?.slots.find((x) => x.at === at)?.booked).toBe(2);
    expect(s.days.find((d) => d.date === '2026-10-29')?.booked).toBe(0);
  });

  it('lets the owner move orders while the shop is paused', () => {
    const paused = with_(kanto.storefront, { pause: { busyUntil: null, paused: true } });
    expect(scheduleDays(paused, [], kanto.catalog.items, noBookings, now).days).toEqual([]);
    expect(
      ownerScheduleDays(paused, [], kanto.catalog.items, noBookings, now).days.length,
    ).toBeGreaterThan(0);
  });
});
