import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  AskHelperSchema,
  AskSchema,
  DeviceLinkSchema,
  FirstPinSchema,
  HomeSummarySchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  returnAmount,
  StarterPinSchema,
  type Ask,
  type AskReply,
  type FirstPin,
  type OwnerOrder,
  type OwnerOrderPayload,
  type PersonInput,
  type ReturnPick,
  type StampCardSettings,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ActivityJobs } from '../../src/activity/activity-jobs.js';
import { Db } from '../../src/db/db.service.js';
import { PushSender, RecordingPushSender } from '../../src/push/push-sender.js';
import { integrationApp, liveShop, nextPhone, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;

const person = (name: string, role: PersonInput['role']): PersonInput => ({
  name,
  role,
  avatar: { kind: 'initials', theme: 'sky' },
});
const PINS = { jen: '4821', ana: '5930', marco: '7305' };

const CARD: StampCardSettings = {
  status: 'on',
  rule: { minOrderTotal: 0, stampsNeeded: 4, welcomeStamps: 0, maxEarned: 9, period: 'day' },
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

/** One shop on Pro with a cashier on the tablet, a second one on another, and a manager on their own. */
interface Crew {
  shop: Shop;
  jen: Agent;
  ana: Agent;
  marco: Agent;
  ids: { jen: string; ana: string; marco: string };
}

// The item of every shop here costs 150 pesos. A cashier gives back up to 200 alone, and 500 a day.
describe('a yes for big money, and items that come back (T230)', () => {
  let app: NestExpressApplication;
  let db: Db;
  // Past the app's own rights: the times of a question can't be changed by any login of the API.
  let postgres: pg.Client;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
    postgres = new pg.Client({ connectionString: process.env['DATABASE_URL'] });
    await postgres.connect();
  });

  afterAll(async () => {
    await postgres.end();
    await app.close();
  });

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);

  const crew = async (name: string): Promise<Crew> => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    const enter = async (input: PersonInput, pin: string) => {
      const first: FirstPin = FirstPinSchema.parse(
        (await shop.agent.post('/owner/team').send(input).expect(201)).body,
      );
      const agent = await signedIn(app, shop.email);
      await agent.post('/owner/team/devices').send({ name: input.name }).expect(201);
      await agent
        .post('/staff/login')
        .send({ staffId: first.person.id, pin: first.pin })
        .expect(200);
      await agent.post('/staff/pin').send({ pin }).expect(200);
      return { agent, id: first.person.id };
    };
    const jen = await enter(person('Jen Flores', 'cashier'), PINS.jen);
    const ana = await enter(person('Ana Cruz', 'cashier'), PINS.ana);
    const marco = await enter(person('Marco Diaz', 'manager'), PINS.marco);
    return {
      shop,
      jen: jen.agent,
      ana: ana.agent,
      marco: marco.agent,
      ids: { jen: jen.id, ana: ana.id, marco: marco.id },
    };
  };

  const payload = (shop: Shop, qty: number, over: Partial<OwnerOrderPayload> = {}) => ({
    type: 'pickup',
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
  });

  const sell = async (
    { shop, jen }: Crew,
    qty: number,
    handedOver = true,
    over: Partial<OwnerOrderPayload> = {},
  ): Promise<string> =>
    OwnerOrderCreatedSchema.parse(
      (
        await jen
          .post('/owner/orders')
          .send({
            payload: payload(shop, qty, { type: handedOver ? 'walk_in' : 'pickup', ...over }),
            pay: { kind: 'paid', amount: null },
            handedOver,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    ).orderId;

  const order = async (agent: Agent, id: string): Promise<OwnerOrder> =>
    OwnerOrderSchema.parse((await agent.get(`/owner/orders/${id}`).expect(200)).body);

  /** Picks `qty` of the order's only line at what the screen would show. */
  const picking = async (agent: Agent, orderId: string, qty: number) => {
    const o = await order(agent, orderId);
    const line = o.lines[0];
    if (!line) throw new Error('no line');
    const picks: ReturnPick[] = [{ lineId: line.id, qty }];
    const back = new Map(o.lines.map((l) => [l.id, l.back]));
    return { picks, amount: returnAmount(o.lines, o.totals.discount, back, picks) ?? 0 };
  };
  const giveBack = async (
    agent: Agent,
    orderId: string,
    qty: number,
    over: Record<string, unknown> = {},
  ) => {
    const about = await picking(agent, orderId, qty);
    return agent
      .post(`/owner/orders/${orderId}/returns`)
      .send({ ...about, why: 'wrong', method: 'cash', ...over });
  };
  const askFor = async (agent: Agent, orderId: string, qty: number) => {
    const about = await picking(agent, orderId, qty);
    return agent
      .post('/owner/asks')
      .send({ cause: 'returned', orderId, ...about, why: 'bad', method: 'cash' });
  };
  const asked = async (agent: Agent, orderId: string, qty: number): Promise<Ask> =>
    AskSchema.parse((await askFor(agent, orderId, qty)).body);

  const answer = (agent: Agent, id: string, yes: boolean, reply: AskReply | null = null) =>
    agent.post(`/owner/asks/${id}/answer`).send({ yes, reply });
  const use = (agent: Agent, id: string) => agent.post(`/owner/asks/${id}/use`);
  const see = async (agent: Agent, id: string) =>
    AskSchema.parse((await agent.get(`/owner/asks/${id}`).expect(200)).body);
  const waiting = async (agent: Agent) =>
    z.array(AskSchema).parse((await agent.get('/owner/asks').expect(200)).body);
  const age = (id: string, minutes: number) =>
    postgres.query(
      `update public.asks set asked_at = asked_at - make_interval(mins => $1),
        answered_at = answered_at - make_interval(mins => $1) where id = $2`,
      [minutes, id],
    );
  const said = (o: OwnerOrder) =>
    o.payments.map((p) => `${p.kind} ${p.method} ${p.amount}${p.cause ? ` ${p.cause}` : ''}`);

  it('too much alone: the cashier asks, the owner says yes, and the money goes once', async () => {
    const c = await crew('ask-yes');
    const id = await sell(c, 3);
    expect((await giveBack(c.jen, id, 2)).body.code).toBe('over_limit');

    const helpers = z
      .array(AskHelperSchema)
      .parse((await c.jen.get('/owner/asks/helpers').expect(200)).body);
    expect(helpers.map((h) => [h.role, h.pin, h.rings])).toEqual([
      ['owner', 'none', false],
      ['manager', 'ready', false],
    ]);

    const ask = await asked(c.jen, id, 2);
    expect(ask).toMatchObject({
      status: 'waiting',
      cause: 'returned',
      amount: 30000,
      why: 'bad',
      by: { name: 'Jen Flores' },
      answer: null,
      items: [{ name: 'Smash burger', qty: 2 }],
      earlier: { gave: 0, asked: 0 },
    });
    // Not yet: nothing moves before the yes, and only the asker sees and uses it.
    expect((await use(c.jen, ask.id)).body.code).toBe('ask_ended');
    await c.ana.get(`/owner/asks/${ask.id}`).expect(404);
    expect((await answer(c.jen, ask.id, true)).body.code).toBe('not_allowed');
    expect((await waiting(c.shop.agent)).map((a) => a.id)).toEqual([ask.id]);
    expect((await order(c.jen, id)).askId).toBe(ask.id);

    // The owner and the manager answer at the same moment: one answer stands, both see it.
    const both = await Promise.all([
      answer(c.shop.agent, ask.id, true),
      answer(c.marco, ask.id, false, 'was_used'),
    ]);
    const seen = both.map((r) => AskSchema.parse(r.body));
    expect(seen.map((a) => a.answer?.by.role)).toHaveLength(2);
    expect(seen[0]?.answer).toEqual(seen[1]?.answer);
    if (seen[0]?.status === 'no') {
      await postgres.query(`update public.asks set state = 'yes', reply = null where id = $1`, [
        ask.id,
      ]);
    }

    const taps = await Promise.all([use(c.jen, ask.id), use(c.jen, ask.id), use(c.jen, ask.id)]);
    expect(taps.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const after = await order(c.jen, id);
    expect(said(after)).toEqual(['payment cash 45000', 'give_back cash 30000 returned']);
    expect(after).toMatchObject({ returnedAmount: 30000, totals: { total: 45000 }, askId: null });
    expect(after.lines[0]?.back).toBe(2);
    expect(after.payments[1]).toMatchObject({
      by: { kind: 'staff', person: { name: 'Jen Flores' } },
      back: { why: 'bad', items: [{ qty: 2 }] },
    });
    expect(after.payments[1]?.yes).not.toBeNull();
    expect((await see(c.jen, ask.id)).status).toBe('used');
    expect((await waiting(c.shop.agent)).length).toBe(0);
  });

  it('small ones add up: the day is full, and one with a yes does not count in it', async () => {
    const c = await crew('ask-split');
    const id = await sell(c, 6);
    const ask = await asked(c.jen, id, 2);
    await answer(c.shop.agent, ask.id, true).expect(200);
    await use(c.jen, ask.id).expect(200);
    // 600 split in pieces of 150: the fourth asks.
    const codes: unknown[] = [];
    for (let n = 0; n < 4; n++) codes.push((await giveBack(c.jen, id, 1)).body.code ?? 'ok');
    expect(codes).toEqual(['ok', 'ok', 'ok', 'over_limit']);
    expect((await c.jen.get('/owner/asks/limit').expect(200)).body).toEqual({
      limit: 'small',
      givenAlone: 45000,
    });
    // Ana has a day of her own; a manager and the owner have no limit.
    expect((await giveBack(c.ana, id, 1)).status).toBe(200);
    // All six came back; there is nothing left to give.
    expect((await giveBack(c.marco, id, 1, { amount: 15000 })).body.code).toBe('order_changed');
  });

  it('a yes is for exactly what was asked: the order changed, so nothing goes', async () => {
    const c = await crew('ask-exact');
    const id = await sell(c, 3);
    const ask = await asked(c.jen, id, 2);
    await answer(c.shop.agent, ask.id, true).expect(200);
    // The manager gives the same two back first.
    expect((await giveBack(c.marco, id, 2)).status).toBe(200);
    expect((await use(c.jen, ask.id)).body.code).toBe('order_changed');
    expect((await order(c.jen, id)).returnedAmount).toBe(30000);
    // Another amount than the lines are worth, more than was bought, or a way nobody paid with.
    expect((await giveBack(c.jen, id, 1, { amount: 20000 })).body.code).toBe('order_changed');
    const line = (await order(c.jen, id)).lines[0]?.id ?? '';
    for (const [picks, code] of [
      [[{ lineId: line, qty: 2 }], 'order_changed'],
      [[{ lineId: randomUUID(), qty: 1 }], 'order_changed'],
      [[{ lineId: line, qty: 0 }], 'invalid_input'],
      [[], 'invalid_input'],
    ] as const) {
      expect((await giveBack(c.jen, id, 1, { picks })).body.code).toBe(code);
    }
    expect((await giveBack(c.jen, id, 1, { method: 'gcash' })).body.code).toBe('invalid_input');
    // Two at once for the last one: one goes.
    const last = await picking(c.jen, id, 1);
    const send = (agent: Agent) =>
      agent.post(`/owner/orders/${id}/returns`).send({ ...last, why: 'mind', method: 'cash' });
    const two = await Promise.all([send(c.jen), send(c.ana)]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await order(c.jen, id)).returnedAmount).toBe(45000);
  });

  it('a manager beside the cashier: their PIN on the tablet, and only theirs', async () => {
    const c = await crew('ask-pin');
    const id = await sell(c, 2);
    const ask = await asked(c.jen, id, 2);
    const yes = (agent: Agent, staffId: string, pin: string, askId = ask.id) =>
      agent.post(`/staff/asks/${askId}/yes`).send({ staffId, pin });

    expect((await yes(c.jen, c.ids.marco, '9035').expect(401)).body.code).toBe('staff_pin_wrong');
    // Their own PIN, another cashier's, someone who is not there: one answer for all.
    for (const [staffId, pin] of [
      [c.ids.jen, PINS.jen],
      [c.ids.ana, PINS.ana],
      [randomUUID(), PINS.marco],
    ] as const) {
      expect((await yes(c.jen, staffId, pin).expect(401)).body.code).toBe('staff_pin_wrong');
    }
    // Only on the tablet of the person who asked, and only with a login on it.
    expect((await yes(c.ana, c.ids.marco, PINS.marco).expect(404)).body.code).toBe('not_found');
    expect((await yes(phone(app), c.ids.marco, PINS.marco).expect(401)).body.code).toBe(
      'not_signed_in',
    );
    expect((await yes(c.jen, c.ids.marco, PINS.marco, randomUUID())).status).toBe(404);

    const done = AskSchema.parse((await yes(c.jen, c.ids.marco, PINS.marco).expect(200)).body);
    expect(done).toMatchObject({
      status: 'yes',
      answer: { by: { name: 'Marco Diaz' }, way: 'pin' },
    });
    expect((await yes(c.jen, c.ids.marco, PINS.marco).expect(409)).body.code).toBe('ask_ended');
    await use(c.jen, ask.id).expect(200);
    expect((await order(c.jen, id)).returnedAmount).toBe(30000);

    // Five wrong tries and the manager waits, on this screen too.
    const again = await sell(c, 2);
    const next = await asked(c.jen, again, 2);
    for (let n = 0; n < 5; n++) await yes(c.jen, c.ids.marco, '9035', next.id).expect(401);
    expect((await yes(c.jen, c.ids.marco, PINS.marco, next.id).expect(429)).body.code).toBe(
      'staff_waiting',
    );
    expect((await see(c.jen, next.id)).status).toBe('waiting');
  });

  it('no, never mind, no answer, and asking again', async () => {
    const c = await crew('ask-no');
    const id = await sell(c, 3);
    const first = await asked(c.jen, id, 2);
    // One question for each order: another cashier waits, my own new one takes its place.
    expect((await askFor(c.ana, id, 2)).body.code).toBe('ask_waiting');
    const second = await asked(c.jen, id, 3);
    expect((await see(c.jen, first.id)).status).toBe('stopped');
    expect(second.earlier).toEqual({ gave: 0, asked: 1 });

    const no = AskSchema.parse((await answer(c.marco, second.id, false, 'was_used')).body);
    expect(no).toMatchObject({ status: 'no', answer: { reply: 'was_used', way: 'login' } });
    expect((await use(c.jen, second.id)).body.code).toBe('ask_ended');
    // A no stays a no, whoever answers later.
    expect(AskSchema.parse((await answer(c.shop.agent, second.id, true)).body).status).toBe('no');

    // Nobody answers for 15 minutes: over, and a late yes does nothing.
    const third = await asked(c.jen, id, 2);
    await age(third.id, 16);
    expect((await see(c.jen, third.id)).status).toBe('ended');
    expect((await waiting(c.shop.agent)).length).toBe(0);
    expect(AskSchema.parse((await answer(c.shop.agent, third.id, true)).body).status).toBe('ended');

    // A yes nobody used for 15 minutes is over too.
    const fourth = await asked(c.ana, id, 2);
    await answer(c.shop.agent, fourth.id, true).expect(200);
    await age(fourth.id, 16);
    expect((await use(c.ana, fourth.id)).body.code).toBe('ask_ended');

    const fifth = await asked(c.jen, id, 2);
    await c.ana.post(`/owner/asks/${fifth.id}/stop`).expect(404);
    await c.jen.post(`/owner/asks/${fifth.id}/stop`).expect(200);
    expect((await see(c.jen, fifth.id)).status).toBe('stopped');
    expect((await order(c.jen, id)).returnedAmount).toBe(0);

    // Every one of them is in Activity, with who said what.
    const lines = ActivityPageSchema.parse(
      (await c.shop.agent.get('/owner/activity').query({ group: 'money' }).expect(200)).body,
    ).lines;
    expect(
      lines.map((l) => (l.kind === 'asked' ? [l.status, l.reply, l.answer?.kind ?? null] : l.kind)),
    ).toEqual([
      ['stopped', null, null],
      ['no', 'was_used', 'staff'],
      ['stopped', null, null],
      ['ended', null, 'owner'],
      ['ended', null, null],
    ]);
  });

  it('nobody answers: the customer leaves a number, and the owner sends it later, once', async () => {
    const c = await crew('ask-later');
    const id = await sell(c, 3, false);
    const cancel = { cause: 'cancelled', orderId: id, amount: 45000, reason: 'Out of buns' };
    expect((await c.jen.post('/owner/asks').send({ ...cancel, amount: 100 })).body.code).toBe(
      'order_changed',
    );
    const ask = AskSchema.parse((await c.jen.post('/owner/asks').send(cancel).expect(200)).body);
    await age(ask.id, 20);
    const later = (sendTo: string, askId = ask.id, agent = c.jen) =>
      agent.post(`/owner/asks/${askId}/later`).send({ sendTo });
    expect((await later('12345')).body.code).toBe('invalid_input');
    const promise = AskSchema.parse((await later('0917 555 1234').expect(200)).body);
    expect(promise).toMatchObject({
      status: 'promised',
      sendTo: '+639175551234',
      sendToIs: 'other',
    });

    // The order is cancelled now; the money is still the shop's until somebody sends it.
    const owed = await order(c.jen, id);
    expect(owed).toMatchObject({ status: 'cancelled', paymentStatus: 'paid', refund: null });
    expect(owed.promises).toEqual([
      expect.objectContaining({ askId: ask.id, amount: 45000, cause: 'cancelled' }),
    ]);
    expect((await waiting(c.marco)).map((a) => a.status)).toEqual(['promised']);
    // A yes is not enough, a cashier can't send it, and two taps send it once.
    expect((await answer(c.marco, ask.id, true)).body.code).toBe('invalid_transition');
    const sent = (agent: Agent) =>
      agent.post(`/owner/asks/${ask.id}/sent`).send({ method: 'gcash' });
    expect((await sent(c.jen)).body.code).toBe('not_allowed');
    const taps = await Promise.all([sent(c.shop.agent), sent(c.marco)]);
    expect(taps.map((r) => AskSchema.parse(r.body).status)).toEqual(['sent', 'sent']);
    const paid = await order(c.jen, id);
    expect(said(paid)).toEqual(['payment cash 45000', 'give_back gcash 45000 cancelled']);
    expect(paid).toMatchObject({ paymentStatus: 'refunded', promises: [] });
    // The customer reads both on their order, with only the end of their number.
    const told = paid.messages.map((m) => m.text ?? '').join(' | ');
    expect(told).toMatch(/₱450.*1234.*₱450.*GCash/);
    expect(told).not.toContain('5551234');

    // The number goes 30 days after it was sent, not before.
    const jobs = app.get(ActivityJobs);
    await jobs.removeOldLines();
    expect((await see(c.jen, ask.id)).sendTo).toBe('+639175551234');
    await age(ask.id, 31 * 24 * 60);
    await jobs.removeOldLines();
    expect((await see(c.jen, ask.id)).sendTo).toBeNull();
  });

  it('a promise for items keeps them: they cannot come back twice, and a refusal frees them', async () => {
    const c = await crew('ask-promise');
    const id = await sell(c, 3);
    const ask = await asked(c.jen, id, 2);
    await c.jen.post(`/owner/asks/${ask.id}/later`).send({ sendTo: '09175551234' }).expect(200);
    expect((await order(c.jen, id)).lines[0]?.back).toBe(2);
    const line = (await order(c.jen, id)).lines[0]?.id ?? '';
    expect(
      (await giveBack(c.marco, id, 1, { picks: [{ lineId: line, qty: 2 }], amount: 30000 })).body
        .code,
    ).toBe('order_changed');
    // The third burger still can, beside it.
    expect((await giveBack(c.jen, id, 1)).status).toBe(200);
    const sent = AskSchema.parse(
      (await c.marco.post(`/owner/asks/${ask.id}/sent`).send({ method: 'gcash' }).expect(200)).body,
    );
    expect(sent).toMatchObject({ status: 'sent', answer: { by: { name: 'Marco Diaz' } } });
    const after = await order(c.jen, id);
    expect(said(after)).toEqual([
      'payment cash 45000',
      'give_back cash 15000 returned',
      'give_back gcash 30000 returned',
    ]);
    expect(after.returnedAmount).toBe(45000);

    const other = await sell(c, 2);
    const next = await asked(c.jen, other, 2);
    await c.jen.post(`/owner/asks/${next.id}/later`).send({ sendTo: '09175551234' }).expect(200);
    expect(AskSchema.parse((await answer(c.marco, next.id, false)).body).status).toBe('refused');
    const free = await order(c.jen, other);
    expect(free.promises).toEqual([]);
    expect(free.lines[0]?.back).toBe(0);
    expect(free.returnedAmount).toBe(0);
  });

  it('change of an order that got smaller, and a cancel, with a yes', async () => {
    const c = await crew('ask-change');
    const id = await sell(c, 4, false);
    const { version } = await order(c.jen, id);
    await c.jen
      .put(`/owner/orders/${id}`)
      .send({ payload: payload(c.shop, 1), version })
      .expect(200);
    expect((await c.jen.post(`/owner/orders/${id}/payments/give-back`).expect(403)).body.code).toBe(
      'over_limit',
    );
    const about = { cause: 'smaller_order', orderId: id, amount: 45000 };
    const ask = AskSchema.parse((await c.jen.post('/owner/asks').send(about).expect(200)).body);
    // Nothing to promise here: the change stays owed on the order.
    expect(
      (await c.jen.post(`/owner/asks/${ask.id}/later`).send({ sendTo: '09175551234' })).body.code,
    ).toBe('invalid_transition');
    await answer(c.marco, ask.id, true).expect(200);
    await use(c.jen, ask.id).expect(200);
    expect(said(await order(c.jen, id))).toEqual([
      'payment cash 60000',
      'give_back cash 45000 smaller_order',
    ]);

    const big = await sell(c, 2, false);
    const cancel = AskSchema.parse(
      (
        await c.jen
          .post('/owner/asks')
          .send({ cause: 'cancelled', orderId: big, amount: 30000, reason: 'Customer left' })
          .expect(200)
      ).body,
    );
    await answer(c.shop.agent, cancel.id, true).expect(200);
    await use(c.jen, cancel.id).expect(200);
    const gone = await order(c.jen, big);
    expect(gone).toMatchObject({ status: 'cancelled', paymentStatus: 'refunded' });
    // An order that is not finished has no items to give back; a finished one can't be cancelled.
    expect((await askFor(c.jen, big, 1)).body.code).toBe('invalid_transition');
    const done = await sell(c, 2);
    expect(
      (
        await c.jen
          .post('/owner/asks')
          .send({ cause: 'cancelled', orderId: done, amount: 30000, reason: 'Oops' })
      ).body.code,
    ).toBe('invalid_transition');
    const today = ActivityTodaySchema.parse(
      (await c.shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    expect(today).toMatchObject({ gaveBack: 45000, cancelled: 30000 });
    const lines = ActivityPageSchema.parse(
      (await c.shop.agent.get('/owner/activity').query({ group: 'money' }).expect(200)).body,
    ).lines;
    expect(
      lines.map((l) =>
        l.kind === 'cancelled' || l.kind === 'give_back'
          ? [l.kind, l.amount, l.yes?.kind ?? null]
          : l.kind,
      ),
    ).toEqual([
      ['cancelled', 30000, 'owner'],
      ['give_back', 45000, 'staff'],
    ]);
  });

  it('one shop never sees or answers a question of another, and Starter keeps its promises', async () => {
    const a = await crew('ask-wall-a');
    const b = await crew('ask-wall-b');
    const id = await sell(a, 3);
    const ask = await asked(a.jen, id, 2);
    for (const agent of [b.shop.agent, b.marco]) {
      await agent.get(`/owner/asks/${ask.id}`).expect(404);
      await answer(agent, ask.id, true).expect(404);
      await agent.post(`/owner/asks/${ask.id}/sent`).send({ method: 'cash' }).expect(404);
    }
    await use(b.jen, ask.id).expect(404);
    expect((await waiting(b.shop.agent)).length).toBe(0);
    expect((await askFor(b.jen, await sell(b, 2), 2)).status).toBe(200);
    // Shop B's cashier with shop A's order.
    expect(
      (
        await b.jen
          .post('/owner/asks')
          .send({ cause: 'cancelled', orderId: id, amount: 45000, reason: 'x' })
      ).status,
    ).toBe(404);
    // Shop B's manager PIN on shop A's tablet.
    expect(
      (
        await a.jen
          .post(`/staff/asks/${ask.id}/yes`)
          .send({ staffId: b.ids.marco, pin: PINS.marco })
          .expect(401)
      ).body.code,
    ).toBe('staff_pin_wrong');

    await a.jen.post(`/owner/asks/${ask.id}/later`).send({ sendTo: '09175551234' }).expect(200);
    await postgres.query(
      `update public.tenants set plan_tier = 'starter', pro_price_monthly = null where id = $1`,
      [a.shop.shopId],
    );
    expect((await giveBack(a.shop.agent, id, 1)).body.code).toBe('plan_needed');
    await a.shop.agent.post(`/owner/asks/${ask.id}/sent`).send({ method: 'cash' }).expect(200);
    expect((await order(a.shop.agent, id)).returnedAmount).toBe(30000);
  });

  it('a whole order that came back takes its stamp along, and every total is less', async () => {
    const c = await crew('ask-stamp');
    await c.shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    const member = StarterPinSchema.parse(
      (
        await c.shop.agent
          .post('/owner/members')
          .send({
            name: 'Carlo Reyes',
            phone: nextPhone(),
            email: null,
            stamps: 0,
            agreed: true,
            sharedPhoneOk: false,
          })
          .expect(200)
      ).body,
    );
    const id = await sell(c, 2, true, { customer: { kind: 'member', memberId: member.member.id } });
    const sold = async () => {
      const home = HomeSummarySchema.parse(
        (await c.shop.agent.get('/owner/home').expect(200)).body,
      );
      return { sales: home.today.sales, stamps: home.members.stamps };
    };
    expect(await sold()).toEqual({ sales: 30000, stamps: 1 });
    expect((await giveBack(c.jen, id, 1)).status).toBe(200);
    expect(await sold()).toEqual({ sales: 15000, stamps: 1 });
    expect((await giveBack(c.marco, id, 1)).status).toBe(200);
    expect(await sold()).toEqual({ sales: 0, stamps: 0 });
    // Finished a moment ago, but something came back already: it can't be opened again.
    const fresh = await sell(c, 2, false);
    await c.jen.post(`/owner/orders/${fresh}/advance`).send({ toStatus: 'completed' }).expect(200);
    expect((await giveBack(c.jen, fresh, 1)).status).toBe(200);
    expect((await c.jen.post(`/owner/orders/${fresh}/recall`)).body.code).toBe('recall_expired');
    const kinds = await asAdmin(
      async () =>
        (
          await db.tx.execute<{ kind: string }>(
            sql`select kind from public.stamp_entries where order_id = ${id}::uuid order by created_at, kind`,
          )
        ).rows,
    );
    expect(kinds.map((r) => r.kind)).toEqual(['earned', 'reversed']);
  });

  it("a question rings on the manager's own phone, and stops when the phone or the job is not theirs (T246)", async () => {
    const c = await crew('ask-ring');
    const recorder = app.get(PushSender);
    if (!(recorder instanceof RecordingPushSender)) throw new Error('pushes are not recorded');
    const alerts = (agent: Agent, path = '') => agent.post(`/owner/push${path}`);
    const device = () => ({
      endpoint: `https://fcm.googleapis.com/fcm/send/${randomUUID()}`,
      expirationTime: null,
      keys: { p256dh: `B${'a'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' },
    });
    const heard = async (id: string) => {
      const rows = await asAdmin(() =>
        db.tx.execute<{ endpoint: string }>(sql`
          select s.endpoint from public.push_outbox o
          join public.push_subscriptions s on s.id = o.subscription_id
          where o.dedupe_key = ${`ask:${id}`} order by s.endpoint`),
      );
      return rows.rows.map((r) => r.endpoint);
    };

    // The tablet at the counter is for everybody, and a cashier answers nothing: neither can ring.
    expect((await alerts(c.marco).send({ subscription: device() })).body.code).toBe('not_allowed');
    expect((await alerts(c.jen).send({ subscription: device() })).body.code).toBe('not_allowed');

    const link = DeviceLinkSchema.parse(
      (
        await c.shop.agent
          .post('/owner/team/devices/link')
          .send({ kind: 'own', staffId: c.ids.marco })
          .expect(201)
      ).body,
    );
    const mine = phone(app);
    await mine.post('/staff/link').send({ code: link.code }).expect(200);
    await mine.post('/staff/login').send({ staffId: c.ids.marco, pin: PINS.marco }).expect(200);
    const his = device();
    await alerts(mine).send({ subscription: his }).expect(200, { on: true });
    // Twice is still one phone.
    await alerts(mine).send({ subscription: his }).expect(200, { on: true });
    await alerts(mine, '/check').send({ endpoint: his.endpoint }).expect(200, { on: true });
    await alerts(mine, '/test').send({ endpoint: his.endpoint }).expect(200, { sent: true });
    // The owner's login does not see or stop a phone that is not theirs.
    await alerts(c.shop.agent, '/check')
      .send({ endpoint: his.endpoint })
      .expect(200, { on: false });
    await alerts(c.shop.agent, '/off').send({ endpoint: his.endpoint }).expect(200);
    await alerts(mine, '/check').send({ endpoint: his.endpoint }).expect(200, { on: true });

    const helpers = async () =>
      z
        .array(AskHelperSchema)
        .parse((await c.jen.get('/owner/asks/helpers').expect(200)).body)
        .map((h) => [h.role, h.rings]);
    expect(await helpers()).toEqual([
      ['owner', false],
      ['manager', true],
    ]);
    const owners = device();
    await alerts(c.shop.agent).send({ subscription: owners }).expect(200);

    // Locked or not, his phone rings, and the tap opens the order.
    await mine.post('/staff/lock').expect(200);
    const id = await sell(c, 3);
    const first = await asked(c.jen, id, 2);
    expect(await heard(first.id)).toEqual([his.endpoint, owners.endpoint].toSorted());
    const ring = () =>
      recorder.sent.find((p) => p.target.endpoint === his.endpoint && p.body.includes(id));
    for (let i = 0; i < 40 && !ring(); i++) await new Promise((r) => setTimeout(r, 50));
    const push = ring();
    expect(push?.body).toContain('Jen');
    expect(push?.body).toContain('300');
    await c.jen.post(`/owner/asks/${first.id}/stop`).expect(200);

    // Only questions: a new order rings on the owner's phone alone.
    const extra = await asAdmin(() =>
      db.tx.execute<{ kind: string }>(sql`
        select distinct o.kind from public.push_outbox o
        join public.push_subscriptions s on s.id = o.subscription_id
        where s.endpoint = ${his.endpoint}`),
    );
    expect(extra.rows).toEqual([{ kind: 'owner_ask' }]);

    // Marco is a cashier from now on: his phone stays quiet at once.
    const marco = person('Marco Diaz', 'manager');
    await c.shop.agent
      .patch(`/owner/team/${c.ids.marco}`)
      .send({ ...marco, role: 'cashier' })
      .expect(200);
    const second = await asked(c.jen, id, 2);
    expect(await heard(second.id)).toEqual([owners.endpoint]);
    await c.jen.post(`/owner/asks/${second.id}/stop`).expect(200);

    // A manager again, but the owner logged his phone out.
    await c.shop.agent.patch(`/owner/team/${c.ids.marco}`).send(marco).expect(200);
    await c.shop.agent.post(`/owner/team/devices/${link.device.id}/unlink`).expect(200);
    expect(await helpers()).toEqual([
      ['owner', true],
      ['manager', false],
    ]);
    const third = await asked(c.jen, id, 2);
    expect(await heard(third.id)).toEqual([owners.endpoint]);
  });

  it('after all of it, every order says exactly what its payment rows say', async () => {
    const rows = await asAdmin(() =>
      db.tx.execute(
        sql`select count(*)::integer as n from private.order_payment_differences('-infinity')`,
      ),
    );
    expect(rows.rows).toEqual([{ n: 0 }]);
  });
});
