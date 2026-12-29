import { describe, expect, it } from 'vitest';
import { SHOP_PACKS } from '../src/demo/packs/index.js';
import type { Storefront } from '../src/schemas/storefront.js';
import { formatPeso, optionPriceLabel, parsePeso, pesoAmountText } from '../src/rules/money.js';
import {
  formatClock,
  formatWallClock,
  formatManila,
  manilaDate,
  minutesUntil,
  receiptDate,
} from '../src/rules/time.js';
import {
  isSoldOutToday,
  nextOpening,
  openState,
  openStateText,
  pickupSlots,
  soldOutTodayUntil,
  variantAvailability,
} from '../src/rules/hours.js';
import {
  canQuickAdd,
  defaultPicks,
  findVariant,
  lineIdentity,
  linePrice,
  possibleValues,
  unitPrice,
  validateLinePicks,
} from '../src/rules/options.js';
import { deliveryFee, distanceM, parseMapsLink, roundKm } from '../src/rules/delivery.js';
import { defaultMemberPicture, letterTheme } from '../src/rules/avatar.js';
import { weekHours } from '../src/rules/shop-info.js';
import {
  boardColumn,
  canAdvance,
  canCancel,
  canRecall,
  canReschedule,
  isStillOpenPast,
  nextActions,
  payCountdown,
  statusTone,
  timelineSteps,
} from '../src/rules/order-rules.js';
import { pickupCode } from '../src/rules/pickup-code.js';
import {
  earnsStamp,
  periodEnd,
  periodStart,
  quantityLabel,
  rewardState,
  stampProgress,
  welcomeStampOffered,
} from '../src/rules/stamps.js';
import { formatPhPhone, normalisePhPhone } from '../src/rules/phone.js';

// Manila time helper: "2026-10-26 12:00" → ISO UTC.
const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();

const kanto = SHOP_PACKS['kanto-smash'];
const kape = SHOP_PACKS['kape-juan'];
const lola = SHOP_PACKS['lola-remy'];
const tala = SHOP_PACKS['tala-apparel'];
const with_ = (sf: Storefront, patch: Partial<Storefront>): Storefront => ({ ...sf, ...patch });

describe('money', () => {
  it.each([
    [1234550, '₱12,345.50'],
    [123400, '₱1,234'],
    [14900, '₱149'],
    [0, '₱0'],
    [5, '₱0.05'],
    [-10000, '−₱100'],
  ])('formatPeso(%i) = %s', (centavos, text) => expect(formatPeso(centavos)).toBe(text));

  it('shows ₱0 as "Free" in option labels', () => {
    expect(optionPriceLabel(0, 'Free')).toBe('Free');
    expect(optionPriceLabel(2500, 'Free')).toBe('+₱25');
  });

  it.each([
    ['₱120', 12000],
    ['120.50', 12050],
    ['1,234', 123400],
    [' ₱ 1,234.5 ', 123450],
    ['abc', null],
    ['12.345', null],
  ])('parsePeso(%s) = %s', (text, centavos) => expect(parsePeso(text)).toBe(centavos));

  it('copies the exact amount for payment apps, centavos kept', () => {
    expect(pesoAmountText(34500)).toBe('345');
    expect(pesoAmountText(34550)).toBe('345.50');
    expect(pesoAmountText(123405)).toBe('1234.05');
  });
});

describe('time', () => {
  it('formats Manila times', () => {
    expect(formatClock(mnl('2026-10-26 21:00'))).toBe('9 PM');
    expect(formatClock(mnl('2026-10-26 15:40'))).toBe('3:40 PM');
    expect(formatClock(mnl('2026-10-27 00:00'))).toBe('12 MN');
    expect(formatClock(mnl('2026-10-26 12:00'))).toBe('12 NN');
    // On a wall the minutes always show (T228).
    expect(formatWallClock(mnl('2026-10-26 13:00'))).toBe('1:00 PM');
    expect(formatWallClock(mnl('2026-10-26 12:00'))).toBe('12:00 PM');
    expect(formatWallClock(mnl('2026-10-27 00:05'))).toBe('12:05 AM');
    expect(formatManila(mnl('2026-10-25 15:40'), 'datetime')).toBe('Sun 25 Oct, 3:40 PM');
    expect(manilaDate('2026-10-25T17:00:00Z')).toBe('2026-10-26');
    expect(minutesUntil(mnl('2026-10-26 12:30'), mnl('2026-10-26 12:00'))).toBe(30);
  });

  it('words an order time the receipt way (Q10)', () => {
    const now = mnl('2026-11-28 23:50');
    expect(receiptDate(mnl('2026-11-28 23:55'), now)).toBe('Today, 11:55 PM');
    expect(receiptDate(mnl('2026-11-29 15:30'), now)).toBe('Tomorrow, 3:30 PM');
    expect(receiptDate(mnl('2026-11-30 15:30'), now)).toBe('Mon, Nov 30, 3:30 PM');
    // A saved line always writes the date.
    expect(receiptDate(mnl('2026-11-29 15:30'))).toBe('Sun, Nov 29, 3:30 PM');
  });
});

describe('openState', () => {
  it.each([
    ['open', kanto.storefront, '2026-10-26 12:00', 'open', 'Open until 10 PM'],
    [
      'closed tonight',
      kanto.storefront,
      '2026-10-26 23:00',
      'closed',
      'Closed · Opens tomorrow 9 AM',
    ],
    ['open past midnight close', kanto.storefront, '2026-10-30 23:30', 'open', 'Open until 12 MN'],
    ['Lola Remy 4:30 AM', lola.storefront, '2026-10-26 04:30', 'closed', 'Closed · Opens 5 AM'],
    [
      'a closed day',
      with_(tala.storefront, { hours: tala.storefront.hours.filter((h) => h.day !== 1) }),
      '2026-10-26 12:00',
      'closed',
      'Closed · Opens tomorrow 9 AM',
    ],
    ['closure skipped', kape.storefront, '2026-10-31 23:00', 'closed', 'Closed · Opens Mon 7 AM'],
  ])('%s', (_label, sf, now, state, text) => {
    const result = openState(sf, mnl(now));
    expect(result.state).toBe(state);
    expect(openStateText(result, mnl(now))).toBe(text);
  });

  it('busy while paused for a time', () => {
    const sf = with_(kanto.storefront, {
      pause: { busyUntil: mnl('2026-10-26 15:40'), paused: false },
    });
    const result = openState(sf, mnl('2026-10-26 15:00'));
    expect(result.state).toBe('busy');
    expect(openStateText(result, mnl('2026-10-26 15:00'))).toBe('Busy · back 3:40 PM');
  });

  it('paused until the owner resumes', () => {
    const sf = with_(kanto.storefront, { pause: { busyUntil: null, paused: true } });
    const result = openState(sf, mnl('2026-10-26 12:00'));
    expect(result).toMatchObject({ state: 'closed', paused: true });
    expect(openStateText(result, mnl('2026-10-26 12:00'))).toBe('Not taking orders right now');
  });

  it('nextOpening skips the closure', () => {
    expect(nextOpening(kape.storefront, mnl('2026-10-31 23:00'))).toBe(mnl('2026-11-02 07:00'));
  });

  it('soldOutTodayUntil waits for the first opening after today, not a second opening today', () => {
    const split = {
      hours: [0, 1, 2, 3, 4, 5, 6].flatMap((day) => [
        { day, open: '10:00', close: '14:00' },
        { day, open: '17:00', close: '22:00' },
      ]),
      closures: [],
    };
    expect(soldOutTodayUntil(split, mnl('2026-10-26 12:00'))).toBe(mnl('2026-10-27 10:00'));
    expect(soldOutTodayUntil(split, mnl('2026-10-26 23:30'))).toBe(mnl('2026-10-27 10:00'));
    expect(soldOutTodayUntil(kape.storefront, mnl('2026-10-31 12:00'))).toBe(
      mnl('2026-11-02 07:00'),
    );
    expect(soldOutTodayUntil({ hours: [], closures: [] }, mnl('2026-10-26 12:00'))).toBe(
      mnl('2026-10-27 00:00'),
    );
  });
});

describe('pickupSlots', () => {
  it('open shop: from the prep time out, 15-minute steps, today and tomorrow inside hours', () => {
    const slots = pickupSlots(kanto.storefront, mnl('2026-10-26 12:00'));
    expect(slots[0]).toBe(mnl('2026-10-26 12:30'));
    expect(slots).toContain(mnl('2026-10-26 21:45'));
    expect(slots).not.toContain(mnl('2026-10-26 22:00'));
    expect(slots).toContain(mnl('2026-10-27 09:30'));
    expect(slots).not.toContain(mnl('2026-10-27 09:15'));
    expect(slots.every((s) => manilaDate(s) <= '2026-10-27')).toBe(true);
  });

  it('closed shop that takes orders: next opening slots only', () => {
    const slots = pickupSlots(lola.storefront, mnl('2026-10-26 04:30'));
    expect(slots[0]).toBe(mnl('2026-10-26 05:30'));
    expect(slots.every((s) => manilaDate(s) === '2026-10-26')).toBe(true);
  });

  it('closed shop without "Take orders while closed": no slots', () => {
    const sf = with_(lola.storefront, { takeOrdersWhileClosed: false });
    expect(pickupSlots(sf, mnl('2026-10-26 04:30'))).toEqual([]);
  });

  it('skips a closure day', () => {
    const slots = pickupSlots(kape.storefront, mnl('2026-10-31 20:00'));
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.some((s) => manilaDate(s) === '2026-11-01')).toBe(false);
    // Closed tonight and the next opening is 2 days away: no slots.
    expect(pickupSlots(kape.storefront, mnl('2026-10-31 23:00'))).toEqual([]);
  });

  it('busy: only after the pause; paused: none', () => {
    const busy = with_(kanto.storefront, {
      pause: { busyUntil: mnl('2026-10-26 13:00'), paused: false },
    });
    expect(pickupSlots(busy, mnl('2026-10-26 12:00'))[0]).toBe(mnl('2026-10-26 13:30'));
    const paused = with_(kanto.storefront, { pause: { busyUntil: null, paused: true } });
    expect(pickupSlots(paused, mnl('2026-10-26 12:00'))).toEqual([]);
  });

  it('sold out today comes back at soldOutUntil', () => {
    const v = { availability: 'sold_out_today' as const, soldOutUntil: mnl('2026-10-27 11:00') };
    expect(isSoldOutToday(v, mnl('2026-10-26 20:00'))).toBe(true);
    expect(isSoldOutToday(v, mnl('2026-10-27 11:00'))).toBe(false);
    expect(variantAvailability(v, mnl('2026-10-27 12:00'))).toBe('available');
  });
});

describe('options', () => {
  const now = mnl('2026-10-26 12:00');
  const groups = kanto.catalog.optionGroups;
  const item = (name: string) => {
    const found = [...kanto.catalog.items, ...tala.catalog.items, ...kape.catalog.items].find(
      (i) => i.name === name,
    );
    if (!found) throw new Error(name);
    return found;
  };
  const nuggets = item('Chicken Nuggets');
  const classic = item('Classic Smash');

  it('missing required group names the group', () => {
    const problems = validateLinePicks(
      nuggets,
      groups,
      { variantId: nuggets.variants[0]?.id ?? '', optionIds: [] },
      now,
    );
    expect(problems).toEqual([
      { code: 'required_missing', groupId: 'ks-g-dip', groupName: 'Choose a dip' },
    ]);
  });

  it('over max', () => {
    const sauce = groups.find((g) => g.name === 'Sauce');
    const ids = sauce?.options.slice(0, 3).map((o) => o.id) ?? [];
    const problems = validateLinePicks(
      classic,
      groups,
      { variantId: classic.variants[0]?.id ?? '', optionIds: ids },
      now,
    );
    expect(problems.map((p) => p.code)).toEqual(['too_many']);
  });

  it('an add-on repeated in a request counts once', () => {
    const sauce = groups.find((g) => g.name === 'Sauce');
    const paid = sauce?.options.find((o) => o.priceDelta > 0);
    if (!paid) throw new Error('Kanto Sauce needs a paid option');
    const variantId = classic.variants[0]?.id ?? '';
    const once = unitPrice(classic, groups, { variantId, optionIds: [paid.id] });
    expect(unitPrice(classic, groups, { variantId, optionIds: [paid.id, paid.id] })).toBe(once);
  });

  it('sold-out option', () => {
    const jalapenos = groups.flatMap((g) => g.options).find((o) => o.name === 'Jalapeños');
    const problems = validateLinePicks(
      classic,
      groups,
      { variantId: classic.variants[0]?.id ?? '', optionIds: [jalapenos?.id ?? ''] },
      now,
    );
    expect(problems.map((p) => p.code)).toEqual(['option_sold_out']);
  });

  it('impossible or sold-out combination', () => {
    const tee = item('Tala Basic Tee');
    expect(findVariant(tee, ['XXL', 'Black'])).toBeNull();
    const mSand = findVariant(tee, ['M', 'Sand']);
    expect(
      validateLinePicks(
        tee,
        tala.catalog.optionGroups,
        { variantId: mSand?.id ?? '', optionIds: [] },
        now,
      ),
    ).toEqual([{ code: 'sold_out', groupId: null, groupName: null }]);
    expect(
      validateLinePicks(
        tee,
        tala.catalog.optionGroups,
        { variantId: 'nope', optionIds: [] },
        now,
      )[0]?.code,
    ).toBe('variant_missing');
    expect(possibleValues(tee, 1, ['M', null])).toEqual(['Black', 'White', 'Sand']);
  });

  it('sold out today item', () => {
    const rings = item('Onion Rings');
    expect(
      validateLinePicks(
        rings,
        groups,
        { variantId: rings.variants[0]?.id ?? '', optionIds: [] },
        now,
      )[0]?.code,
    ).toBe('sold_out_today');
  });

  it('price, identity and defaults', () => {
    const double = classic.variants.find((v) => v.values[0] === 'Double');
    const bacon = groups.flatMap((g) => g.options).find((o) => o.name === 'Bacon');
    expect(
      linePrice(classic, groups, {
        variantId: double?.id ?? '',
        optionIds: [bacon?.id ?? ''],
        qty: 2,
      }),
    ).toBe((20900 + 4000) * 2);
    const a = lineIdentity({
      itemId: 'x',
      variantId: 'v',
      optionIds: ['b', 'a'],
      note: ' extra hot ',
    });
    const b = lineIdentity({
      itemId: 'x',
      variantId: 'v',
      optionIds: ['a', 'b'],
      note: 'extra hot',
    });
    expect(a).toBe(b);
    const latte = item('Spanish Latte');
    const picks = defaultPicks(latte, kape.catalog.optionGroups, now);
    const names = kape.catalog.optionGroups
      .flatMap((g) => g.options)
      .filter((o) => picks.optionIds.includes(o.id))
      .map((o) => o.name);
    expect(names.sort()).toEqual(['100%', 'Regular ice']);
    expect(canQuickAdd(item('Loaded Bacon Fries'), groups)).toBe(true);
    expect(canQuickAdd(item('Cheese Fries'), groups)).toBe(false);
    expect(canQuickAdd(nuggets, groups)).toBe(false);
  });
});

describe('delivery', () => {
  const pin = kanto.storefront.info.contact.pin ?? { lat: 0, lng: 0 };
  const north = (km: number) => ({ lat: pin.lat + km / 111.195, lng: pin.lng });

  it('distance rows, then zone, then out of range', () => {
    expect(roundKm(distanceM(pin, north(1)))).toBe(1);
    expect(deliveryFee(kanto.storefront, { spot: north(1), zoneId: null }, 50000)).toMatchObject({
      ok: true,
      fee: 4900,
      via: 'distance',
    });
    expect(deliveryFee(kanto.storefront, { spot: north(4), zoneId: null }, 50000)).toMatchObject({
      ok: true,
      fee: 7900,
    });
    expect(deliveryFee(kanto.storefront, { spot: north(8), zoneId: null }, 50000)).toEqual({
      ok: false,
      code: 'zone_required',
    });
    expect(
      deliveryFee(kanto.storefront, { spot: north(8), zoneId: 'ks-z-marikina' }, 50000),
    ).toMatchObject({
      ok: true,
      fee: 8000,
      via: 'zone',
    });
    const kapePin = kape.storefront.info.contact.pin ?? { lat: 0, lng: 0 };
    const far = { lat: kapePin.lat + 8.2 / 111.195, lng: kapePin.lng };
    expect(deliveryFee(kape.storefront, { spot: far, zoneId: null }, 50000)).toEqual({
      ok: false,
      code: 'out_of_range',
      km: 8.2,
      maxKm: 4,
    });
  });

  it('parses full Google Maps links; short links need the server', () => {
    expect(parseMapsLink('https://www.google.com/maps/@14.6430,121.1010,17z')).toEqual({
      lat: 14.643,
      lng: 121.101,
    });
    expect(parseMapsLink('https://maps.google.com/?q=14.643,121.101')).toEqual({
      lat: 14.643,
      lng: 121.101,
    });
    expect(
      parseMapsLink(
        'https://www.google.com/maps/place/Kanto/@14.6,121.0,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d14.6431!4d121.1012',
      ),
    ).toEqual({ lat: 14.6431, lng: 121.1012 });
    expect(parseMapsLink('https://maps.app.goo.gl/AbC123xyz')).toBeNull();
    expect(parseMapsLink('not a link')).toBeNull();
  });
});

describe('order rules', () => {
  it('timeline, cancel and steps forward', () => {
    expect(timelineSteps('delivery')).toContain('out_for_delivery');
    expect(timelineSteps('pickup')).not.toContain('out_for_delivery');
    expect(canCancel('ready')).toBe(true);
    expect(canCancel('completed')).toBe(false);
    const order = {
      status: 'placed' as const,
      type: 'pickup' as const,
      paymentStatus: 'unpaid' as const,
      paymentMethod: 'gcash' as const,
      paidAmount: 0,
    };
    expect(canAdvance(order, 'preparing')).toEqual({ ok: false, code: 'not_paid' });
    // Its downpayment is in (T195): it can be made, but not finished until the rest is paid.
    expect(canAdvance({ ...order, paidAmount: 5000 }, 'ready')).toEqual({ ok: true });
    expect(canAdvance({ ...order, paidAmount: 5000 }, 'completed')).toEqual({
      ok: false,
      code: 'not_paid',
    });
    expect(canAdvance({ ...order, paymentMethod: 'cash' }, 'preparing')).toEqual({ ok: true });
    // Forward skips are allowed (decision T55); backwards and off-route steps are not.
    expect(canAdvance({ ...order, paymentStatus: 'paid' }, 'ready')).toEqual({ ok: true });
    expect(canAdvance({ ...order, paymentStatus: 'paid' }, 'completed')).toEqual({ ok: true });
    expect(canAdvance({ ...order, paymentStatus: 'paid' }, 'out_for_delivery')).toEqual({
      ok: false,
      code: 'invalid_transition',
    });
    expect(canAdvance({ ...order, status: 'ready', paymentStatus: 'paid' }, 'preparing')).toEqual({
      ok: false,
      code: 'invalid_transition',
    });
    expect(canAdvance({ ...order, paymentMethod: 'cash' }, 'completed')).toEqual({
      ok: false,
      code: 'not_paid',
    });
    expect(nextActions({ ...order, status: 'ready', paymentMethod: 'cash' })).toEqual([]);
    expect(nextActions({ ...order, status: 'ready', paymentStatus: 'paid' })).toEqual([
      'completed',
    ]);
    expect(statusTone('preparing').tone).toBe('warning');
    expect(
      boardColumn({ status: 'placed', startBy: mnl('2026-10-26 14:40') }, mnl('2026-10-26 12:00')),
    ).toBe('scheduled');
    expect(
      boardColumn({ status: 'placed', startBy: mnl('2026-10-26 11:50') }, mnl('2026-10-26 12:00')),
    ).toBe('new');
  });

  it('pay countdown', () => {
    expect(payCountdown(mnl('2026-10-26 12:25'), mnl('2026-10-26 12:00'))).toMatchObject({
      label: '25:00',
      expired: false,
    });
    expect(payCountdown(mnl('2026-10-26 12:00'), mnl('2026-10-26 12:01'))).toMatchObject({
      label: '00:00',
      expired: true,
    });
  });
});

describe('stamps', () => {
  const card = (patch: Partial<Storefront['stampCard']> = {}) => ({
    ...tala.storefront.stampCard,
    ...patch,
  });

  it('progress and earning', () => {
    expect(stampProgress(3, 5)).toMatchObject({ filled: 3, left: 2, ready: false });
    expect(earnsStamp(tala.storefront.stampCard.rule, 99900, 0)).toEqual({
      earns: false,
      reason: 'below_min',
    });
    expect(earnsStamp(tala.storefront.stampCard.rule, 100000, 1)).toEqual({
      earns: false,
      reason: 'cap_reached',
    });
    expect(earnsStamp(tala.storefront.stampCard.rule, 100000, 0)).toEqual({ earns: true });
    expect(periodStart('day', mnl('2026-10-26 12:00'))).toBe(mnl('2026-10-26 00:00'));
    expect(periodStart('week', mnl('2026-10-25 12:00'))).toBe(mnl('2026-10-19 00:00'));
    expect(periodEnd('day', mnl('2026-10-26 23:59'))).toBe(mnl('2026-10-27 00:00'));
    expect(periodEnd('week', mnl('2026-10-25 12:00'))).toBe(mnl('2026-10-26 00:00'));
    expect(periodEnd('month', mnl('2026-12-31 23:00'))).toBe(mnl('2027-01-01 00:00'));
    expect(periodEnd('month', mnl('2026-02-03 08:00'))).toBe(mnl('2026-03-01 00:00'));
  });

  it.each([
    ['ready', card(), { balance: 5, pendingStamps: 0 }, true, 'ready'],
    ['pending', card(), { balance: 4, pendingStamps: 1 }, true, 'pending'],
    ['paused', card({ status: 'paused' }), { balance: 2, pendingStamps: 0 }, true, 'paused'],
    [
      'ready while paused',
      card({ status: 'paused' }),
      { balance: 5, pendingStamps: 0 },
      true,
      'ready',
    ],
    [
      'all claimed',
      card({ reward: { ...tala.storefront.stampCard.reward, quantityLeft: 0 } }),
      { balance: 5, pendingStamps: 0 },
      true,
      'all_claimed',
    ],
    [
      'free item sold out',
      kanto.storefront.stampCard,
      { balance: 8, pendingStamps: 0 },
      false,
      'free_item_sold_out',
    ],
    ['not ready', card(), { balance: 1, pendingStamps: 0 }, true, 'not_ready'],
  ] as const)('%s', (_label, c, member, freeItemAvailable, state) => {
    expect(rewardState({ card: c, member, freeItemAvailable })).toBe(state);
  });

  it('limited prize labels', () => {
    expect(quantityLabel({ quantityTotal: 100, quantityLeft: 100 })).toEqual({
      kind: 'only',
      total: 100,
    });
    expect(quantityLabel({ quantityTotal: 100, quantityLeft: 21 })).toEqual({
      kind: 'only',
      total: 100,
    });
    expect(quantityLabel({ quantityTotal: 100, quantityLeft: 20 })).toEqual({
      kind: 'left',
      left: 20,
    });
    expect(quantityLabel({ quantityTotal: 100, quantityLeft: 0 })).toEqual({
      kind: 'all_claimed',
      total: 100,
    });
    expect(quantityLabel({ quantityTotal: null, quantityLeft: null })).toBeNull();
  });

  it('promises the welcome stamp only while the card is on and gives one (T161)', () => {
    const rule = card().rule;
    expect(welcomeStampOffered({ status: 'on', rule: { ...rule, welcomeStamps: 1 } })).toBe(true);
    expect(welcomeStampOffered({ status: 'on', rule: { ...rule, welcomeStamps: 0 } })).toBe(false);
    expect(welcomeStampOffered({ status: 'paused', rule: { ...rule, welcomeStamps: 1 } })).toBe(
      false,
    );
    expect(welcomeStampOffered({ status: 'off', rule: { ...rule, welcomeStamps: 1 } })).toBe(false);
  });
});

describe('phone', () => {
  it.each(['0917 000 1234', '917-000-1234', '+63 917 000 1234', '639170001234', '(0917) 000 1234'])(
    '%s',
    (input) => {
      expect(normalisePhPhone(input)).toEqual({ ok: true, e164: '+639170001234' });
    },
  );
  it.each(['0817 000 1234', '12345', '0917 000 123', ''])('rejects %s', (input) => {
    expect(normalisePhPhone(input).ok).toBe(false);
  });
  it('formats for display', () => expect(formatPhPhone('+639170001234')).toBe('0917 000 1234'));
});

describe('weekHours (decision R26)', () => {
  it('lists Monday to Sunday with lunch breaks, today and closures', () => {
    // 2026-10-31 is a Saturday; Kape Juan is closed on Sunday 1 Nov.
    const week = weekHours(kape.storefront, '2026-10-31');
    expect(week.map((d) => d.name)).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ]);
    expect(week.find((d) => d.isToday)?.name).toBe('Saturday');
    expect(week.find((d) => d.day === 0)?.closedFor).toBe('All Saints’ Day');
    const lolaMonday = weekHours(lola.storefront, null).find((d) => d.day === 1);
    expect(lolaMonday?.lines).toEqual(['5 AM to 12 NN', '2 PM to 8 PM']);
    expect(weekHours(lola.storefront, null).some((d) => d.isToday)).toBe(false);
  });
});

describe('canRecall, canReschedule, pickupCode (decision T50, T51, T52)', () => {
  const mnl = (str: string) => `${str.replace(' ', 'T')}:00+08:00`;

  it('canRecall allows a recall up to 10 seconds after the last step (T51)', () => {
    const stepAt = mnl('2026-10-26 12:00');
    const order = { status: 'ready' as const, lastStepAt: stepAt };
    const after = (ms: number) => new Date(new Date(stepAt).getTime() + ms);
    expect(canRecall(order, after(9_000))).toBe(true);
    expect(canRecall(order, after(10_000))).toBe(true);
    expect(canRecall(order, after(11_000))).toBe(false);
    expect(canRecall({ status: 'placed', lastStepAt: stepAt }, after(1_000))).toBe(false);
    expect(canRecall({ status: 'completed', lastStepAt: stepAt }, after(1_000))).toBe(false);
  });

  it('canReschedule allows pickup and delivery in placed, preparing or ready (T95)', () => {
    expect(canReschedule({ type: 'pickup', status: 'placed' })).toBe(true);
    expect(canReschedule({ type: 'delivery', status: 'preparing' })).toBe(true);

    // Walk-in is refused
    expect(canReschedule({ type: 'walk_in', status: 'placed' })).toBe(false);
    expect(canReschedule({ type: 'walk_in', status: 'preparing' })).toBe(false);

    // Later statuses are refused
    expect(canReschedule({ type: 'pickup', status: 'ready' })).toBe(true);
    expect(canReschedule({ type: 'pickup', status: 'out_for_delivery' })).toBe(false);
    expect(canReschedule({ type: 'pickup', status: 'completed' })).toBe(false);
    expect(canReschedule({ type: 'pickup', status: 'cancelled' })).toBe(false);
  });

  it('isStillOpenPast marks open orders due before today (T95)', () => {
    expect(isStillOpenPast({ status: 'ready', dueAt: mnl('2026-11-14 18:00') }, '2026-11-15')).toBe(
      true,
    );
    expect(
      isStillOpenPast({ status: 'completed', dueAt: mnl('2026-11-14 18:00') }, '2026-11-15'),
    ).toBe(false);
    expect(
      isStillOpenPast({ status: 'placed', dueAt: mnl('2026-11-15 09:00') }, '2026-11-15'),
    ).toBe(false);
  });

  it('pickupCode is deterministic, 4 characters, and Crockford-safe', () => {
    const code1 = pickupCode('demo-token-12345');
    const code2 = pickupCode('demo-token-12345');
    expect(code1).toBe(code2);
    expect(code1).toHaveLength(4);
    expect(code1).toBe(code1.toUpperCase());
    for (const char of ['0', 'O', '1', 'I', 'L']) {
      expect(code1.includes(char)).toBe(false);
    }
  });

  it('gives a new member the first letter of their name on its own colour (T192)', () => {
    const picture = defaultMemberPicture('Maria Santos');
    expect(picture).toEqual({ kind: 'initials', theme: letterTheme('Maria Santos') });
    expect(picture).toEqual(defaultMemberPicture(' maria santos '));
  });
});
