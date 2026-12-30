import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ArmedDeviceSchema,
  DrawerDetailSchema,
  DrawersPageSchema,
  MyDrawerSchema,
  drawerGap,
  OfflinePackSchema,
  OfflineUploadAnswerSchema,
  StockBookSchema,
  addDays,
  manilaDate,
  manilaToDate,
  offlineTotals,
  type DiscountInput,
  type OfflinePack,
  type OfflineSaleUpload,
  type OwnerOrderPayload,
  type SignedPrice,
  type StampCardSettings,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import { PackSigner } from '../../src/offline/pack-signer.js';
import { payloadHashOf } from '../../src/offline/offline-sales.service.js';
import {
  admin,
  integrationApp,
  liveShop,
  makeAccount,
  putOnPro,
  signedIn,
  uniqueEmail,
} from './support.js';

const RowSchema = z.object({
  order_no: z.number(),
  business_date: z.string(),
  status: z.string(),
  subtotal: z.number(),
  total: z.number(),
  paid_amount: z.number(),
  payment_status: z.string(),
  member_id: z.string().nullable(),
  origin: z.string(),
  offline_flags: z.array(z.string()),
  offline_label: z.string().nullable(),
  device_seq: z.number().nullable(),
  placed_at: z.string(),
  seen_at: z.string().nullable(),
});

const DAY = 24 * 60 * 60 * 1000;

// The offline upload (T178, blueprint 6.6 and 6.7, tests A1-A17 of section 8.3).
describe('offline sales upload (T178)', () => {
  let app: NestExpressApplication;
  let db: Db;
  let founder: Awaited<ReturnType<typeof signedIn>>;

  const asAdmin = (query: ReturnType<typeof sql>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, () => db.tx.execute(query));

  type Armed = Awaited<ReturnType<typeof armedShop>>;

  async function armedShop(name: string, options: { dailyLimit?: number } = {}) {
    const shop = await liveShop(app, name, { dailyLimit: options.dailyLimit ?? null });
    await founder.put(`/admin/shops/${shop.shopId}/test`).send({ isTest: true }).expect(200);
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: true }).expect(200);
    const deviceId = randomUUID();
    const device = ArmedDeviceSchema.parse(
      (
        await shop.agent
          .post('/owner/offline/devices')
          .send({ deviceId, name: 'Counter', installed: true, persisted: true })
          .expect(200)
      ).body,
    );
    const pack = OfflinePackSchema.parse(
      (await shop.agent.get(`/owner/offline/pack?deviceId=${deviceId}`).expect(200)).body,
    );
    return { ...shop, deviceId, label: device.label, pack, seq: 0 };
  }

  /** A pack signed for an earlier window, as a phone that got its copy days ago holds it. */
  function backdatedPack(s: Armed, issuedAt: Date): OfflinePack {
    const signer = app.get(PackSigner);
    const expiresAt = new Date(issuedAt.getTime() + 3 * DAY);
    const packId = signer.packId(issuedAt, expiresAt);
    return {
      ...s.pack,
      packId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      prices: s.pack.prices.map((p) => ({
        ...p,
        tag: signer.tag(s.shopId, packId, p.ref, p.price),
      })),
    };
  }

  function payloadOf(s: Armed, over: Partial<OwnerOrderPayload> = {}): OwnerOrderPayload {
    return {
      type: 'walk_in',
      scheduledAt: null,
      lines: [{ itemId: s.itemId, variantId: s.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { kind: 'guest', name: '', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      ...over,
    };
  }

  /** One sale the way the phone builds it (T176 buildOfflineSale), with its next number. */
  function saleOf(
    s: Armed,
    over: {
      payload?: Partial<OwnerOrderPayload>;
      createdAt?: Date;
      pack?: OfflinePack;
      prices?: (prices: SignedPrice[]) => SignedPrice[];
      clientKey?: string;
    } = {},
  ): OfflineSaleUpload {
    const pack = over.pack ?? s.pack;
    const payload = payloadOf(s, over.payload);
    const discount = payload.discount ?? null;
    const priced = offlineTotals(payload.lines, pack.prices, discount);
    if (!priced.ok) throw new Error('no price');
    const prices = over.prices ? over.prices(priced.used) : priced.used;
    const totals = offlineTotals(payload.lines, prices, discount);
    if (!totals.ok) throw new Error('no price');
    s.seq += 1;
    const body: OfflineSaleUpload = {
      v: 1,
      clientKey: over.clientKey ?? randomUUID(),
      shopId: s.shopId,
      userId: s.userId,
      deviceId: s.deviceId,
      seq: s.seq,
      label: `${s.label}-${s.seq}`,
      packId: pack.packId,
      createdAt: (over.createdAt ?? new Date()).toISOString(),
      serverOffsetMs: null,
      payload,
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      prices,
      totals: totals.totals,
      payloadHash: '0'.repeat(64),
    };
    return { ...body, payloadHash: payloadHashOf(body) };
  }

  const send = async (s: Armed, sale: OfflineSaleUpload, status = 200) =>
    (await s.agent.post('/owner/orders/offline').send(sale).expect(status)).body;
  const answer = async (s: Armed, sale: OfflineSaleUpload) =>
    OfflineUploadAnswerSchema.parse(await send(s, sale));

  const rowOf = async (orderId: string) => {
    const result = await asAdmin(sql`
      select order_no, business_date::text as business_date, status, subtotal, total, paid_amount,
        payment_status, member_id, origin, offline_flags, offline_label, device_seq,
        placed_at::text as placed_at, seen_at::text as seen_at
      from public.orders where id = ${orderId}::uuid`);
    return RowSchema.parse(result.rows[0]);
  };
  const ordersOf = async (shopId: string) => {
    const result = await asAdmin(
      sql`select count(*)::int as n from public.orders where tenant_id = ${shopId}::uuid`,
    );
    return z.object({ n: z.number() }).parse(result.rows[0]).n;
  };
  const earnedOf = async (memberId: string) => {
    const result = await asAdmin(sql`
      select count(*)::int as n from public.stamp_entries
      where member_id = ${memberId}::uuid and kind = 'earned'`);
    return z.object({ n: z.number() }).parse(result.rows[0]).n;
  };

  async function memberIn(s: Armed): Promise<string> {
    const card: StampCardSettings = {
      status: 'on',
      rule: { minOrderTotal: 0, stampsNeeded: 8, welcomeStamps: 0, maxEarned: 1, period: 'day' },
      reward: {
        kind: 'discount',
        amount: 5000,
        itemId: null,
        variantId: null,
        title: '₱50 off',
        description: null,
        image: null,
        quantityTotal: null,
        quantityLeft: null,
        onePerCustomer: false,
      },
    };
    await s.agent.put('/owner/stamp-card').send(card).expect(200);
    const id = randomUUID();
    await asAdmin(sql`
      insert into public.members (id, tenant_id, name, member_code, email)
      values (${id}::uuid, ${s.shopId}::uuid, 'Rina Offline', ${`OF-${id.slice(0, 6)}`},
        ${`rina.${id.slice(0, 8)}@example.com`})`);
    return id;
  }

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
    const email = uniqueEmail('offline-sales-founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    founder = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a sale that comes after the drawer was counted goes in that drawer, and the drawer says so (T236)', async () => {
    const s = await armedShop('ofs-late-cash');
    await putOnPro(app, s.shopId);
    await s.agent.post('/owner/drawer').send({ opening: 10_000 }).expect(200);
    const mine = MyDrawerSchema.parse((await s.agent.get('/owner/drawer').expect(200)).body);
    const id = mine.open?.id ?? '';
    const sale = saleOf(s, { createdAt: new Date() });
    await new Promise((r) => setTimeout(r, 20));
    // Its cash is in the count, the sale is still on the phone: off, for now.
    const body = { counted: 10_000 + sale.totals.total, takeOver: false };
    const count = async () =>
      (await s.agent.post(`/owner/drawers/${id}/count`).send(body).expect(200)).body.result;
    expect(await count()).toBe('again');
    expect(await count()).toBe('off');
    const drawer = async () =>
      DrawerDetailSchema.parse((await s.agent.get(`/owner/drawers/${id}`).expect(200)).body);
    expect(drawerGap(await drawer())).toBe(sale.totals.total);
    expect((await drawer()).late).toBeNull();
    // The next person's drawer is open by now, and it is not theirs.
    await s.agent.post('/owner/drawer').send({ opening: 5_000 }).expect(200);
    await answer(s, sale);
    await answer(s, sale);
    expect(drawerGap(await drawer())).toBe(0);
    expect((await drawer()).late).toEqual({ amount: sale.totals.total, times: 1 });
    const next = DrawersPageSchema.parse((await s.agent.get('/owner/drawers').expect(200)).body);
    expect(next.open?.shouldBe).toBe(5_000);
  });

  it('takes stock off once: not when it was sold before the last count, and noted when there were not enough (T235)', async () => {
    const s = await armedShop('ofs-stock');
    await putOnPro(app, s.shopId);
    const beforeCount = new Date(Date.now() - 20 * 60_000);
    await s.agent
      .post('/owner/stock/count')
      .send({ lines: [{ variantId: s.variantId, shelf: 2, seen: null }] })
      .expect(200);
    const left = async () =>
      StockBookSchema.parse((await s.agent.get('/owner/stock').expect(200)).body).sizes[0]?.left;
    // The shelf was counted after this one was sold: the count already knows.
    const early = await answer(s, saleOf(s, { createdAt: beforeCount }));
    expect(early.flags).not.toContain('sold_past_limit');
    expect(await left()).toBe(2);
    const line = { itemId: s.itemId, variantId: s.variantId, optionIds: [], note: '' };
    const sale = saleOf(s, { payload: { lines: [{ ...line, qty: 2 }] } });
    expect((await answer(s, sale)).flags).not.toContain('sold_past_limit');
    expect(await left()).toBe(0);
    // Sent twice, taken once.
    expect((await answer(s, sale)).replayed).toBe(true);
    expect(await left()).toBe(0);
    expect((await answer(s, saleOf(s))).flags).toContain('sold_past_limit');
    expect(await left()).toBe(-1);
  });

  it('its cash goes in the open drawer, unless that was opened after the sale (T232)', async () => {
    const s = await armedShop('ofs-drawer');
    await putOnPro(app, s.shopId);
    await s.agent.post('/owner/drawer').send({ opening: 10_000 }).expect(200);
    const drawerOf = async (createdAt: Date) => {
      const { orderId } = await answer(s, saleOf(s, { createdAt }));
      const rows = await asAdmin(
        sql`select shift_id is not null as inside from public.order_payments where order_id = ${orderId}::uuid`,
      );
      return rows.rows[0]?.['inside'];
    };
    expect(await drawerOf(new Date(Date.now() - 20 * 60_000))).toBe(false);
    expect(await drawerOf(new Date(Date.now() + 1000))).toBe(true);
  });

  it('keeps the discount given on the phone, at the time it was given (T248)', async () => {
    const s = await armedShop('ofs-off');
    expect(s.pack.pro).toBe(false);
    await putOnPro(app, s.shopId);
    s.pack = OfflinePackSchema.parse(
      (await s.agent.get(`/owner/offline/pack?deviceId=${s.deviceId}`).expect(200)).body,
    );
    expect(s.pack.pro).toBe(true);
    const cards: DiscountInput = {
      kind: 'cards',
      people: 1,
      cards: [{ kind: 'senior', idNo: 'OSCA-4567', name: 'Remedios Cruz' }],
    };
    const soldAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
    s.pack = backdatedPack(s, new Date(soldAt.getTime() - 60_000));
    const sale = saleOf(s, { payload: { discount: cards }, createdAt: soldAt });
    const made = await answer(s, sale);
    expect(made.flags).toEqual([]);
    const row = await rowOf(made.orderId);
    expect(row.total).toBe(row.subtotal - sale.totals.discount);
    expect(row.paid_amount).toBe(row.total);
    const [given] = z
      .array(
        z.object({ kind: z.string(), amount: z.number(), late: z.boolean(), id_no: z.string() }),
      )
      .parse(
        (
          await asAdmin(sql`
            select d.kind, d.amount, d.at < now() - interval '1 hour' as late, c.id_no
            from public.order_discounts d join public.order_discount_cards c on c.discount_id = d.id
            where d.order_id = ${made.orderId}::uuid`)
        ).rows,
      );
    expect(given).toEqual({
      kind: 'cards',
      amount: sale.totals.discount,
      late: true,
      id_no: 'OSCA-4567',
    });
    // Sent again: still one order, with one discount.
    expect((await answer(s, sale)).replayed).toBe(true);

    // Pesos off, sent after the shop went back to Starter: the customer paid already.
    const pesos = { kind: 'pesos', amount: 1_000, why: 'suki', askId: null } as const;
    const late = saleOf(s, { payload: { discount: pesos } });
    await asAdmin(
      sql`update public.tenants set plan_tier = 'starter' where id = ${s.shopId}::uuid`,
    );
    const kept = await rowOf((await answer(s, late)).orderId);
    expect(kept.subtotal - kept.total).toBe(1_000);

    // A yes only the server knows about never comes from a phone.
    const asked = saleOf(s, { payload: { discount: { ...pesos, askId: randomUUID() } } });
    expect((await send(s, asked, 422)).code).toBe('invalid_input');
  });

  it('makes a completed, paid, seen walk-in at the phone price (one order, one count, A1)', async () => {
    const s = await armedShop('ofs-a1', { dailyLimit: 10 });
    const sale = saleOf(s);
    const first = await answer(s, sale);
    expect(first).toMatchObject({ replayed: false, flags: [] });
    for (let i = 0; i < 2; i++) {
      const again = await answer(s, sale);
      expect(again).toMatchObject({ orderId: first.orderId, replayed: true, flags: [] });
    }
    expect(await ordersOf(s.shopId)).toBe(1);
    const row = await rowOf(first.orderId);
    expect(row).toMatchObject({
      status: 'completed',
      total: 15000,
      paid_amount: 15000,
      payment_status: 'paid',
      origin: 'offline',
      offline_label: `${s.label}-1`,
      device_seq: 1,
    });
    expect(row.seen_at).not.toBeNull();
    const counted = await asAdmin(sql`
      select qty from public.item_daily_counts where item_id = ${s.itemId}::uuid`);
    expect(counted.rows).toEqual([{ qty: 1 }]);
  });

  it('five sends of one key at once make one order (A2)', async () => {
    const s = await armedShop('ofs-a2');
    const sale = saleOf(s);
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => s.agent.post('/owner/orders/offline').send(sale)),
    );
    const ids = new Set(answers.map((a) => OfflineUploadAnswerSchema.parse(a.body).orderId));
    expect(ids.size).toBe(1);
    expect(answers.filter((a) => a.body.replayed === false)).toHaveLength(1);
    expect(await ordersOf(s.shopId)).toBe(1);
  });

  it('the same key with another body answers the first order, noted key_reused (A3)', async () => {
    const s = await armedShop('ofs-a3');
    const key = randomUUID();
    const first = await answer(s, saleOf(s, { clientKey: key }));
    const reused = await answer(
      s,
      saleOf(s, {
        clientKey: key,
        payload: {
          lines: [{ itemId: s.itemId, variantId: s.variantId, optionIds: [], qty: 2, note: '' }],
        },
      }),
    );
    expect(reused).toMatchObject({ orderId: first.orderId, replayed: true });
    expect(reused.flags).toContain('key_reused');
    expect((await rowOf(first.orderId)).offline_flags).toContain('key_reused');
    expect(await ordersOf(s.shopId)).toBe(1);
  });

  it('keeps the price on the phone: a price changed since is noted, a forged one too (A4, A5)', async () => {
    const s = await armedShop('ofs-a4');
    await asAdmin(sql`
      update public.item_variants set price_override = 18000 where id = ${s.variantId}::uuid`);
    const changed = await answer(s, saleOf(s));
    expect(changed.flags).toEqual(['price_changed']);
    expect((await rowOf(changed.orderId)).total).toBe(15000);

    const forged = await answer(
      s,
      saleOf(s, { prices: (prices) => prices.map((p) => ({ ...p, price: 100 })) }),
    );
    expect(forged.flags).toContain('price_not_recognized');
    // The cash taken stays: the order says what the phone sold it for.
    expect((await rowOf(forged.orderId)).total).toBe(100);
  });

  it('an archived item, a sold-out size and a passed daily limit are accepted and noted (A6)', async () => {
    const s = await armedShop('ofs-a6', { dailyLimit: 1 });
    const first = await answer(s, saleOf(s));
    expect(first.flags).toEqual([]);
    const over = await answer(s, saleOf(s));
    expect(over.flags).toEqual(['sold_past_limit']);

    await asAdmin(sql`
      update public.item_variants set availability = 'sold_out' where id = ${s.variantId}::uuid`);
    const soldOut = await answer(s, saleOf(s));
    expect(soldOut.flags).toContain('sold_past_limit');

    await asAdmin(sql`update public.items set status = 'archived' where id = ${s.itemId}::uuid`);
    const archived = await answer(s, saleOf(s));
    expect(archived.flags).toContain('item_changed');
    expect(await ordersOf(s.shopId)).toBe(4);
  });

  it("a sale at 23:50 sent after midnight takes yesterday's next number (A7)", async () => {
    const s = await armedShop('ofs-a7');
    const today = manilaDate(new Date());
    const yesterday = addDays(today, -1);
    const pack = backdatedPack(s, manilaToDate(yesterday, '08:00'));
    const late = await answer(s, saleOf(s, { pack, createdAt: manilaToDate(yesterday, '23:50') }));
    expect(late.flags).toEqual([]);
    const row = await rowOf(late.orderId);
    expect(row.business_date).toBe(yesterday);
    expect(row.order_no).toBe(1);
    const now = await answer(s, saleOf(s));
    expect((await rowOf(now.orderId)).business_date).toBe(today);
    expect((await rowOf(now.orderId)).order_no).toBe(1);
  });

  it("1 stamp a day: yesterday's late sale and today's both stamp, a second today does not (A8)", async () => {
    const s = await armedShop('ofs-a8');
    const memberId = await memberIn(s);
    const member = { customer: { kind: 'member' as const, memberId } };
    const todaySale = await answer(s, saleOf(s, { payload: member }));
    expect((await rowOf(todaySale.orderId)).member_id).toBe(memberId);
    expect(await earnedOf(memberId)).toBe(1);

    // Phone B was offline since yesterday afternoon; it sends that sale now.
    const deviceId = randomUUID();
    const b = ArmedDeviceSchema.parse(
      (
        await s.agent
          .post('/owner/offline/devices')
          .send({ deviceId, name: 'Second', installed: true, persisted: true })
          .expect(200)
      ).body,
    );
    const phoneB: Armed = { ...s, deviceId, label: b.label, seq: 0 };
    const yesterday = addDays(manilaDate(new Date()), -1);
    const pack = backdatedPack(s, manilaToDate(yesterday, '08:00'));
    const late = await answer(
      phoneB,
      saleOf(phoneB, { pack, payload: member, createdAt: manilaToDate(yesterday, '15:00') }),
    );
    expect(late.flags).toEqual([]);
    expect(await earnedOf(memberId)).toBe(2);
    await answer(s, saleOf(s, { payload: member }));
    expect(await earnedOf(memberId)).toBe(2);
  });

  it('a member removed since is left off the sale, with no stamp (A9)', async () => {
    const s = await armedShop('ofs-a9');
    const memberId = await memberIn(s);
    await asAdmin(
      sql`update public.members set erased_at = now(), email = null where id = ${memberId}::uuid`,
    );
    const sale = await answer(
      s,
      saleOf(s, { payload: { customer: { kind: 'member', memberId } } }),
    );
    expect(sale.flags).toEqual(['member_removed']);
    expect((await rowOf(sale.orderId)).member_id).toBeNull();
    expect(await earnedOf(memberId)).toBe(0);
  });

  it('a paused plan still takes the paid sale, noted plan_paused (A10, decision 15A)', async () => {
    const s = await armedShop('ofs-a10');
    await asAdmin(sql`
      update public.tenants set trial_ends_at = null,
        paid_until = (now() at time zone 'Asia/Manila')::date - 10
      where id = ${s.shopId}::uuid`);
    const sale = await answer(s, saleOf(s));
    expect(sale.flags).toEqual(['plan_paused']);
  });

  it('a turned-off phone is refused and writes nothing (A11)', async () => {
    const s = await armedShop('ofs-a11');
    await s.agent.post(`/owner/offline/devices/${s.deviceId}/revoke`).send({}).expect(200);
    const refused = await send(s, saleOf(s), 409);
    expect(refused).toMatchObject({ code: 'device_revoked' });
    expect(await ordersOf(s.shopId)).toBe(0);
  });

  it("another shop's sale or phone is Not found and writes nothing (A12)", async () => {
    const a = await armedShop('ofs-a12a');
    const b = await armedShop('ofs-a12b');
    // A's sale sent from B's login.
    const res = await b.agent.post('/owner/orders/offline').send(saleOf(a)).expect(404);
    expect(res.body).toMatchObject({ code: 'not_found' });
    // B's own sale naming A's phone.
    const mixed = saleOf(b);
    const withA = { ...mixed, deviceId: a.deviceId };
    await b.agent
      .post('/owner/orders/offline')
      .send({ ...withA, payloadHash: payloadHashOf(withA) })
      .expect(404);
    expect(await ordersOf(a.shopId)).toBe(0);
    expect(await ordersOf(b.shopId)).toBe(0);
  });

  it('help mode never sends a sale (A13)', async () => {
    const s = await armedShop('ofs-a13');
    const email = uniqueEmail('offline-sales-helper');
    const id = await makeAccount(email, 'Helper');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    const helper = await signedIn(app, email);
    await helper
      .post('/admin/support')
      .send({ shopId: s.shopId, reason: 'fix_problem' })
      .expect(201);
    helper.set('x-help-shop', s.shopId);
    const res = await helper.post('/owner/orders/offline').send(saleOf(s)).expect(403);
    expect(res.body).toMatchObject({ code: 'support_locked' });
    await helper.post('/admin/support/end').send({}).expect(200);
    expect(await ordersOf(s.shopId)).toBe(0);
  });

  it('refuses what a phone never sends: not walk-in, not cash, a prize, an unknown version (A14)', async () => {
    const s = await armedShop('ofs-a14');
    const bad = [
      saleOf(s, { payload: { type: 'pickup' } }),
      saleOf(s, { payload: { paymentMethod: 'gcash' } }),
      saleOf(s, { payload: { useReward: true } }),
    ];
    for (const sale of bad) {
      const res = await s.agent.post('/owner/orders/offline').send(sale);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('invalid_input');
    }
    const unknown = await s.agent.post('/owner/orders/offline').send({ ...saleOf(s), v: 2 });
    expect(unknown.status).toBeGreaterThanOrEqual(400);
    expect(unknown.status).toBeLessThan(500);
    expect(unknown.body.code).toBe('invalid_input');
    expect(await ordersOf(s.shopId)).toBe(0);
  });

  it("a clock 2 days ahead or going back is not trusted: receive time or the phone's last sale, noted (A15)", async () => {
    const s = await armedShop('ofs-a15');
    const before = Date.now();
    const ahead = await answer(s, saleOf(s, { createdAt: new Date(before + 2 * DAY) }));
    expect(ahead.flags).toEqual(['time_adjusted']);
    const placed = new Date((await rowOf(ahead.orderId)).placed_at).getTime();
    expect(placed).toBeGreaterThanOrEqual(before - 1000);
    expect(placed).toBeLessThanOrEqual(Date.now() + 1000);
    // The next sale says it happened an hour before the last one: it gets the last one's time.
    const back = await answer(s, saleOf(s, { createdAt: new Date(placed - 60 * 60 * 1000) }));
    expect(back.flags).toEqual(['time_adjusted']);
    expect(new Date((await rowOf(back.orderId)).placed_at).getTime()).toBe(placed);
  });

  it('a sale over the ₱5,000 cap is accepted and noted over_cap (A16)', async () => {
    const s = await armedShop('ofs-a16');
    const big = await answer(
      s,
      saleOf(s, {
        payload: {
          lines: [{ itemId: s.itemId, variantId: s.variantId, optionIds: [], qty: 34, note: '' }],
        },
      }),
    );
    expect(big.flags).toEqual(['over_cap']);
    expect((await rowOf(big.orderId)).total).toBe(510000);
  });

  it('Delete archives an item while offline sales are on, so a phone can still sell it (decision 13A)', async () => {
    const s = await armedShop('ofs-delete');
    await s.agent.delete(`/owner/items/${s.itemId}`).expect(200);
    const kept = await asAdmin(sql`select status from public.items where id = ${s.itemId}::uuid`);
    expect(kept.rows).toEqual([{ status: 'archived' }]);
    const sold = await answer(s, saleOf(s));
    expect(sold.flags).toEqual(['item_changed']);
    expect((await rowOf(sold.orderId)).total).toBe(15000);
  });

  it('answers 429 with Retry-After past 240 sends a minute (A17)', async () => {
    const s = await armedShop('ofs-a17');
    let blocked: { status: number; headers: Record<string, string> } | null = null;
    for (let i = 0; i < 245 && !blocked; i++) {
      const res = await s.agent.post('/owner/orders/offline').send({});
      if (res.status === 429) blocked = res;
    }
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers['retry-after'])).toBeGreaterThan(0);
  });
});
