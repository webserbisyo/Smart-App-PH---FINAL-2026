import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  AskSchema,
  CountedDrawerSchema,
  DrawerDetailSchema,
  DrawersPageSchema,
  FirstPinSchema,
  MyDrawerSchema,
  OwnerOrderCreatedSchema,
  shouldBeInside,
  type DrawerMoveInput,
  type OwnerOrderPayload,
  type PersonInput,
} from '@smartapp/core';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { phone } from './support.js';
import { integrationApp, liveShop, nextPhone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;
interface Crew {
  shop: Shop;
  jen: Agent;
  rey: Agent;
  grace: Agent;
  ids: { jen: string; rey: string; grace: string };
}

const PINS = { jen: '4821', rey: '5930', grace: '7305' };

// The item of every shop here costs 150 pesos. A cashier lets out up to 200 alone, and 500 a day.
describe('the cash drawer (T232)', () => {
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

  const crew = async (name: string): Promise<Crew> => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    const enter = async (full: string, role: PersonInput['role'], pin: string) => {
      const input: PersonInput = {
        name: full,
        role,
        avatar: { kind: 'initials', theme: 'sky' },
      };
      const first = FirstPinSchema.parse(
        (await shop.agent.post('/owner/team').send(input).expect(201)).body,
      );
      const agent = await signedIn(app, shop.email);
      await agent.post('/owner/team/devices').send({ name: full }).expect(201);
      await agent
        .post('/staff/login')
        .send({ staffId: first.person.id, pin: first.pin })
        .expect(200);
      await agent.post('/staff/pin').send({ pin }).expect(200);
      return { agent, id: first.person.id };
    };
    const jen = await enter('Jen Flores', 'cashier', PINS.jen);
    const rey = await enter('Rey Cruz', 'cashier', PINS.rey);
    const grace = await enter('Grace Lim', 'manager', PINS.grace);
    return {
      shop,
      jen: jen.agent,
      rey: rey.agent,
      grace: grace.agent,
      ids: { jen: jen.id, rey: rey.id, grace: grace.id },
    };
  };

  const sell = async (
    { shop }: Crew,
    agent: Agent,
    qty: number,
    over: Partial<OwnerOrderPayload> = {},
  ): Promise<string> => {
    const payload = {
      type: 'walk_in',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
      customer: { kind: 'guest', name: 'Bea', phone: nextPhone() },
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
      handedOver: true,
      clientKey: randomUUID(),
    });
    expect(made.status).toBe(200);
    return OwnerOrderCreatedSchema.parse(made.body).orderId;
  };

  const mine = async (agent: Agent) =>
    MyDrawerSchema.parse((await agent.get('/owner/drawer').expect(200)).body);
  const open = (agent: Agent, opening: number) => agent.post('/owner/drawer').send({ opening });
  const opened = async (agent: Agent, opening: number): Promise<string> => {
    const drawer = MyDrawerSchema.parse((await open(agent, opening).expect(200)).body);
    return drawer.open?.id ?? '';
  };
  const count = (agent: Agent, id: string, counted: number, takeOver = false) =>
    agent.post(`/owner/drawers/${id}/count`).send({ counted, takeOver });
  const counted = async (agent: Agent, id: string, amount: number, takeOver = false) =>
    CountedDrawerSchema.parse((await count(agent, id, amount, takeOver).expect(200)).body);
  const move = (agent: Agent, id: string, input: Partial<DrawerMoveInput>) =>
    agent
      .post(`/owner/drawers/${id}/moves`)
      .send({ note: null, ...(input.kind === 'out' ? { askId: null } : {}), ...input });
  const page = async (agent: Agent, cursor?: string) =>
    DrawersPageSchema.parse(
      (
        await agent
          .get('/owner/drawers')
          .query(cursor ? { cursor } : {})
          .expect(200)
      ).body,
    );
  const detail = async (agent: Agent, id: string) =>
    DrawerDetailSchema.parse((await agent.get(`/owner/drawers/${id}`).expect(200)).body);

  it('a day in the drawer: every peso of cash adds up, and nobody who counts hears the answer', async () => {
    const c = await crew('drawer-day');
    expect(await mine(c.jen)).toMatchObject({ open: null, counts: false });
    // Cash before anybody counted: the sale goes on, and the owner sees it apart once drawers are used.
    await sell(c, c.jen, 1);
    expect((await page(c.shop.agent)).loose).toEqual({ amount: 0, times: 0 });

    const id = await opened(c.jen, 100_000);
    expect((await mine(c.rey)).counts).toBe(true);
    expect((await open(c.rey, 5_000).expect(409)).body.code).toBe('drawer_open');
    expect((await page(c.shop.agent)).loose).toEqual({ amount: 15_000, times: 1 });

    const first = await sell(c, c.jen, 3); // 450 cash
    await sell(c, c.rey, 2); // 300 cash, by somebody else at the same box
    await sell(c, c.jen, 4, { paymentMethod: 'gcash', paymentAccountId: await gcash(c) }); // not cash
    const line = (await c.jen.get(`/owner/orders/${first}`).expect(200)).body.lines[0].id;
    await c.jen
      .post(`/owner/orders/${first}/returns`)
      .send({ picks: [{ lineId: line, qty: 1 }], why: 'wrong', method: 'cash', amount: 15_000 })
      .expect(200);
    await move(c.jen, id, { kind: 'out', why: 'supplies', amount: 12_000 }).expect(200);
    await move(c.jen, id, { kind: 'in', why: 'unused', amount: 2_500 }).expect(200);

    // 1,000 + 750 - 150 - 120 + 25 = 1,505
    const jens = await mine(c.jen);
    expect(jens).toMatchObject({
      open: { id, mine: true, again: false },
      today: { orders: 3, stamps: 0, members: 0 },
    });
    expect(jens.lines.map((l) => l.kind)).toEqual(['cash_in', 'cash_out', 'give_back']);
    expect((await mine(c.rey)).open).toMatchObject({ id, mine: false });
    // The amount goes to the owner only while it is open: Grace may be the next one to count it.
    const owners = await detail(c.shop.agent, id);
    expect(owners).toMatchObject({
      shouldBe: 150_500,
      sums: { cashIn: 75_000, cashInTimes: 2, cashBack: 15_000, movedIn: 2_500, movedOut: 12_000 },
      moves: [
        { kind: 'out', why: 'supplies', amount: 12_000, yes: null },
        { kind: 'in', why: 'unused', amount: 2_500 },
      ],
    });
    expect(owners.sums && shouldBeInside({ opening: owners.opening, ...owners.sums })).toBe(
      150_500,
    );
    expect(await detail(c.grace, id)).toMatchObject({ shouldBe: null, sums: null });
    expect((await page(c.grace)).open).toMatchObject({ id, shouldBe: null });
    for (const agent of [c.jen, c.rey]) {
      const text = JSON.stringify((await agent.get('/owner/drawer')).body);
      expect(text).not.toMatch(/150500|shouldBe|opening/);
      await agent.get('/owner/drawers').expect(403);
      await agent.get(`/owner/drawers/${id}`).expect(403);
    }

    // Rey can't close Jen's drawer, only take it over. The first count that is wrong only says: again.
    expect((await count(c.rey, id, 150_500)).body.code).toBe('not_allowed');
    const wrong = await count(c.jen, id, 145_500).expect(200);
    expect(wrong.body).toEqual({ result: 'again', streak: 0 });
    expect((await mine(c.jen)).open).toMatchObject({ id, again: true });
    expect(await counted(c.jen, id, 150_500)).toEqual({ result: 'exact', streak: 1 });
    expect((await count(c.jen, id, 1)).body.code).toBe('drawer_closed');
    expect((await move(c.jen, id, { kind: 'out', why: 'rider', amount: 5_000 })).body.code).toBe(
      'drawer_closed',
    );

    const done = await detail(c.grace, id);
    expect(done).toMatchObject({
      shouldBe: 150_500,
      counted: 150_500,
      firstCount: 145_500,
      closedBy: { person: { name: 'Jen Flores' } },
    });
    expect((await page(c.grace)).look).toEqual([]);
  });

  const gcash = async (c: Crew): Promise<string> => {
    const { rows } = await postgres.query<{ id: string }>(
      `select id from public.payment_accounts where tenant_id = $1 and method = 'gcash'`,
      [c.shop.shopId],
    );
    return rows[0]?.id ?? '';
  };

  it('taking over closes one and opens the next with the same cash; a short one waits for a talk', async () => {
    const c = await crew('drawer-over');
    const first = await opened(c.jen, 50_000);
    await sell(c, c.jen, 2);
    // Rey counts 50 pesos less, twice.
    expect((await counted(c.rey, first, 75_000, true)).result).toBe('again');
    expect(await counted(c.rey, first, 75_000, true)).toEqual({ result: 'off', streak: 0 });
    const second = (await mine(c.rey)).open;
    expect(second).toMatchObject({ mine: true, again: false });
    expect(second?.id).not.toBe(first);

    const seen = await page(c.shop.agent);
    expect(seen.open).toMatchObject({
      opening: 75_000,
      shouldBe: 75_000,
      before: { counted: 75_000, by: { person: { name: 'Jen Flores' } } },
    });
    expect(seen.look).toMatchObject([
      { id: first, counted: 75_000, shouldBe: 80_000, closedBy: { person: { name: 'Rey Cruz' } } },
    ]);
    expect(seen.lately).toEqual({ counted: 1, exact: 0 });

    await c.jen.post(`/owner/drawers/${first}/looked`).expect(403);
    const looked = DrawerDetailSchema.parse(
      (await c.grace.post(`/owner/drawers/${first}/looked`).expect(200)).body,
    );
    expect(looked.looked).toMatchObject({ by: { person: { name: 'Grace Lim' } } });
    // Saying it again keeps who said it first.
    await c.shop.agent.post(`/owner/drawers/${first}/looked`).expect(200);
    expect((await detail(c.shop.agent, first)).looked).toEqual(looked.looked);
    expect((await page(c.shop.agent)).look).toEqual([]);
  });

  it('a manager closes for somebody who went home, but does not wave their own work through', async () => {
    const c = await crew('drawer-home');
    const id = await opened(c.jen, 50_000);
    await c.jen.post(`/owner/drawers/${id}/skip`).expect(403);
    const skipped = DrawerDetailSchema.parse(
      (await c.grace.post(`/owner/drawers/${id}/skip`).expect(200)).body,
    );
    expect(skipped).toMatchObject({ counted: null, shouldBe: 50_000 });
    expect((await c.grace.post(`/owner/drawers/${id}/skip`)).body.code).toBe('drawer_closed');
    // Nobody counted it, so somebody else than Grace has to look.
    expect((await page(c.grace)).look.map((d) => d.id)).toEqual([id]);
    expect((await c.grace.post(`/owner/drawers/${id}/looked`)).body.code).toBe('not_allowed');
    await c.shop.agent.post(`/owner/drawers/${id}/looked`).expect(200);

    // Grace's own: short, and she can't say she talked to herself.
    const own = await opened(c.grace, 50_000);
    await counted(c.grace, own, 40_000);
    expect((await counted(c.grace, own, 40_000)).result).toBe('off');
    expect((await page(c.grace)).look).toEqual([]);
    expect((await page(c.shop.agent)).look.map((d) => d.id)).toEqual([own]);
    expect((await c.grace.post(`/owner/drawers/${own}/looked`)).body.code).toBe('not_allowed');
  });

  it('more cash than a cashier may take alone needs a yes, used once and for exactly that', async () => {
    const c = await crew('drawer-yes');
    const id = await opened(c.jen, 100_000);
    const safe = { kind: 'out', why: 'safe', amount: 50_000 } as const;
    expect((await move(c.jen, id, safe)).body.code).toBe('over_limit');
    const ask = (body: object) => c.jen.post('/owner/asks').send({ cause: 'cash_out', ...body });
    // Something else says what, and only then.
    await ask({ amount: 50_000, why: 'other', note: null }).expect(400);
    await ask({ amount: 50_000, why: 'safe', note: 'Kuya' }).expect(400);
    const question = AskSchema.parse(
      (await ask({ amount: 50_000, why: 'other', note: 'New lamp' }).expect(200)).body,
    );
    expect(question).toMatchObject({
      cause: 'cash_out',
      order: null,
      take: { why: 'other', note: 'New lamp' },
      reason: null,
      status: 'waiting',
    });
    // A new question takes the place of the old one.
    const next = AskSchema.parse(
      (await ask({ amount: 50_000, why: 'safe', note: null }).expect(200)).body,
    );
    expect((await c.jen.get(`/owner/asks/${question.id}`).expect(200)).body.status).toBe('stopped');
    expect((await move(c.jen, id, { ...safe, askId: next.id })).body.code).toBe('ask_ended');
    await c.shop.agent
      .post(`/owner/asks/${next.id}/answer`)
      .send({ yes: true, reply: null })
      .expect(200);
    for (const path of ['use', 'later'] as const) {
      const body = path === 'later' ? { sendTo: '09171234567' } : {};
      expect((await c.jen.post(`/owner/asks/${next.id}/${path}`).send(body)).body.code).toBe(
        'invalid_transition',
      );
    }
    for (const other of [
      { ...safe, amount: 60_000, askId: next.id },
      { ...safe, why: 'rider' as const, askId: next.id },
    ]) {
      expect((await move(c.jen, id, other)).body.code).toBe('ask_ended');
    }
    expect((await move(c.rey, id, { ...safe, askId: next.id })).body.code).toBe('ask_ended');
    const taps = await Promise.all(
      [1, 2, 3].map(() => move(c.jen, id, { ...safe, askId: next.id })),
    );
    expect(taps.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    // With a yes it does not use up the day; alone it does, together with money given back.
    const limit = async () => (await c.jen.get('/owner/asks/limit').expect(200)).body.givenAlone;
    expect(await limit()).toBe(0);
    await move(c.jen, id, { kind: 'out', why: 'rider', amount: 20_000 }).expect(200);
    await move(c.jen, id, { kind: 'out', why: 'rider', amount: 20_000 }).expect(200);
    expect(await limit()).toBe(40_000);
    expect((await move(c.jen, id, { kind: 'out', why: 'rider', amount: 15_000 })).body.code).toBe(
      'over_limit',
    );
    // Never refused because the drawer has too little: that would say how much is inside.
    await move(c.grace, id, { kind: 'out', why: 'supplies', amount: 900_000 }).expect(200);
    expect((await detail(c.shop.agent, id)).shouldBe).toBe(100_000 - 50_000 - 40_000 - 900_000);

    const today = ActivityTodaySchema.parse(
      (await c.shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    // The safe is still the shop's money.
    expect(today).toMatchObject({ cashOut: 940_000, cashOutTimes: 3 });
    expect(
      today.people.map((p) => [p.by.kind === 'staff' ? p.by.person.name : p.by.kind, p.out]),
    ).toEqual([
      ['owner', 0],
      ['Jen Flores', 40_000],
      ['Rey Cruz', 0],
      ['Grace Lim', 900_000],
    ]);
  });

  it('Activity tells it in order, with whose drawer it was and what was missing', async () => {
    const c = await crew('drawer-lines');
    const id = await opened(c.jen, 50_000);
    await move(c.jen, id, { kind: 'out', why: 'other', note: 'Ice', amount: 5_000 }).expect(200);
    await counted(c.rey, id, 40_000, true);
    await counted(c.rey, id, 40_000, true);
    const read = async (group: string) =>
      ActivityPageSchema.parse(
        (await c.shop.agent.get('/owner/activity').query({ group }).expect(200)).body,
      ).lines;
    const money = await read('money');
    expect(money).toMatchObject([
      { kind: 'drawer_opened', amount: 40_000, by: { person: { name: 'Rey Cruz' } } },
      {
        kind: 'drawer_closed',
        by: { person: { name: 'Rey Cruz' } },
        whose: { person: { name: 'Jen Flores' } },
        shouldBe: 45_000,
        counted: 40_000,
      },
      { kind: 'cash_out', why: 'other', note: 'Ice', amount: 5_000, yes: null },
      { kind: 'drawer_opened', amount: 50_000 },
    ]);
    // Rey's own page never repeats what the count was off by.
    expect((await mine(c.rey)).lines).toEqual([]);
  });

  it('cash and a count at the same moment: each peso is in one drawer', async () => {
    const c = await crew('drawer-race');
    const id = await opened(c.jen, 0);
    const jobs = [
      ...Array.from({ length: 6 }, () => sell(c, c.jen, 1)),
      count(c.rey, id, 1, true).then(() => count(c.rey, id, 1, true)),
      ...Array.from({ length: 6 }, () => sell(c, c.rey, 1)),
    ];
    await Promise.all(jobs);
    const { rows } = await postgres.query<{ total: string; loose: string }>(
      `select coalesce(sum(amount) filter (where shift_id is not null), 0) as total,
         count(*) filter (where shift_id is null) as loose
       from public.order_payments where tenant_id = $1`,
      [c.shop.shopId],
    );
    expect(rows[0]).toEqual({ total: String(12 * 15_000), loose: '0' });
    const all = await page(c.shop.agent);
    expect(
      (all.open?.shouldBe ?? 0) - (all.open?.opening ?? 0) + (all.drawers[0]?.shouldBe ?? 0),
    ).toBe(12 * 15_000);
  });

  it('older drawers page by page, and nothing of it on Starter or in the kitchen', async () => {
    const c = await crew('drawer-pages');
    for (let n = 0; n < 23; n += 1) {
      await postgres.query(
        `insert into public.cash_shifts (tenant_id, opened_by, opened_at, opening, counted, closed_by, closed_at)
         values ($1, $2, now() - make_interval(hours => $3), 1000, 1000, $2, now() - make_interval(hours => $3 - 1))`,
        [c.shop.shopId, c.ids.jen, 100 - n * 2],
      );
    }
    const first = await page(c.grace);
    expect(first.drawers).toHaveLength(20);
    expect(first.streak).toMatchObject({ by: { person: { name: 'Jen Flores' } }, times: 23 });
    const rest = await page(c.grace, first.next ?? '');
    expect(rest).toMatchObject({ next: null, open: null, look: [] });
    const ids = [...first.drawers, ...rest.drawers].map((d) => d.id);
    expect(new Set(ids).size).toBe(23);
    await c.grace.get('/owner/drawers').query({ cursor: 'nope' }).expect(400);
    await c.grace.get('/owner/drawers/nope').expect(404);

    const starter = await liveShop(app, 'drawer-starter');
    expect((await starter.agent.get('/owner/drawer').expect(403)).body.code).toBe('plan_needed');
    expect((await starter.agent.get('/owner/drawers').expect(403)).body.code).toBe('plan_needed');
  });
});
