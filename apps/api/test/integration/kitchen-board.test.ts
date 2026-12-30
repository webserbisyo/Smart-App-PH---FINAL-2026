import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  BoardItemSchema,
  boardLists,
  FirstPinSchema,
  KitchenBoardSchema,
  OwnerItemSchema,
  OwnerOrderCreatedSchema,
  ActivityPageSchema,
  type KitchenBoard,
  type KitchenTicket,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import { integrationApp, liveShop, nextPhone, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;
interface Line {
  itemId?: string;
  variantId?: string;
  qty: number;
  note?: string;
}

describe('the kitchen and packing screen (T228)', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  const change = (query: ReturnType<typeof sql>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, () => db.tx.execute(query));

  const proShop = async (name: string) => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    return shop;
  };

  /** A kitchen tablet with the cook logged in on it. */
  const kitchen = async (shop: Shop, name = 'Nico Santos') => {
    const first = FirstPinSchema.parse(
      (
        await shop.agent
          .post('/owner/team')
          .send({ name, role: 'kitchen', avatar: { kind: 'initials', theme: 'sky' } })
          .expect(201)
      ).body,
    );
    const agent = await signedIn(app, shop.email);
    await agent
      .post('/owner/team/devices')
      .send({ name: `${name}'s tablet` })
      .expect(201);
    await agent.post('/staff/login').send({ staffId: first.person.id, pin: first.pin }).expect(200);
    await agent.post('/staff/pin').send({ pin: '4821' }).expect(200);
    return { agent, id: first.person.id };
  };

  const payload = (shop: Shop, lines: readonly Line[]) => ({
    type: 'pickup',
    scheduledAt: null,
    lines: lines.map((l) => ({
      itemId: shop.itemId,
      variantId: shop.variantId,
      optionIds: [],
      note: '',
      ...l,
    })),
    customer: { kind: 'guest', name: 'Ana Cruz', phone: nextPhone() },
    delivery: null,
    deliveryFee: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: 'Knock please',
    useReward: false,
    override: false,
  });

  const newOrder = async (shop: Shop, lines: readonly Line[] = [{ qty: 1 }]) =>
    OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: payload(shop, lines),
            pay: { kind: 'paid', amount: null },
            handedOver: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
  const edit = (shop: Shop, orderId: string, version: number, lines: readonly Line[]) =>
    shop.agent
      .put(`/owner/orders/${orderId}`)
      .send({ version, payload: payload(shop, lines) })
      .expect(200);

  const boardOf = async (agent: Agent): Promise<KitchenBoard> =>
    KitchenBoardSchema.parse((await agent.get('/owner/board').expect(200)).body);
  const ticketOf = (board: KitchenBoard, orderId: string): KitchenTicket => {
    const ticket = board.tickets.find((t) => t.id === orderId);
    if (!ticket) throw new Error('the order is not on the board');
    return ticket;
  };
  const tick = async (agent: Agent, lineId: string, made = true) =>
    KitchenBoardSchema.parse(
      (await agent.post(`/owner/board/lines/${lineId}`).send({ made }).expect(200)).body,
    );
  const step = async (agent: Agent, orderId: string, to: 'preparing' | 'ready') =>
    KitchenBoardSchema.parse(
      (await agent.post(`/owner/board/orders/${orderId}/step`).send({ to }).expect(200)).body,
    );

  /** Another item, with a note of its own. */
  const addItem = async (shop: Shop, name: string, sizes: readonly string[] = []) => {
    const category = z
      .array(z.object({ id: z.string() }))
      .parse((await shop.agent.get('/owner/categories').expect(200)).body)[0];
    const variants = (sizes.length === 0 ? [[]] : sizes.map((s) => [s])).map((values, i) => ({
      id: `new-${i}`,
      values,
      price: 5000,
      priceOverride: null,
      availability: 'available',
      soldOutUntil: null,
    }));
    return OwnerItemSchema.parse(
      (
        await shop.agent
          .post('/owner/items')
          .send({
            categoryId: category?.id,
            name,
            description: null,
            photos: [],
            basePrice: 5000,
            axes:
              sizes.length === 0
                ? []
                : [
                    {
                      name: 'Size',
                      values: sizes.map((s) => ({ name: s, priceDelta: 0, photo: null })),
                    },
                  ],
            variants,
            optionGroupIds: [],
            pairingIds: [],
            featured: false,
            isNew: false,
            status: 'active',
            noticeDays: 0,
            dailyLimit: null,
          })
          .expect(201)
      ).body,
    );
  };

  it('a cook sees what to make and nothing about money or people, ticks it, and calls it ready', async () => {
    const shop = await proShop('board-first');
    const cook = await kitchen(shop);
    const { orderId, orderNo } = await newOrder(shop, [{ qty: 2, note: 'no onions' }]);

    const answer = await cook.agent.get('/owner/board').expect(200);
    const said = JSON.stringify(answer.body);
    for (const hidden of [
      'rice',
      'otal',
      'hone',
      'ddress',
      'ayment',
      'aid',
      'oken',
      '0919',
      '15000',
    ])
      expect(said).not.toContain(hidden);
    const ticket = ticketOf(KitchenBoardSchema.parse(answer.body), orderId);
    expect(ticket).toMatchObject({
      orderNo,
      status: 'placed',
      customerName: 'Ana Cruz',
      note: 'Knock please',
      lines: [{ name: 'Smash burger', qty: 2, note: 'no onions', madeAt: null }],
    });
    await cook.agent.get('/owner/orders?open=true').expect(403);
    await cook.agent.get(`/owner/orders/${orderId}`).expect(403);

    // One tap, and the same tap again from a slow connection: the first time stays.
    const lineId = ticket.lines[0]?.id ?? '';
    const once = ticketOf(await tick(cook.agent, lineId), orderId).lines[0]?.madeAt;
    expect(once).not.toBeNull();
    expect(ticketOf(await tick(cook.agent, lineId), orderId).lines[0]?.madeAt).toBe(once);
    const made = await change(
      sql`select made_by_staff from public.order_lines where id = ${lineId}::uuid`,
    );
    expect(made.rows).toEqual([{ made_by_staff: cook.id }]);
    expect(ticketOf(await tick(cook.agent, lineId, false), orderId).lines[0]?.madeAt).toBeNull();

    await step(cook.agent, orderId, 'preparing');
    await change(sql`
      update public.order_events
      set at = at - case status when 'placed' then interval '12 minutes' else interval '9 minutes' end
      where order_id = ${orderId}::uuid`);
    const done = await step(cook.agent, orderId, 'ready');
    expect(ticketOf(done, orderId).status).toBe('ready');
    expect(done.today).toEqual({ orders: 1, minutes: 9 });
    // Who did it, in Activity's own words and on the order.
    const events = await change(sql`
      select status, staff_id from public.order_events where order_id = ${orderId}::uuid and by = 'shop'
      order by at desc limit 1`);
    expect(events.rows).toEqual([{ status: 'ready', staff_id: cook.id }]);

    // The owner sees the shop's numbers; another cook sees their own.
    expect((await boardOf(shop.agent)).today).toEqual({ orders: 1, minutes: 9 });
    const other = await kitchen(shop, 'Dan Perez');
    expect((await boardOf(other.agent)).today).toEqual({ orders: 0, minutes: null });

    // Undo for 10 seconds, then not.
    const back = KitchenBoardSchema.parse(
      (await cook.agent.post(`/owner/board/orders/${orderId}/undo`).expect(200)).body,
    );
    expect(ticketOf(back, orderId).status).toBe('preparing');
    expect(back.today.orders).toBe(0);
    await step(cook.agent, orderId, 'ready');
    await change(
      sql`update public.orders set last_step_at = now() - interval '11 seconds' where id = ${orderId}::uuid`,
    );
    const late = await cook.agent.post(`/owner/board/orders/${orderId}/undo`).expect(409);
    expect(late.body.code).toBe('recall_expired');

    // The kitchen's work ends at Ready: the counter hands it over.
    await cook.agent
      .post(`/owner/orders/${orderId}/advance`)
      .send({ toStatus: 'completed' })
      .expect(403);
    const wrong = { to: 'completed' };
    await cook.agent.post(`/owner/board/orders/${orderId}/step`).send(wrong).expect(400);
  });

  it('two tablets tap the same thing at once: one step, no error', async () => {
    const shop = await proShop('board-twice');
    const cook = await kitchen(shop);
    const { orderId } = await newOrder(shop);
    const lineId = ticketOf(await boardOf(cook.agent), orderId).lines[0]?.id ?? '';
    await Promise.all([
      tick(cook.agent, lineId),
      tick(shop.agent, lineId),
      step(cook.agent, orderId, 'ready'),
      step(shop.agent, orderId, 'ready'),
    ]);
    const events = await change(sql`
      select count(*)::int as n from public.order_events
      where order_id = ${orderId}::uuid and status = 'ready'`);
    expect(events.rows).toEqual([{ n: 1 }]);
  });

  it('an order that waits for its transfer stays off the board until the money is in', async () => {
    const shop = await proShop('board-transfer');
    // Ordered in the shop's app with GCash, and no payment photo yet.
    const { orderId } = z.object({ orderId: z.string() }).parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/orders`)
          .send({
            type: 'pickup',
            scheduledAt: null,
            lines: payload(shop, [{ qty: 1 }]).lines,
            customer: { name: 'Ana Cruz', phone: nextPhone(), email: null },
            delivery: null,
            paymentMethod: 'gcash',
            paymentAccountId: null,
            note: null,
            useReward: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    const lines = await change(
      sql`select id from public.order_lines where order_id = ${orderId}::uuid`,
    );
    const lineId = z.array(z.object({ id: z.string() })).parse(lines.rows)[0]?.id ?? '';
    expect((await boardOf(shop.agent)).tickets).toEqual([]);
    for (const call of [
      () => shop.agent.post(`/owner/board/lines/${lineId}`).send({ made: true }),
      () => shop.agent.post(`/owner/board/orders/${orderId}/step`).send({ to: 'preparing' }),
    ])
      expect((await call().expect(409)).body.code).toBe('not_paid');
    // Cancelled before it was paid: nobody was making it, so it never shows.
    await shop.agent
      .post(`/owner/orders/${orderId}/cancel`)
      .send({ reason: 'No photo' })
      .expect(200);
    expect((await boardOf(shop.agent)).tickets).toEqual([]);
  });

  it('a cancelled order stays 15 minutes so the cook stops; one that was Ready does not', async () => {
    const shop = await proShop('board-cancel');
    const cooking = await newOrder(shop);
    const waiting = await newOrder(shop);
    await step(shop.agent, waiting.orderId, 'ready');
    for (const { orderId } of [cooking, waiting])
      await shop.agent
        .post(`/owner/orders/${orderId}/cancel`)
        .send({ reason: 'Customer changed their mind' })
        .expect(200);
    const board = await boardOf(shop.agent);
    expect(board.tickets.map((t) => [t.id, t.status])).toEqual([[cooking.orderId, 'cancelled']]);
    expect(JSON.stringify(board)).not.toContain('changed their mind');
    const lineId = board.tickets[0]?.lines[0]?.id ?? '';
    const no = await shop.agent
      .post(`/owner/board/lines/${lineId}`)
      .send({ made: true })
      .expect(409);
    expect(no.body.code).toBe('invalid_transition');
    await change(sql`
      update public.order_events set at = at - interval '15 minutes'
      where order_id = ${cooking.orderId}::uuid and status = 'cancelled'`);
    expect((await boardOf(shop.agent)).tickets).toEqual([]);
  });

  it('an edited order keeps what is made; more of it, or something new, is open again', async () => {
    const shop = await proShop('board-edit');
    const cook = await kitchen(shop);
    const fries = await addItem(shop, 'Fries');
    const extra = { itemId: fries.id, variantId: fries.variants[0]?.id ?? '' };
    const { orderId } = await newOrder(shop, [{ qty: 2 }, { ...extra, qty: 1 }]);
    const open = ticketOf(await boardOf(cook.agent), orderId);
    for (const line of open.lines) await tick(cook.agent, line.id);

    // One burger fewer and more fries: the burger is made, the fries are not.
    await edit(shop, orderId, 1, [{ qty: 1 }, { ...extra, qty: 3 }]);
    const changed = ticketOf(await boardOf(cook.agent), orderId);
    expect(changed.changedAt).not.toBeNull();
    expect(changed.lines.map((l) => [l.name, l.qty, l.madeAt !== null])).toEqual([
      ['Smash burger', 1, true],
      ['Fries', 3, false],
    ]);
    const kept = await change(sql`
      select made_by_staff from public.order_lines where order_id = ${orderId}::uuid order by sort`);
    expect(kept.rows).toEqual([{ made_by_staff: cook.id }, { made_by_staff: null }]);
    // The old ticket's line is gone: tapping it from a screen that did not refresh yet is Not found.
    const old = open.lines[0]?.id ?? '';
    await cook.agent.post(`/owner/board/lines/${old}`).send({ made: true }).expect(404);

    // Called Ready without ticking the fries, then the customer adds one more burger with cheese.
    await step(cook.agent, orderId, 'ready');
    await edit(shop, orderId, 2, [
      { qty: 1 },
      { ...extra, qty: 3 },
      { qty: 1, note: 'extra cheese' },
    ]);
    const board = await boardOf(cook.agent);
    expect(ticketOf(board, orderId).lines.map((l) => l.madeAt !== null)).toEqual([
      true,
      true,
      false,
    ]);
    expect(boardLists(board.tickets, new Date(board.at)).todo.map((t) => t.id)).toEqual([orderId]);
    // Ready again says the added one is made too, and writes no second Ready step.
    const done = await step(cook.agent, orderId, 'ready');
    expect(boardLists(done.tickets, new Date(done.at)).ready.map((t) => t.id)).toEqual([orderId]);
    expect(done.today.orders).toBe(1);
  });

  it('what ran out: the whole item or one size, until the shop opens again, and who marked it', async () => {
    const shop = await proShop('board-out');
    const cook = await kitchen(shop);
    const tea = await addItem(shop, 'Iced tea', ['Regular', 'Large']);
    const items = async () =>
      z.array(BoardItemSchema).parse((await cook.agent.get('/owner/board/items').expect(200)).body);
    const listed = await cook.agent.get('/owner/board/items').expect(200);
    expect(JSON.stringify(listed.body)).not.toMatch(/price|5000|15000/i);
    expect((await items()).map((i) => [i.name, i.soldOut, i.sizes.map((s) => s.label)])).toEqual([
      ['Smash burger', false, []],
      ['Iced tea', false, ['Regular', 'Large']],
    ]);

    const out = async (id: string, body: object) =>
      BoardItemSchema.parse(
        (await cook.agent.put(`/owner/board/items/${id}/sold-out`).send(body).expect(200)).body,
      );
    const large = tea.variants[1]?.id ?? '';
    const oneSize = await out(tea.id, { soldOut: true, sizeIds: [large] });
    expect(oneSize.soldOut).toBe(false);
    expect(oneSize.sizes.map((s) => s.soldOut)).toEqual([false, true]);
    expect(await out(shop.itemId, { soldOut: true })).toMatchObject({ soldOut: true, sizes: [] });
    // Marked the way the Menu's own switch does: it comes back by itself.
    const row = await change(sql`
      select availability, sold_out_until > now() as ends from public.item_variants
      where id = ${shop.variantId}::uuid`);
    expect(row.rows).toEqual([{ availability: 'sold_out_today', ends: true }]);
    // One the owner marked "until I turn it back on" stays that way when the cook marks it too.
    await change(sql`
      update public.item_variants set availability = 'sold_out', sold_out_until = null
      where id = ${shop.variantId}::uuid`);
    await out(shop.itemId, { soldOut: true });
    const still = await change(
      sql`select availability from public.item_variants where id = ${shop.variantId}::uuid`,
    );
    expect(still.rows).toEqual([{ availability: 'sold_out' }]);
    expect(await out(shop.itemId, { soldOut: false })).toMatchObject({ soldOut: false });

    const lines = ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity').expect(200)).body,
    ).lines;
    expect(JSON.stringify(lines)).toContain('Nico Santos');

    // A size of another item, an unknown item and a hidden one are Not found.
    const put = (id: string, body: object) =>
      cook.agent.put(`/owner/board/items/${id}/sold-out`).send(body);
    await put(shop.itemId, { soldOut: true, sizeIds: [large] }).expect(404);
    await put(randomUUID(), { soldOut: true }).expect(404);
    await put('nope', { soldOut: true }).expect(404);
  });

  it("another shop's order, line and item are Not found, and Starter has no board", async () => {
    const mine = await proShop('board-mine');
    const theirs = await proShop('board-theirs');
    const cook = await kitchen(mine);
    const { orderId } = await newOrder(theirs);
    const lineId = ticketOf(await boardOf(theirs.agent), orderId).lines[0]?.id ?? '';
    await cook.agent.post(`/owner/board/lines/${lineId}`).send({ made: true }).expect(404);
    await cook.agent.post(`/owner/board/orders/${orderId}/step`).send({ to: 'ready' }).expect(404);
    await cook.agent.post(`/owner/board/orders/${orderId}/undo`).expect(404);
    await cook.agent
      .put(`/owner/board/items/${theirs.itemId}/sold-out`)
      .send({ soldOut: true })
      .expect(404);
    expect((await boardOf(cook.agent)).tickets).toEqual([]);
    expect(ticketOf(await boardOf(theirs.agent), orderId).lines[0]?.madeAt).toBeNull();

    await change(
      sql`update public.tenants set plan_tier = 'starter' where id = ${mine.shopId}::uuid`,
    );
    for (const agent of [mine.agent, cook.agent])
      expect((await agent.get('/owner/board').expect(403)).body.code).toBe('plan_needed');
  });
});
