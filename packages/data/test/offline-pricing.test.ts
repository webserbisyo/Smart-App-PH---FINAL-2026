// U10, U12 and the small rules of offline sales (T176).
import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  deviceLabelAt,
  discountOff,
  discountSum,
  linePrice,
  offlineBackoffMs,
  offlineSaleLabel,
  offlineTotals,
  quote,
  offlineDeviceAlarm,
  type DiscountInput,
} from '@smartapp/core';
import { buildOfflineSale, uploadBody } from '../src/offline';
import { DEVICE, key, nodeHasher, packFor, shopAndLines, walkIn } from './offline-helpers';
import { mnl } from './helpers';

const CARDS: DiscountInput = {
  kind: 'cards',
  people: 2,
  cards: [{ kind: 'senior', idNo: '1234-5678', name: 'Lola Remy' }],
};
const PESOS = { kind: 'pesos', amount: 2_000, why: 'suki', askId: null } as const;

const OPEN = new Date(mnl('2026-10-26 12:00'));

describe('offline pricing (U10)', () => {
  for (const slug of ['kanto-smash', 'tala-apparel']) {
    it(`${slug}: totals from the pack's signed prices equal quote() for the same menu`, async () => {
      const { shop, lines } = await shopAndLines(slug, OPEN);
      expect(lines.length).toBeGreaterThan(0);
      const pack = packFor(shop, OPEN);
      const twice = lines.map((l, i) => ({ ...l, qty: i + 1 }));
      const offline = offlineTotals(twice, pack.prices);
      const q = quote(
        { shop, now: OPEN, member: null },
        {
          type: 'walk_in',
          scheduledAt: null,
          lines: twice,
          delivery: null,
          paymentMethod: 'cash',
          paymentAccountId: null,
          useReward: false,
        },
      );
      expect(offline.ok).toBe(true);
      if (!offline.ok) return;
      expect(offline.totals.subtotal).toBe(q.subtotal);
      expect(offline.totals.total).toBe(q.subtotal);
      expect(offline.totals.discount).toBe(0);
    });

    it(`${slug}: a discount at the counter comes off as it does online (T248)`, async () => {
      const { shop, lines } = await shopAndLines(slug, OPEN);
      const pack = packFor(shop, OPEN);
      const plain = offlineTotals(lines, pack.prices);
      if (!plain.ok) throw new Error('no price');
      const cost = plain.totals.subtotal;
      for (const discount of [CARDS, PESOS]) {
        const priced = offlineTotals(lines, pack.prices, discount);
        if (!priced.ok) throw new Error('no price');
        const off = discountOff(discountSum(discount), cost);
        expect(off).toBeGreaterThan(0);
        expect(priced.totals).toEqual({ subtotal: cost, discount: off, total: cost - off });
      }
      const all = offlineTotals(lines, pack.prices, { ...PESOS, amount: cost + 1 });
      expect(all.ok && all.totals.total).toBe(0);
    });

    it(`${slug}: every size with every add-on of its groups prices like unitPrice`, async () => {
      const { shop } = await shopAndLines(slug, OPEN);
      const pack = packFor(shop, OPEN);
      const { items, optionGroups } = shop.catalog;
      for (const item of items) {
        const optionIds = optionGroups
          .filter((g) => item.optionGroupIds.includes(g.id))
          .flatMap((g) => g.options.map((o) => o.id))
          .slice(0, 3);
        for (const v of item.variants) {
          const line = {
            itemId: item.id,
            variantId: v.id,
            optionIds: [...optionIds, ...optionIds],
            qty: 2,
          };
          const offline = offlineTotals([line], pack.prices);
          expect(offline.ok && offline.totals.subtotal).toBe(linePrice(item, optionGroups, line));
        }
      }
    });
  }

  it('a price the pack lacks is named, never guessed', () => {
    const result = offlineTotals([{ variantId: 'gone', optionIds: ['x'], qty: 1 }], []);
    expect(result).toEqual({ ok: false, missing: ['variant:gone', 'option:x'] });
  });
});

describe('payload hash (U12)', () => {
  it('canonical JSON sorts keys at every level and keeps array order', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, 1], c: null }, e: undefined })).toBe(
      '{"a":{"c":null,"d":[2,1]},"b":1}',
    );
  });

  it('the same sale gives the same hash; any change gives another', async () => {
    const { shop, lines } = await shopAndLines('kanto-smash', OPEN);
    const pack = packFor(shop, OPEN);
    const input = {
      clientKey: key(),
      userId: 'u1',
      seq: 4,
      createdAt: OPEN,
      serverOffsetMs: 0,
      payload: walkIn(lines),
    };
    const a = await buildOfflineSale(pack, DEVICE, input, nodeHasher);
    const b = await buildOfflineSale(
      pack,
      DEVICE,
      { ...input, payload: walkIn([...lines]) },
      nodeHasher,
    );
    const c = await buildOfflineSale(pack, DEVICE, { ...input, seq: 5 }, nodeHasher);
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (!a.ok || !b.ok || !c.ok) return;
    expect(a.sale.payloadHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.sale.payloadHash).toBe(b.sale.payloadHash);
    expect(c.sale.payloadHash).not.toBe(a.sale.payloadHash);
    expect(await nodeHasher(uploadBody(a.sale))).toBe(a.sale.payloadHash);
    expect(a.sale.label).toBe('A-4');
  });
});

describe('what an offline sale may be (decisions 1A, 2A, 9A)', () => {
  it('walk-in cash only, no prize, under the sale cap, before the pack expires', async () => {
    const { shop, lines } = await shopAndLines('kanto-smash', OPEN);
    const pack = packFor(shop, OPEN);
    const base = { clientKey: key(), userId: 'u1', seq: 1, createdAt: OPEN, serverOffsetMs: null };
    const build = (payload: ReturnType<typeof walkIn>, p = pack, at = OPEN) =>
      buildOfflineSale(p, DEVICE, { ...base, createdAt: at, payload }, nodeHasher);
    expect(await build({ ...walkIn(lines), type: 'pickup' })).toEqual({
      ok: false,
      problem: 'not_walk_in',
    });
    expect(await build({ ...walkIn(lines), paymentMethod: 'gcash' })).toEqual({
      ok: false,
      problem: 'not_cash',
    });
    expect(await build({ ...walkIn(lines), useReward: true })).toEqual({
      ok: false,
      problem: 'prize',
    });
    // A discount is part of Pro, and one with a yes can't wait for it here (T248).
    const refused = { ok: false, problem: 'discount' };
    expect((await build({ ...walkIn(lines), discount: CARDS })).ok).toBe(true);
    expect(await build({ ...walkIn(lines), discount: CARDS }, { ...pack, pro: false })).toEqual(
      refused,
    );
    expect(await build({ ...walkIn(lines), discount: { ...PESOS, askId: key() } })).toEqual(
      refused,
    );
    expect(await build(walkIn(lines), { ...pack, caps: { saleMax: 1, hourMax: 60 } })).toEqual({
      ok: false,
      problem: 'over_sale_cap',
    });
    expect(await build(walkIn(lines), { ...pack, planPaused: true })).toEqual({
      ok: false,
      problem: 'plan_paused',
    });
    expect(
      await build(walkIn(lines), pack, new Date(new Date(pack.expiresAt).getTime() + 1)),
    ).toEqual({
      ok: false,
      problem: 'pack_expired',
    });
    const ok = await build(walkIn(lines));
    expect(ok.ok && ok.sale.pay).toEqual({ kind: 'paid', amount: null });
    expect(ok.ok && ok.sale.handedOver).toBe(true);
  });
});

describe('labels and backoff', () => {
  it('phone letters run A to Z, then AA', () => {
    expect([0, 1, 25, 26, 27, 701, 702].map(deviceLabelAt)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'ZZ',
      'AAA',
    ]);
    expect(offlineSaleLabel('B', 12)).toBe('B-12');
  });

  it('backoff doubles from 5 s, caps at 5 min, and stays within ±20 % (U7)', () => {
    for (const r of [0, 0.5, 1]) {
      expect(offlineBackoffMs(1, r)).toBeGreaterThanOrEqual(4_000);
      expect(offlineBackoffMs(1, r)).toBeLessThanOrEqual(6_000);
      expect(offlineBackoffMs(20, r)).toBeLessThanOrEqual(360_000);
      expect(offlineBackoffMs(20, r)).toBeGreaterThanOrEqual(240_000);
    }
    expect([1, 2, 3, 4].map((n) => offlineBackoffMs(n, 0.5))).toEqual([
      5_000, 10_000, 20_000, 40_000,
    ]);
  });
});

describe('offline phone alarm for Super Admin (T182)', () => {
  const now = new Date('2026-12-18T00:00:00.000Z');
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  const phone = (over: Partial<Parameters<typeof offlineDeviceAlarm>[0]>) => ({
    lastSeenAt: hoursAgo(1),
    lastQueued: 0,
    lastOldestAt: null,
    armedAt: hoursAgo(200),
    ...over,
  });

  it('is fine with nothing unsent, however long ago it was seen', () => {
    expect(offlineDeviceAlarm(phone({ lastSeenAt: hoursAgo(500) }), now)).toBeNull();
  });

  it('flags an unsent sale over a day old, and a silent phone holding sales over 3 days first', () => {
    expect(
      offlineDeviceAlarm(phone({ lastQueued: 2, lastOldestAt: hoursAgo(23) }), now),
    ).toBeNull();
    expect(offlineDeviceAlarm(phone({ lastQueued: 2, lastOldestAt: hoursAgo(25) }), now)).toBe(
      'old_queue',
    );
    expect(
      offlineDeviceAlarm(
        phone({ lastQueued: 2, lastOldestAt: hoursAgo(80), lastSeenAt: hoursAgo(73) }),
        now,
      ),
    ).toBe('not_seen');
    // Never seen since it was turned on: counted from the time it was turned on.
    expect(
      offlineDeviceAlarm(phone({ lastQueued: 1, lastSeenAt: null, armedAt: hoursAgo(80) }), now),
    ).toBe('not_seen');
  });
});
