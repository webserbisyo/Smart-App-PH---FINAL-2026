import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  FirstPinSchema,
  OwnerOrderCreatedSchema,
  PublicShopSchema,
  QuoteSchema,
  StockBookSchema,
  type PersonInput,
  type StockBook,
} from '@smartapp/core';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityJobs } from '../../src/activity/activity-jobs.js';
import { OrderSteps } from '../../src/orders/order-steps.service.js';
import { Db } from '../../src/db/db.service.js';
import { integrationApp, liveShop, nextPhone, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;

describe('stock counts (T235)', () => {
  let app: NestExpressApplication;
  let postgres: pg.Client;

  beforeAll(async () => {
    app = await integrationApp();
    postgres = new pg.Client({ connectionString: process.env['DATABASE_URL'] });
    await postgres.connect();
  });
  afterAll(async () => {
    await postgres.end();
    await app.close();
  });

  const proShop = async (name: string) => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    return shop;
  };
  const helper = async (shop: Shop, name: string, role: PersonInput['role']) => {
    const first = FirstPinSchema.parse(
      (
        await shop.agent
          .post('/owner/team')
          .send({ name, role, avatar: { kind: 'initials', theme: 'sky' } })
          .expect(201)
      ).body,
    );
    const agent = await signedIn(app, shop.email);
    await agent.post('/owner/team/devices').send({ name }).expect(201);
    await agent.post('/staff/login').send({ staffId: first.person.id, pin: first.pin }).expect(200);
    await agent.post('/staff/pin').send({ pin: '4821' }).expect(200);
    return agent;
  };

  const book = async (shop: Shop) =>
    StockBookSchema.parse((await shop.agent.get('/owner/stock').expect(200)).body);
  const only = (b: StockBook) => {
    const [size] = b.sizes;
    if (!size) throw new Error('nothing is counted');
    return size;
  };
  const count = async (shop: Shop, shelf: number, seen: number | null, agent = shop.agent) =>
    only(
      StockBookSchema.parse(
        (
          await agent
            .post('/owner/stock/count')
            .send({ lines: [{ variantId: shop.variantId, shelf, seen }] })
            .expect(200)
        ).body,
      ),
    );
  const lines = (shop: Shop, qty: number) => [
    { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' },
  ];
  const basket = (shop: Shop, qty: number) => ({
    type: 'pickup',
    scheduledAt: null,
    lines: lines(shop, qty),
    customer: { name: 'Ana Cruz', phone: nextPhone(), email: null },
    delivery: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
  });
  const order = (shop: Shop, qty: number, agent: Agent = phone(app)) =>
    agent.post(`/s/${shop.slug}/orders`).send({ ...basket(shop, qty), clientKey: randomUUID() });
  const sell = async (shop: Shop, qty: number, handedOver = false, agent = shop.agent) =>
    OwnerOrderCreatedSchema.parse(
      (
        await agent
          .post('/owner/orders')
          .send({
            payload: {
              ...basket(shop, qty),
              type: 'walk_in',
              customer: { kind: 'guest', name: '', phone: null },
              deliveryFee: null,
              override: false,
            },
            pay: { kind: 'paid', amount: null },
            handedOver,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
  const seenByCustomers = async (shop: Shop) => {
    const read = PublicShopSchema.parse((await phone(app).get(`/s/${shop.slug}`).expect(200)).body);
    return read.catalog.items.flatMap((i) => i.variants).find((v) => v.id === shop.variantId)?.left;
  };

  it('an order takes its items, a cancel gives them back, and customers read a number only when there are few', async () => {
    const shop = await proShop('stock-basics');
    expect((await book(shop)).sizes).toEqual([]);
    expect(await count(shop, 10, null)).toMatchObject({ left: 10, shelf: 10, full: 10, perDay: 0 });
    expect(await seenByCustomers(shop)).toBeUndefined();

    const placed = await order(shop, 6).expect(200);
    expect(only(await book(shop))).toMatchObject({ left: 4, shelf: 10 });
    expect(await seenByCustomers(shop)).toBe(4);

    // Two lines of the same size count together, and the answer says how many there are.
    const two = {
      ...basket(shop, 3),
      lines: [...lines(shop, 3), { ...lines(shop, 2)[0], note: 'Less ice' }],
    };
    const q = QuoteSchema.parse(
      (await phone(app).post(`/s/${shop.slug}/quote`).send(two).expect(200)).body,
    );
    expect(q.lines.map((l) => l.problems)).toEqual([
      [{ code: 'few_left', groupId: null, groupName: null, left: 4 }],
      [{ code: 'few_left', groupId: null, groupName: null, left: 4 }],
    ]);
    const refused = await order(shop, 5).expect(409);
    expect(refused.body).toMatchObject({ code: 'few_left' });

    await shop.agent
      .post(`/owner/orders/${placed.body.orderId}/cancel`)
      .send({ reason: 'Changed their mind' })
      .expect(200);
    expect(only(await book(shop))).toMatchObject({ left: 10, shelf: 10 });
  });

  it('two phones after the last one: one gets it, the other hears there are not that many', async () => {
    const shop = await proShop('stock-race');
    await count(shop, 1, null);
    const answers = await Promise.all([1, 2, 3].map(() => order(shop, 1)));
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409, 409]);
    expect(
      answers
        .filter((a) => a.status === 409)
        .every((a) => ['few_left', 'out_of_stock'].includes(a.body.code)),
    ).toBe(true);
    expect(only(await book(shop)).left).toBe(0);
    // None of the refused one was kept, its order number neither.
    const { rows } = await postgres.query(
      'select order_no from public.orders where tenant_id = $1',
      [shop.shopId],
    );
    expect(rows).toEqual([{ order_no: 1 }]);
    expect((await order(shop, 1).expect(409)).body.code).toBe('out_of_stock');
  });

  it('the counter sells what a person sees on the shelf, past the count too', async () => {
    const shop = await proShop('stock-counter');
    await count(shop, 2, null);
    const jen = await helper(shop, 'Jen Flores', 'cashier');
    await sell(shop, 3, true, jen);
    expect(only(await book(shop))).toMatchObject({ left: -1, shelf: -1 });
    expect(await seenByCustomers(shop)).toBe(0);
    // Ten came to a shelf that had none.
    const added = StockBookSchema.parse(
      (
        await shop.agent
          .post('/owner/stock/add')
          .send({ variantId: shop.variantId, qty: 10 })
          .expect(200)
      ).body,
    );
    expect(only(added)).toMatchObject({ left: 10, shelf: 10, full: 10 });
  });

  it('an edit takes or gives back only the difference', async () => {
    const shop = await proShop('stock-edit');
    await count(shop, 10, null);
    const made = await sell(shop, 2);
    const edit = (version: number, qty: number) =>
      shop.agent
        .put(`/owner/orders/${made.orderId}`)
        .send({
          version,
          payload: {
            ...basket(shop, qty),
            type: 'walk_in',
            customer: { kind: 'guest', name: '', phone: null },
            deliveryFee: null,
            override: false,
          },
        })
        .expect(200);
    const detail = await shop.agent.get(`/owner/orders/${made.orderId}`).expect(200);
    await edit(detail.body.version, 5);
    expect(only(await book(shop)).left).toBe(5);
    await edit(detail.body.version + 1, 1);
    expect(only(await book(shop)).left).toBe(9);
  });

  it('a cancelled order can say its items are used up', async () => {
    const shop = await proShop('stock-gone');
    await count(shop, 10, null);
    const a = await sell(shop, 2);
    await shop.agent
      .post(`/owner/orders/${a.orderId}/advance`)
      .send({ toStatus: 'ready' })
      .expect(200);
    await shop.agent
      .post(`/owner/orders/${a.orderId}/cancel`)
      .send({ reason: 'Never came', itemsGone: true })
      .expect(200);
    expect(only(await book(shop))).toMatchObject({ left: 8, shelf: 8 });
  });

  it('an order that expires gives its items back', async () => {
    const shop = await proShop('stock-expiry');
    await count(shop, 5, null);
    const placed = await phone(app)
      .post(`/s/${shop.slug}/orders`)
      .send({
        ...basket(shop, 2),
        paymentMethod: 'gcash',
        clientKey: randomUUID(),
      })
      .expect(200);
    expect(only(await book(shop)).left).toBe(3);
    await postgres.query(
      `update public.orders set pay_by = now() - interval '1 minute' where id = $1`,
      [placed.body.orderId],
    );
    const db = app.get(Db);
    await db.run({ userId: null, shopId: shop.shopId, role: 'admin' }, () =>
      app.get(OrderSteps).expire(placed.body.orderId),
    );
    expect(only(await book(shop)).left).toBe(5);
  });

  it('a count is refused when something sold since the person looked', async () => {
    const shop = await proShop('stock-count');
    await count(shop, 10, null);
    await sell(shop, 1, true);
    const late = await shop.agent
      .post('/owner/stock/count')
      .send({ lines: [{ variantId: shop.variantId, shelf: 10, seen: 10 }] })
      .expect(409);
    expect(late.body.code).toBe('count_changed');
    // 9 should be there and 7 are: Activity says 2 are missing.
    const grace = await helper(shop, 'Grace Lim', 'manager');
    await count(shop, 7, 9, grace);
    const page = ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity?group=menu').expect(200)).body,
    );
    expect(page.lines).toMatchObject([
      {
        kind: 'stock_counted',
        count: 1,
        missing: 2,
        extra: 0,
        by: { person: { name: 'Grace Lim' } },
      },
      { kind: 'stock_started', count: 1, missing: 0, extra: 0 },
    ]);
  });

  it('is for the owner and managers of a Pro shop, and only their own sizes', async () => {
    const shop = await proShop('stock-wall');
    const other = await proShop('stock-wall-two');
    const jen = await helper(shop, 'Jen Flores', 'cashier');
    await jen.get('/owner/stock').expect(403);
    await shop.agent
      .post('/owner/stock/count')
      .send({ lines: [{ variantId: other.variantId, shelf: 3, seen: null }] })
      .expect(404);
    await shop.agent
      .post('/owner/stock/add')
      .send({ variantId: shop.variantId, qty: 3 })
      .expect(409);
    const starter = await liveShop(app, 'stock-starter');
    expect((await starter.agent.get('/owner/stock').expect(403)).body.code).toBe('plan_needed');
  });

  it('nothing is counted while the shop is on Starter, and it sells as before', async () => {
    const shop = await proShop('stock-leaves');
    await count(shop, 1, null);
    await postgres.query(`update public.tenants set plan_tier = 'starter' where id = $1`, [
      shop.shopId,
    ]);
    expect(await seenByCustomers(shop)).toBeUndefined();
    await order(shop, 4).expect(200);
    await postgres.query(`update public.tenants set plan_tier = 'pro' where id = $1`, [
      shop.shopId,
    ]);
    expect((await book(shop)).sizes).toEqual([]);
    // Counted again: that order still takes 4 from the shelf.
    expect(await count(shop, 10, null)).toMatchObject({ left: 6, shelf: 10 });
    const stopped = StockBookSchema.parse(
      (
        await shop.agent
          .post('/owner/stock/stop')
          .send({ variantIds: [shop.variantId] })
          .expect(200)
      ).body,
    );
    expect(stopped.sizes).toEqual([]);
  });

  it('the nightly check finds every count equal to its moves', async () => {
    expect(await app.get(ActivityJobs).checkStock()).toEqual({ different: 0 });
  });
});
