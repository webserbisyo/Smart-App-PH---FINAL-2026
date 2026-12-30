import { describe, expect, it } from 'vitest';
import { closedShopWords, formatPeso, normalisePhPhone, words, SHOP_PACKS } from '@smartapp/core';
import {
  checkPlaceOrderEligibility,
  emailOk,
  freeItemOf,
  problemBlock,
  startDetails,
} from './checkout-rules';

describe('normalisePhPhone', () => {
  it('normalises valid Philippine numbers in various formats', () => {
    expect(normalisePhPhone('09171234567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('9171234567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('+639171234567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('639171234567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('0917-123-4567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('0917 123 4567')).toEqual({ ok: true, e164: '+639171234567' });
    expect(normalisePhPhone('(0917) 123-4567')).toEqual({ ok: true, e164: '+639171234567' });
  });

  it('rejects invalid inputs', () => {
    expect(normalisePhPhone('')).toEqual({ ok: false, problem: 'invalid' });
    expect(normalisePhPhone('123456')).toEqual({ ok: false, problem: 'invalid' });
    expect(normalisePhPhone('08171234567')).toEqual({ ok: false, problem: 'invalid' });
    expect(normalisePhPhone('091712345678')).toEqual({ ok: false, problem: 'invalid' });
    expect(normalisePhPhone('phone123456')).toEqual({ ok: false, problem: 'invalid' });
  });
});

describe('checkPlaceOrderEligibility', () => {
  const baseSf = SHOP_PACKS['kanto-smash'].storefront;

  const validNow = '2026-10-25T10:00:00.000Z'; // 6 PM Manila (open)

  const defaultInput: Parameters<typeof checkPlaceOrderEligibility>[0] = {
    online: true,
    sf: baseSf,
    now: validNow,
    linesCount: 2,
    flaggedCount: 0,
    orderType: 'pickup',
    scheduledAt: null,
    name: 'Juan dela Cruz',
    phone: '09171234567',
    addressLine: '',
    spot: null,
    zoneId: null,
    paymentMethod: 'cash',
    quote: {
      subtotal: 30000,
      discount: 0,
      prize: null,
      voucher: null,
      deliveryFee: 0,
      total: 30000,
      downpayment: null,
      lines: [],
      distanceM: null,
      slots: [],
      openState: {
        state: 'open',
        closesAt: null,
        nextOpening: null,
        busyUntil: null,
        paused: false,
      },
      readyEstimate: null,
      problems: [],
    },
    quoteLoading: false,
    submitting: false,
  };

  // T173: every reason with a place to go names the box the button takes the customer to.
  it('names a half-typed email, but lets an empty one through', () => {
    const typo = checkPlaceOrderEligibility({ ...defaultInput, email: 'juan@' });
    expect(typo).toEqual({
      canPlace: false,
      reason: words.checkout.checkEmail,
      missingField: 'email',
    });
    expect(checkPlaceOrderEligibility({ ...defaultInput, email: '  ' }).canPlace).toBe(true);
    expect(
      checkPlaceOrderEligibility({ ...defaultInput, email: 'juan@example.com' }).canPlace,
    ).toBe(true);
  });

  it('emailOk takes empty or whole emails only', () => {
    expect(emailOk('')).toBe(true);
    expect(emailOk(' juan@example.com ')).toBe(true);
    expect(emailOk('juan@')).toBe(false);
    expect(emailOk('juan@gmail')).toBe(false);
  });

  it('points a delivery without a street address at the address', () => {
    const res = checkPlaceOrderEligibility({
      ...defaultInput,
      orderType: 'delivery',
      addressLine: '  ',
      zoneId: baseSf.delivery.zones[0]?.id ?? null,
    });
    expect(res.missingField).toBe('address');
    expect(res.reason).toBe(words.checkout.enterAddress);
  });

  it('waits for the order type when none is picked', () => {
    const res = checkPlaceOrderEligibility({ ...defaultInput, orderType: null });
    expect(res.canPlace).toBe(false);
    expect(res.missingField).toBe('type');
  });

  it('allows placing order when all fields are valid', () => {
    const res = checkPlaceOrderEligibility(defaultInput);
    expect(res.canPlace).toBe(true);
    expect(res.reason).toBeNull();
  });

  it('blocks when offline', () => {
    const res = checkPlaceOrderEligibility({ ...defaultInput, online: false });
    expect(res.canPlace).toBe(false);
    expect(res.reason).toBe(words.checkout.offlineDisabled);
  });

  it('blocks when basket is empty or has flagged lines', () => {
    const emptyRes = checkPlaceOrderEligibility({ ...defaultInput, linesCount: 0 });
    expect(emptyRes.canPlace).toBe(false);

    const flaggedRes = checkPlaceOrderEligibility({ ...defaultInput, flaggedCount: 1 });
    expect(flaggedRes.canPlace).toBe(false);
    expect(flaggedRes.reason).toBe(words.checkout.fixBasketDisabled(1));
  });

  it('validates customer details', () => {
    const noName = checkPlaceOrderEligibility({ ...defaultInput, name: '  ' });
    expect(noName.canPlace).toBe(false);
    expect(noName.missingField).toBe('name');

    const invalidPhone = checkPlaceOrderEligibility({ ...defaultInput, phone: '0911' });
    expect(invalidPhone.canPlace).toBe(false);
    expect(invalidPhone.missingField).toBe('phone');
  });

  it('validates delivery address and area when type is delivery', () => {
    const deliveryInput: Parameters<typeof checkPlaceOrderEligibility>[0] = {
      ...defaultInput,
      orderType: 'delivery',
      paymentMethod: 'cod',
      addressLine: '',
    };
    const noAddress = checkPlaceOrderEligibility(deliveryInput);
    expect(noAddress.canPlace).toBe(false);
    expect(noAddress.missingField).toBe('address');

    const withAddressNoZone = checkPlaceOrderEligibility({
      ...deliveryInput,
      addressLine: '123 Main St',
      zoneId: null,
      spot: null,
    });
    expect(withAddressNoZone.canPlace).toBe(false);
    expect(withAddressNoZone.missingField).toBe('zone');
  });

  // T129: ordering at Lola Remy at 1:30 AM went through as a walk-in and jammed.
  describe('while the shop is closed (T129)', () => {
    const lola = SHOP_PACKS['lola-remy'].storefront;
    const at130 = '2026-11-30T17:30:00.000Z'; // Tue 1 Dec 1:30 AM Manila
    const closed = { ...defaultInput, sf: lola, now: at130 };

    it('walk-in waits for the shop to open and asks for Pickup or Delivery', () => {
      const res = checkPlaceOrderEligibility({ ...closed, orderType: 'walk_in' });
      expect(res.canPlace).toBe(false);
      expect(res.reason).toBe(closedShopWords.walkInClosedShort('5 AM'));
      expect(res.missingField).toBe('type');
    });

    it('an order for now asks for a time', () => {
      const res = checkPlaceOrderEligibility({ ...closed, orderType: 'pickup', scheduledAt: null });
      expect(res.canPlace).toBe(false);
      expect(res.reason).toBe(closedShopWords.closedPickTime('5 AM'));
      expect(res.missingField).toBe('type');
    });

    it('a booked time goes through', () => {
      const res = checkPlaceOrderEligibility({
        ...closed,
        orderType: 'pickup',
        scheduledAt: '2026-11-30T22:00:00.000Z',
      });
      expect(res.canPlace).toBe(true);
    });

    it('after last orders an order for now asks for a time', () => {
      const res = checkPlaceOrderEligibility({
        ...closed,
        now: '2026-12-01T11:50:00.000Z', // 7:50 PM Manila, last orders 7:40 PM
        orderType: 'pickup',
        scheduledAt: null,
      });
      expect(res.canPlace).toBe(false);
      expect(res.reason).toBe(closedShopWords.lastOrdersDisabled('7:40 PM'));
      expect(res.missingField).toBe('type');
    });
  });

  it('a failed price check never places (T129: lines went out at ₱0)', () => {
    const failed = checkPlaceOrderEligibility({ ...defaultInput, quote: null, quoteFailed: true });
    expect(failed.canPlace).toBe(false);
    expect(failed.reason).toBe(closedShopWords.priceCheckFailed);
    const missing = checkPlaceOrderEligibility({ ...defaultInput, quote: null });
    expect(missing.canPlace).toBe(false);
  });
});

describe('problemBlock', () => {
  const at = (code: Parameters<typeof problemBlock>[0]['code'], amount: number | null = null) =>
    problemBlock({ code, amount, km: null });

  it('blocks on a way to pay the shop does not take (it no longer falls through)', () => {
    expect(at('payment_unavailable')).toEqual({
      canPlace: false,
      reason: words.errors.codes.payment_unavailable,
      missingField: 'payment',
    });
  });

  it('words the minimum order with its amount', () => {
    expect(at('below_min_order', 20_000)?.missingField).toBe('basket');
    expect(at('below_min_order', 20_000)?.reason).toBe(words.shop.minOrder(formatPeso(20_000)));
  });

  it('a time the shop cannot take says full or not open, and opens the picker', () => {
    expect(at('slot_full')).toEqual({
      canPlace: false,
      reason: closedShopWords.slotFull,
      missingField: 'type',
    });
    expect(at('slot_unavailable')?.reason).toBe(closedShopWords.slotNotOpen);
  });

  it('blocks a reward or order type the shop cannot take', () => {
    expect(at('reward_unavailable')?.canPlace).toBe(false);
    expect(at('fulfillment_unavailable')?.missingField).toBe('type');
  });
});

describe('startDetails (T215)', () => {
  const ana = {
    name: 'Ana Reyes',
    phone: '+639171234567',
    email: 'ana@example.com',
    memberCode: 'KS-4100',
  };
  const blank = { name: '', phone: '', email: '' };
  const account = { name: 'Ana Reyes', phone: '09171234567', email: 'ana@example.com' };

  it('fills in from the account when picking pickup saved an empty draft first', () => {
    expect(startDetails(blank, ana)).toEqual(account);
    expect(startDetails(null, ana)).toEqual(account);
  });

  it('keeps what the member typed for this order, box by box', () => {
    const draft = { ...blank, phone: '09998887777', memberCode: 'KS-4100' };
    expect(startDetails(draft, ana)).toEqual({ ...account, phone: '09998887777' });
  });

  it('never mixes a guest or another member into the account, or a member into a guest', () => {
    const ben = { name: 'Ben', phone: '09998887777', email: 'ben@example.com' };
    expect(startDetails(ben, ana)).toEqual(account);
    expect(startDetails({ ...ben, memberCode: 'KS-9' }, ana)).toEqual(account);
    expect(startDetails({ ...ben, memberCode: 'KS-9' }, null)).toEqual(blank);
    expect(startDetails(ben, null)).toEqual(ben);
  });
});

describe('freeItemOf', () => {
  const items = SHOP_PACKS['kape-juan'].catalog.items;
  const now = '2026-12-30T04:30:00.000Z';
  const item = items.find((i) => i.variants.some((v) => v.availability === 'available'));
  const variant = item?.variants.find((v) => v.availability === 'available');

  it('finds the item of a points prize, and nothing for a size that is gone', () => {
    const prize = { itemId: item?.id ?? '', variantId: variant?.id ?? '' };
    expect(freeItemOf(prize, items, now)?.id).toBe(item?.id);
    expect(freeItemOf({ ...prize, variantId: 'gone' }, items, now)).toBeNull();
    expect(freeItemOf({ itemId: 'gone', variantId: 'gone' }, items, now)).toBeNull();
  });
});
