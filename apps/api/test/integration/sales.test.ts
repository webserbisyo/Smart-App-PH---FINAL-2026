import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  FirstPinSchema,
  HomePeriodDataSchema,
  HomeSummarySchema,
  ItemCostSchema,
  ItemDraftSchema,
  KitchenBoardSchema,
  manilaDate,
  OwnerItemSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  returnAmount,
  SalesDataSchema,
  SalesExportSchema,
  SalesWeekSchema,
  type OwnerOrderPayload,
  type PersonInput,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import { integrationApp, liveShop, nextPhone, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;

const PlacedSchema = z.object({ orderId: z.string() });
const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;

// The item of every shop here sells for 150 pesos.
describe('the Sales page (T233)', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });
  afterAll(async () => {
    await app.close();
  });

  const pro = async (name: string): Promise<Shop> => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    return shop;
  };
  const enter = async (shop: Shop, name: string, role: PersonInput['role'], pin: string) => {
    const input: PersonInput = { name, role, avatar: { kind: 'initials', theme: 'sky' } };
    const first = FirstPinSchema.parse(
      (await shop.agent.post('/owner/team').send(input).expect(201)).body,
    );
    const agent = await signedIn(app, shop.email);
    await agent.post('/owner/team/devices').send({ name }).expect(201);
    await agent.post('/staff/login').send({ staffId: first.person.id, pin: first.pin }).expect(200);
    await agent.post('/staff/pin').send({ pin }).expect(200);
    return { agent, id: first.person.id };
  };
  const sell = async (
    shop: Shop,
    agent: Agent,
    qty: number,
    over: Partial<OwnerOrderPayload> = {},
    handedOver = true,
  ): Promise<string> => {
    const payload = {
      type: 'walk_in',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
      customer: { kind: 'guest', name: 'Bea Secret', phone: nextPhone() },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      ...over,
    };
    const made = await agent.post('/owner/orders').send({
      payload,
      pay: { kind: 'paid', amount: null },
      handedOver,
      clientKey: randomUUID(),
    });
    expect(made.status).toBe(200);
    return OwnerOrderCreatedSchema.parse(made.body).orderId;
  };
  const fromApp = async (shop: Shop, qty: number): Promise<string> =>
    PlacedSchema.parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/orders`)
          .send({
            type: 'pickup',
            scheduledAt: null,
            lines: [
              { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' },
            ],
            customer: { name: 'Ana Secret', phone: nextPhone(), email: null },
            delivery: null,
            paymentMethod: 'cash',
            paymentAccountId: null,
            note: null,
            useReward: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    ).orderId;
  /** One of an order's burgers comes back; answers how much money went with it. */
  const giveBack = async (shop: Shop, orderId: string): Promise<number> => {
    const order = OwnerOrderSchema.parse(
      (await shop.agent.get(`/owner/orders/${orderId}`).expect(200)).body,
    );
    const picks = [{ lineId: order.lines[0]?.id ?? '', qty: 1 }];
    const back = new Map(order.lines.map((l) => [l.id, l.back]));
    const amount = returnAmount(order.lines, order.totals.discount, back, picks) ?? 0;
    await shop.agent
      .post(`/owner/orders/${orderId}/returns`)
      .send({ picks, amount, why: 'wrong', method: 'cash' })
      .expect(200);
    return amount;
  };
  const today = () => manilaDate(new Date());
  const page = async (agent: Agent, from = today(), to = today()) =>
    SalesDataSchema.parse((await agent.get('/owner/sales').query({ from, to }).expect(200)).body);
  const saveCost = (agent: Agent, variantId: string, cost: number | null) =>
    agent.put('/owner/sales/costs').send({ costs: [{ variantId, cost }] });

  it('a day counted by hand: the same total as Home, who took it, and what is left', async () => {
    const shop = await pro('sales-day');
    const jen = await enter(shop, 'Jen Flores', 'cashier', '4821');
    const carlo = await enter(shop, 'Carlo Reyes', 'kitchen', '7305');
    await saveCost(shop.agent, shop.variantId, 6000).expect(200);

    // Jen: 4 burgers with ₱50 off = 550.
    const first = await sell(shop, jen.agent, 4, {
      discount: { kind: 'pesos', amount: 5000, why: 'suki', askId: null },
    });
    // The owner at the counter: 1 burger = 150.
    await sell(shop, shop.agent, 1);
    // The app: 2 burgers = 300, made by Carlo.
    const third = await fromApp(shop, 2);
    for (const to of ['preparing', 'ready'])
      await carlo.agent.post(`/owner/board/orders/${third}/step`).send({ to }).expect(200);
    KitchenBoardSchema.parse((await carlo.agent.get('/owner/board').expect(200)).body);

    const before = await page(shop.agent);
    expect(before.path).toEqual({
      menu: 105_000,
      discounts: 5000,
      givenBack: 0,
      delivery: 0,
      sales: 100_000,
      cost: 42_000,
      left: 58_000,
    });

    const back = await giveBack(shop, first);

    const data = await page(shop.agent);
    // The burger that came back was made all the same: its cost stays.
    expect(data.path).toEqual({
      menu: 105_000,
      discounts: 5000,
      givenBack: back,
      delivery: 0,
      sales: 100_000 - back,
      cost: 42_000,
      left: 58_000 - back,
    });
    const sum = 100_000 - back;
    expect(data.numbers).toMatchObject({ sales: sum, orders: 3 });
    expect(data.money.sales).toBe(sum);
    expect(data.slots.reduce((n, s) => n + s.sales, 0)).toBe(sum);
    expect(data.sellers.reduce((n, s) => n + s.sales, 0)).toBe(sum);
    expect(data.items[0]).toMatchObject({ qty: 6, price: 15000, cost: 6000, size: null });
    expect(data.costs).toEqual({ known: 100, missing: 0 });
    expect(
      data.sellers.map((s) =>
        s.who.kind === 'person' ? [s.who.face.role, s.who.face.name, s.orders] : ['app', s.orders],
      ),
    ).toEqual([
      ['cashier', 'Jen Flores', 1],
      ['owner', 'Test Owner', 1],
      ['app', 1],
    ]);
    expect(data.makers).toMatchObject([{ face: { id: carlo.id }, orders: 1 }]);

    // Home says the same.
    const home = HomeSummarySchema.parse((await shop.agent.get('/owner/home').expect(200)).body);
    expect(home.today).toMatchObject({ sales: sum, orders: 3 });
    const period = HomePeriodDataSchema.parse(
      (await shop.agent.get(`/owner/home/period?from=${today()}&to=${today()}`).expect(200)).body,
    );
    expect(period.money).toEqual(data.money);
  });

  it('keeps the cost of the moment, and uses today’s for sales before it was typed', async () => {
    const shop = await pro('sales-cost');
    await sell(shop, shop.agent, 1);
    // No cost typed: no number, never a wrong one.
    expect((await page(shop.agent)).numbers.left).toBeNull();
    await saveCost(shop.agent, shop.variantId, 5000).expect(200);
    await sell(shop, shop.agent, 1);
    expect((await page(shop.agent)).path.cost).toBe(10_000);
    // Dearer flour changes the sale before the first cost (it kept none) and the next one, not the one in between.
    await saveCost(shop.agent, shop.variantId, 7000).expect(200);
    await sell(shop, shop.agent, 1);
    expect((await page(shop.agent)).path).toMatchObject({ sales: 45_000, cost: 19_000 });
    await saveCost(shop.agent, shop.variantId, null).expect(200);
    const list = z
      .array(ItemCostSchema)
      .parse((await shop.agent.get('/owner/sales/costs').expect(200)).body);
    expect(list).toMatchObject([
      { name: 'Smash burger', active: true, sizes: [{ label: null, price: 15000, cost: null }] },
    ]);
  });

  it('saving the item again, with another price too, keeps what it costs', async () => {
    const shop = await pro('sales-edit');
    await saveCost(shop.agent, shop.variantId, 6000).expect(200);
    const [item] = z
      .array(OwnerItemSchema)
      .parse((await shop.agent.get('/owner/items').expect(200)).body);
    if (!item) throw new Error('no item');
    // The menu itself never carries the cost.
    expect(JSON.stringify(item)).not.toContain('cost');
    await shop.agent
      .put(`/owner/items/${shop.itemId}`)
      .send({ ...ItemDraftSchema.parse(item), name: 'Smash burger XL', basePrice: 17_500 })
      .expect(200);
    const list = z
      .array(ItemCostSchema)
      .parse((await shop.agent.get('/owner/sales/costs').expect(200)).body);
    expect(list).toMatchObject([
      { name: 'Smash burger XL', sizes: [{ price: 17_500, cost: 6000 }] },
    ]);
  });

  it('costs and what is left are the owner’s alone', async () => {
    const shop = await pro('sales-who');
    const grace = await enter(shop, 'Grace Lim', 'manager', '7305');
    const jen = await enter(shop, 'Jen Flores', 'cashier', '4821');
    await saveCost(shop.agent, shop.variantId, 6123).expect(200);
    await sell(shop, jen.agent, 2);

    const seen = await grace.agent
      .get('/owner/sales')
      .query({ from: today(), to: today() })
      .expect(200);
    const data = SalesDataSchema.parse(seen.body);
    expect(data.numbers).toMatchObject({ sales: 30_000, left: null });
    expect(data.costs).toBeNull();
    expect(JSON.stringify(seen.body)).not.toContain('6123');
    await grace.agent.get('/owner/sales/week').expect(200);
    for (const agent of [grace.agent, jen.agent]) {
      await agent.get('/owner/sales/costs').expect(403);
      await saveCost(agent, shop.variantId, 1).expect(403);
      await agent.put('/owner/sales/goal').send({ goal: 5_000_000 }).expect(403);
      await agent.post('/owner/sales/export').send({ from: today(), to: today() }).expect(403);
    }
    await jen.agent.get('/owner/sales').query({ from: today(), to: today() }).expect(403);
    await jen.agent.get('/owner/sales/week').expect(403);

    // Nor in anything a customer or the menu's own pages get.
    for (const [agent, path] of [
      [phone(app), `/s/${shop.slug}`],
      [phone(app), `/s/${shop.slug}/catalog`],
      [shop.agent, '/owner/items'],
      [shop.agent, '/owner/shop'],
      [jen.agent, '/owner/items'],
    ] as const)
      expect(JSON.stringify((await agent.get(path)).body)).not.toContain('6123');
  });

  it('another shop’s size is Not found, and nothing of the list is saved', async () => {
    const a = await pro('sales-wall-a');
    const b = await pro('sales-wall-b');
    await a.agent
      .put('/owner/sales/costs')
      .send({
        costs: [
          { variantId: a.variantId, cost: 1000 },
          { variantId: b.variantId, cost: 1000 },
        ],
      })
      .expect(404);
    await saveCost(a.agent, 'not-an-id', 1000).expect(404);
    await saveCost(a.agent, a.variantId, -1).expect(400);
    for (const shop of [a, b]) {
      const list = z
        .array(ItemCostSchema)
        .parse((await shop.agent.get('/owner/sales/costs').expect(200)).body);
      expect(list[0]?.sizes[0]?.cost).toBeNull();
    }
    await sell(b, b.agent, 3);
    expect((await page(a.agent)).numbers.sales).toBe(0);
  });

  it('a Starter shop is told it needs Pro', async () => {
    const shop = await liveShop(app, 'sales-starter');
    for (const path of ['/owner/sales?from=2027-01-01&to=2027-01-02', '/owner/sales/week'])
      expect((await shop.agent.get(path).expect(403)).body.code).toBe('plan_needed');
    await shop.agent.get('/owner/sales').expect(403);
  });

  it('the week’s goal: suggested, set and taken back', async () => {
    const shop = await pro('sales-goal');
    const week = async () =>
      SalesWeekSchema.parse((await shop.agent.get('/owner/sales/week').expect(200)).body);
    expect(await week()).toMatchObject({ goal: null, suggested: 100_000 });
    const id = await sell(shop, shop.agent, 10);
    // The same day last week.
    await db.run(ADMIN, () =>
      db.tx.execute(
        sql`update public.orders set due_at = due_at - interval '7 days', start_by = start_by - interval '7 days',
          placed_at = placed_at - interval '7 days' where id = ${id}::uuid`,
      ),
    );
    // ₱1,500 x 1.08 = ₱1,620, up to ₱2,000.
    expect(await week()).toMatchObject({ goal: null, suggested: 200_000 });
    expect((await week()).days.reduce((n, d) => n + d.before, 0)).toBe(150_000);
    const saved = await shop.agent.put('/owner/sales/goal').send({ goal: 5_000_000 }).expect(200);
    expect(SalesWeekSchema.parse(saved.body).goal).toBe(5_000_000);
    expect((await week()).goal).toBe(5_000_000);
    await shop.agent.put('/owner/sales/goal').send({ goal: 0 }).expect(400);
    await shop.agent.put('/owner/sales/goal').send({ goal: null }).expect(200);
    expect((await week()).goal).toBeNull();
  });

  it('the bookkeeper’s Excel file: every sheet, pesos that add up, and no customer', async () => {
    const shop = await pro('sales-file');
    const jen = await enter(shop, 'Jen Flores', 'cashier', '4821');
    await jen.agent.post('/owner/drawer').send({ opening: 100_000 }).expect(200);
    await sell(shop, jen.agent, 2, {
      discount: { kind: 'pesos', amount: 5000, why: 'suki', askId: null },
    });
    await fromApp(shop, 1);
    const made = SalesExportSchema.parse(
      (
        await shop.agent
          .post('/owner/sales/export')
          .send({ from: addDays(today(), -2), to: today() })
          .expect(200)
      ).body,
    );
    expect(made.fileName).toMatch(/^sales-file.*\.xlsx$/);
    const answer = await fetch(made.url);
    expect(answer.ok).toBe(true);
    expect(answer.headers.get('content-disposition')).toContain('.xlsx');
    const files = unzipSync(new Uint8Array(await answer.arrayBuffer()));
    const read = (name: string) => strFromU8(files[name] ?? new Uint8Array());
    expect(read('xl/workbook.xml')).toMatch(/Days.*Orders.*Items.*Discounts.*Drawers/);
    const [days, orders, items, discounts, drawers] = [1, 2, 3, 4, 5].map((n) =>
      read(`xl/worksheets/sheet${n}.xml`),
    );
    // Three days and their total: 300 - 50 + 150 = 400.
    expect(days).toContain('<v>400</v>');
    expect(orders).toContain('Jen Flores');
    expect(orders).toContain('The app');
    expect(items).toContain('Smash burger');
    expect(discounts).toContain('Pesos off');
    expect(drawers).toContain('Still open');
    for (const name of Object.keys(files)) expect(read(name)).not.toContain('Secret');
  });

  it('reads a quarter and the quarter before it, 20,000 orders, fast enough', async () => {
    const shop = await pro('sales-speed');
    const first = await fromApp(shop, 1);
    await db.run(ADMIN, async () => {
      await db.tx.execute(sql`set local statement_timeout = '180s'`);
      await db.tx.execute(sql`
        with copies as (
          insert into public.orders
          select (jsonb_populate_record(null::public.orders, to_jsonb(o) || jsonb_build_object(
            'id', gen_random_uuid(),
            'token', md5(random()::text) || md5(g::text),
            'client_key', null,
            'order_no', 1000 + g,
            'placed_at', o.placed_at - make_interval(days => g % 180, hours => g % 9),
            'due_at', o.due_at - make_interval(days => g % 180, hours => g % 9),
            'start_by', o.start_by - make_interval(days => g % 180, hours => g % 9),
            'business_date', o.business_date - (g % 180),
            'status', 'completed'))).*
          from public.orders o, generate_series(1, 20000) g
          where o.id = ${first}::uuid
          returning id, tenant_id
        ), lines as (
          insert into public.order_lines
          select (jsonb_populate_record(null::public.order_lines, to_jsonb(l) || jsonb_build_object(
            'id', gen_random_uuid(), 'order_id', c.id))).*
          from copies c
          join public.order_lines l on l.order_id = ${first}::uuid
        )
        insert into public.order_events (tenant_id, order_id, status, by, at)
        select c.tenant_id, c.id, 'placed', 'customer', now() - interval '1 day' from copies c`);
    });
    const started = performance.now();
    const data = await page(shop.agent, addDays(today(), -91), today());
    const took = performance.now() - started;
    expect(data.numbers.orders).toBeGreaterThan(9000);
    expect(data.before.numbers.orders).toBeGreaterThan(8000);
    console.info(`Sales over 184 days, 20,000 orders: ${Math.round(took)} ms`);
    expect(took).toBeLessThan(6000);
  }, 180_000);
});
