import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  ItemDraftSchema,
  OwnerItemSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  OwnerSettingsSchema,
  PaymentSchema,
  StarterPinSchema,
  SupportSessionSchema,
  type OwnerOrder,
  type OwnerOrderPayload,
  type StampCardSettings,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ActivityJobs } from '../../src/activity/activity-jobs.js';
import { Db } from '../../src/db/db.service.js';
import {
  admin,
  integrationApp,
  liveShop,
  makeAccount,
  nextPhone,
  phone,
  putOnPro,
  signedIn,
  uniqueEmail,
  WEBP,
} from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;

const CARD: StampCardSettings = {
  status: 'on',
  rule: { minOrderTotal: 0, stampsNeeded: 4, welcomeStamps: 0, maxEarned: 1, period: 'day' },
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

describe('payments and activity (T226)', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);

  const proShop = async (name: string, options: { gcash?: boolean } = {}): Promise<Shop> => {
    const shop = await liveShop(app, name, options);
    await putOnPro(app, shop.shopId);
    return shop;
  };

  const payload = (shop: Shop, qty = 1, over: Partial<OwnerOrderPayload> = {}) => ({
    type: 'pickup',
    scheduledAt: null,
    lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
    customer: { kind: 'guest', name: 'Ana', phone: nextPhone() },
    delivery: null,
    deliveryFee: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    override: false,
    ...over,
  });

  const newOrder = async (
    shop: Shop,
    qty = 1,
    pay: object = { kind: 'unpaid', amount: null },
    over: Partial<OwnerOrderPayload> = {},
  ): Promise<string> =>
    OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: payload(shop, qty, over),
            pay,
            handedOver: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    ).orderId;

  const order = async (shop: Shop, id: string): Promise<OwnerOrder> =>
    OwnerOrderSchema.parse((await shop.agent.get(`/owner/orders/${id}`).expect(200)).body);
  const edit = async (shop: Shop, id: string, qty: number) => {
    const { version } = await order(shop, id);
    await shop.agent
      .put(`/owner/orders/${id}`)
      .send({ payload: payload(shop, qty), version })
      .expect(200);
  };
  const said = (o: OwnerOrder) =>
    o.payments.map((p) => `${p.kind} ${p.method} ${p.amount}${p.cause ? ` ${p.cause}` : ''}`);
  const activity = async (shop: Shop, query: Record<string, string> = {}) =>
    ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity').query(query).expect(200)).body,
    );

  /** No order in the whole test database may say another amount than its rows. */
  const differences = () =>
    asAdmin(async () => {
      const result = await db.tx.execute(
        sql`select count(*)::integer as n from private.order_payment_differences('-infinity')`,
      );
      return z.array(z.object({ n: z.number() })).parse(result.rows)[0]?.n;
    });

  it('keeps every amount of an order as its own row, and one tap sent twice counts once', async () => {
    const shop = await proShop('act-pay');
    const id = await newOrder(shop, 2, { kind: 'part', amount: 10000 });
    expect(said(await order(shop, id))).toEqual(['payment cash 10000']);

    // The answer got lost on a bad connection, so the phone sends the same tap again.
    const key = randomUUID();
    const pay = () =>
      shop.agent
        .post(`/owner/orders/${id}/payments`)
        .set('Idempotency-Key', key)
        .send({ method: 'cash', amount: 5000 })
        .expect(200);
    const first = PaymentSchema.parse((await pay()).body);
    const again = PaymentSchema.parse((await pay()).body);
    expect(again).toEqual(first);
    expect(first.paidAmount).toBe(15000);

    await shop.agent.post(`/owner/orders/${id}/payments`).send({ method: 'cash' }).expect(200);
    const paid = await order(shop, id);
    expect(said(paid)).toEqual(['payment cash 10000', 'payment cash 5000', 'payment cash 15000']);
    expect(paid.payments.every((p) => p.by?.kind === 'owner')).toBe(true);

    // Two items become one: the change is owed, then handed back, then a retry finds nothing left.
    await edit(shop, id, 1);
    await shop.agent.post(`/owner/orders/${id}/payments/give-back`).send({}).expect(200);
    await shop.agent.post(`/owner/orders/${id}/payments/give-back`).send({}).expect(422);
    const exact = await order(shop, id);
    expect(exact).toMatchObject({ paymentStatus: 'paid', paidAmount: 15000 });
    expect(said(exact).at(-1)).toBe('give_back cash 15000 smaller_order');
    expect(await differences()).toBe(0);
  });

  it('a cancelled order gives back everything, also change that was still owed', async () => {
    const shop = await proShop('act-cancel');
    const id = await newOrder(shop, 2, { kind: 'paid', amount: null });
    await edit(shop, id, 1);
    // Paid 300, the order is 150 now, nobody handed the change back yet.
    await shop.agent.post(`/owner/orders/${id}/cancel`).send({ reason: 'No stock' }).expect(200);
    const gone = await order(shop, id);
    expect(gone).toMatchObject({ paymentStatus: 'refunded', refund: { amount: 30000 } });
    expect(said(gone)).toEqual(['payment cash 30000', 'give_back cash 30000 cancelled']);
    expect(await differences()).toBe(0);

    const page = await activity(shop);
    expect(page.lines.map((l) => l.kind)).toEqual(['cancelled', 'order_changed']);
    expect(page.lines[0]).toMatchObject({ amount: 30000, note: 'No stock', by: { kind: 'owner' } });
    expect(page.lines[1]).toMatchObject({ before: 30000, after: 15000 });
    const today = ActivityTodaySchema.parse(
      (await shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    expect(today).toEqual({
      cashOut: 0,
      cashOutTimes: 0,
      discounts: 0,
      discountsTimes: 0,
      gaveBack: 0,
      gaveBackTimes: 0,
      cancelled: 30000,
      cancelledTimes: 1,
      stampsByHand: 0,
      people: [{ by: { kind: 'owner' }, out: 30000, outTimes: 1, stamps: 0 }],
    });
  });

  it('GCash keeps its photo and account, and the money goes back the way it came', async () => {
    const shop = await proShop('act-gcash', { gcash: true });
    const settings = OwnerSettingsSchema.parse(
      (await shop.agent.get('/owner/settings').expect(200)).body,
    );
    const gcash = settings.payments.payments.find((p) => p.method === 'gcash');
    const placed = z.object({ orderId: z.string(), token: z.string() }).parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/orders`)
          .send({
            type: 'pickup',
            scheduledAt: null,
            lines: [
              { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' },
            ],
            customer: { name: 'Ben', phone: nextPhone(), email: null },
            delivery: null,
            paymentMethod: 'gcash',
            paymentAccountId: gcash?.id ?? null,
            note: null,
            useReward: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    const sendPhoto = async (referenceNo: string) => {
      const room = z
        .object({ uploadUrl: z.string(), path: z.string() })
        .parse(
          (
            await phone(app)
              .post(`/s/${shop.slug}/o/${placed.token}/proof-upload`)
              .send({})
              .expect(200)
          ).body,
        );
      await fetch(room.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: WEBP,
      });
      await phone(app)
        .post(`/s/${shop.slug}/o/${placed.token}/proof`)
        .send({ method: 'gcash', referenceNo, path: room.path })
        .expect(200);
    };
    const review = (body: object) =>
      shop.agent.post(`/owner/payments/${placed.orderId}/review`).send(body).expect(200);
    await sendPhoto('900100200');
    await review({ approve: false, rejectReason: 'Too dark' });
    await sendPhoto('900100201');
    await review({ approve: true });

    // A second item, paid in cash at the counter.
    const { version } = await order(shop, placed.orderId);
    await shop.agent
      .put(`/owner/orders/${placed.orderId}`)
      .send({ payload: payload(shop, 2, { paymentMethod: 'gcash' }), version })
      .expect(200);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/payments`)
      .send({ method: 'cash' })
      .expect(200);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/cancel`)
      .send({ reason: 'Closed early' })
      .expect(200);

    const gone = await order(shop, placed.orderId);
    expect(said(gone).toSorted()).toEqual([
      'give_back cash 15000 cancelled',
      'give_back gcash 15000 cancelled',
      'payment cash 15000',
      'payment gcash 15000',
    ]);
    expect(gone.payments.find((p) => p.method === 'gcash' && p.kind === 'payment')?.photo).toBe(
      true,
    );
    const rows = await asAdmin(async () => {
      const result = await db.tx.execute(sql`
        select method, account_id from public.order_payments where order_id = ${placed.orderId}::uuid`);
      return z
        .array(z.object({ method: z.string(), account_id: z.string().nullable() }))
        .parse(result.rows);
    });
    for (const row of rows) expect(row.account_id).toBe(row.method === 'gcash' ? gcash?.id : null);
    expect(await differences()).toBe(0);

    const page = await activity(shop, { group: 'orders' });
    expect(page.lines.map((l) => l.kind)).toEqual([
      'cancelled',
      'order_changed',
      'photo_approved',
      'photo_refused',
    ]);
    expect(page.lines[2]).toMatchObject({ amount: 15000 });
    expect(page.lines[3]).toMatchObject({ note: 'Too dark' });
  });

  it('writes down prices, sold out, accounts, members and stamps; pages never skip or repeat a line', async () => {
    const shop = await proShop('act-list', { gcash: true });
    const [item] = z
      .array(OwnerItemSchema)
      .parse((await shop.agent.get('/owner/items').expect(200)).body);
    if (!item) throw new Error('no item');
    const draft = ItemDraftSchema.parse(item);
    const save = (basePrice: number) =>
      shop.agent
        .put(`/owner/items/${shop.itemId}`)
        .send({ ...draft, basePrice })
        .expect(200);
    await save(16500);
    // Saved again with nothing new: no line.
    await save(16500);
    const sold = (availability: string) =>
      shop.agent
        .patch(`/owner/variants/${shop.variantId}`)
        .send({ availability, soldOutUntil: null })
        .expect(200);
    await sold('sold_out');
    await sold('available');

    const settings = OwnerSettingsSchema.parse(
      (await shop.agent.get('/owner/settings').expect(200)).body,
    );
    const payments = settings.payments.payments.map((p) =>
      p.method === 'gcash' ? { ...p, accountNumber: '0917 555 4821' } : p,
    );
    await shop.agent
      .put('/owner/settings/payments')
      .send({ ...settings.payments, payments })
      .expect(200);

    // Three stamps from the old paper card, the fourth by hand, then the prize handed over at the counter.
    await shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    const member = StarterPinSchema.parse(
      (
        await shop.agent
          .post('/owner/members')
          .send({
            name: 'Carla',
            phone: nextPhone(),
            email: null,
            stamps: 3,
            agreed: true,
            sharedPhoneOk: false,
          })
          .expect(200)
      ).body,
    );
    await shop.agent
      .post(`/owner/members/${member.member.id}/adjust`)
      .send({ delta: 1, reason: 'goodwill', note: 'Waited long' })
      .expect(200);
    await shop.agent
      .post(`/owner/members/${member.member.id}/use-reward`)
      .send({ clientKey: randomUUID(), confirmRecent: false })
      .expect(200);

    const all = await activity(shop);
    expect(all.next).toBeNull();
    expect(all.lines.map((l) => l.kind)).toEqual([
      'prize_given',
      'stamps',
      'stamps',
      'member_changed',
      'account_changed',
      'item_back',
      'item_sold_out',
      'price_changed',
    ]);
    expect(all.lines[1]).toMatchObject({ count: 1, reason: 'goodwill', note: 'Waited long' });
    expect(all.lines[2]).toMatchObject({ count: 3, member: { name: 'Carla' } });
    expect(all.lines[3]).toMatchObject({ member: { name: 'Carla' }, what: 'added', count: 1 });
    expect(all.lines[4]).toMatchObject({ subject: 'GCash ending 4821' });
    expect(all.lines[7]).toMatchObject({ subject: 'Smash burger', before: 15000, after: 16500 });

    // Ninety lines of one moment and more: read to the end, page by page.
    await asAdmin(async () => {
      await db.tx.execute(sql`
        insert into public.shop_log (tenant_id, at, by, action, subject)
        select ${shop.shopId}::uuid, case when n <= 90 then now() else now() - make_interval(mins => n) end,
          'support', 'item_back', 'Item ' || n from generate_series(1, 130) n`);
    });
    const ids: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page: z.infer<typeof ActivityPageSchema> = await activity(
        shop,
        cursor === null ? {} : { cursor },
      );
      ids.push(...page.lines.map((l) => l.id));
      cursor = page.next;
      pages++;
    } while (cursor !== null && pages < 10);
    expect(pages).toBe(4);
    expect(ids).toHaveLength(138);
    expect(new Set(ids).size).toBe(138);
    await shop.agent.get('/owner/activity').query({ cursor: 'abc' }).expect(400);
    await shop.agent.get('/owner/activity').query({ group: 'secrets' }).expect(400);
  });

  it('is part of Pro, only shows the own shop, and names our support', async () => {
    const starter = await liveShop(app, 'act-starter');
    const locked = await starter.agent.get('/owner/activity').expect(403);
    expect(locked.body).toMatchObject({ code: 'plan_needed' });
    await starter.agent.get('/owner/activity/today').expect(403);
    expect((await starter.agent.get('/owner/shop').expect(200)).body.shop.plan).toBe('starter');
    await phone(app).get('/owner/activity').expect(401);
    // The money of a Starter shop is kept too, ready for the day it moves up.
    const id = await newOrder(starter, 1, { kind: 'paid', amount: null });
    expect(said(await order(starter, id))).toEqual(['payment cash 15000']);

    const shop = await proShop('act-mine');
    // The login says it, so the menu shows Team at once.
    expect((await shop.agent.get('/owner/shop').expect(200)).body.shop.plan).toBe('pro');
    const theirs = await newOrder(shop, 1, { kind: 'paid', amount: null });
    const email = uniqueEmail('founder');
    const adminId = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(adminId, { app_metadata: { platform_admin: true } });
    const founder = await signedIn(app, email);
    SupportSessionSchema.parse(
      (
        await founder
          .post('/admin/support')
          .send({ shopId: shop.shopId, reason: 'fix_problem' })
          .expect(201)
      ).body,
    );
    founder.set('x-help-shop', shop.shopId);
    await founder.post(`/owner/orders/${theirs}/cancel`).send({ reason: 'Asked us' }).expect(200);
    const page = await activity(shop);
    expect(page.lines).toHaveLength(1);
    expect(page.lines[0]).toMatchObject({ kind: 'cancelled', by: { kind: 'support' } });

    const other = await proShop('act-other');
    expect((await activity(other)).lines).toEqual([]);
    await other.agent.get(`/owner/orders/${theirs}`).expect(404);
  });

  it('the nightly check copies money without a row, and finds what does not add up', async () => {
    const shop = await proShop('act-night');
    const id = await newOrder(shop);
    // What an older copy of the API does while a new one goes live: the order, no row.
    await asAdmin(async () => {
      await db.tx.execute(
        sql`update public.orders set paid_amount = total, payment_status = 'paid' where id = ${id}::uuid`,
      );
    });
    const jobs = app.get(ActivityJobs);
    expect(await jobs.checkPayments()).toEqual({ copied: 1, different: 0 });
    expect(await jobs.checkPayments()).toEqual({ copied: 0, different: 0 });
    const healed = await order(shop, id);
    expect(healed.payments[0]).toMatchObject({ amount: 15000, by: null });

    // More rows than the order says is a bug nobody may hide.
    await asAdmin(async () => {
      await db.tx.execute(sql`
        insert into public.order_payments (tenant_id, order_id, kind, method, amount, by)
        values (${shop.shopId}::uuid, ${id}::uuid, 'payment', 'cash', 500, 'support')`);
    });
    expect(await jobs.checkPayments()).toEqual({ copied: 0, different: 1 });
    await asAdmin(async () => {
      await db.tx.execute(sql`delete from public.tenants where id = ${shop.shopId}::uuid`);
    });
    expect(await differences()).toBe(0);
  });
});
