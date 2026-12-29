import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  AskSchema,
  DataExportSchema,
  FirstPinSchema,
  OrderReceiptSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  OwnerQuoteSchema,
  returnAmount,
  StarterPinSchema,
  type Ask,
  type DiscountInput,
  type FirstPin,
  type OwnerOrder,
  type OwnerOrderPayload,
  type PersonInput,
  type StampCardSettings,
} from '@smartapp/core';
import { strFromU8, unzipSync } from 'fflate';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { integrationApp, liveShop, nextPhone, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;
interface Crew {
  shop: Shop;
  jen: Agent;
  marco: Agent;
  ids: { jen: string; marco: string };
}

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
const LOLA = { kind: 'senior', idNo: '12-34567', name: 'Maya Santos' } as const;
const LEO = { kind: 'pwd', idNo: '13-5416-000-0009', name: 'Leo Cruz' } as const;
const cards = (people: number, ...list: (typeof LOLA | typeof LEO)[]): DiscountInput => ({
  kind: 'cards',
  people,
  cards: list,
});
const pesos = (amount: number, askId: string | null = null): DiscountInput => ({
  kind: 'pesos',
  amount,
  why: 'suki',
  askId,
});

// The item of every shop here costs 150 pesos. A cashier gives up to 200 alone, and 500 a day.
describe('a discount at the counter (T231)', () => {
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
    const enter = async (person: string, role: PersonInput['role'], pin: string) => {
      const input = { name: person, role, avatar: { kind: 'initials', theme: 'sky' } };
      const first: FirstPin = FirstPinSchema.parse(
        (await shop.agent.post('/owner/team').send(input).expect(201)).body,
      );
      const agent = await signedIn(app, shop.email);
      await agent.post('/owner/team/devices').send({ name: person }).expect(201);
      await agent
        .post('/staff/login')
        .send({ staffId: first.person.id, pin: first.pin })
        .expect(200);
      await agent.post('/staff/pin').send({ pin }).expect(200);
      return { agent, id: first.person.id };
    };
    const jen = await enter('Jen Flores', 'cashier', '4821');
    const marco = await enter('Marco Diaz', 'manager', '7305');
    return { shop, jen: jen.agent, marco: marco.agent, ids: { jen: jen.id, marco: marco.id } };
  };

  const payload = (shop: Shop, qty: number, over: Partial<OwnerOrderPayload> = {}) => ({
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
  });
  const making = (
    agent: Agent,
    shop: Shop,
    qty: number,
    over: Partial<OwnerOrderPayload> = {},
    { paid = true, handedOver = false, clientKey = randomUUID() } = {},
  ) =>
    agent.post('/owner/orders').send({
      payload: payload(shop, qty, over),
      pay: { kind: paid ? 'paid' : 'unpaid', amount: null },
      handedOver,
      clientKey,
    });
  const make = async (...args: Parameters<typeof making>): Promise<string> =>
    OwnerOrderCreatedSchema.parse((await making(...args).expect(200)).body).orderId;
  const order = async (agent: Agent, id: string): Promise<OwnerOrder> =>
    OwnerOrderSchema.parse((await agent.get(`/owner/orders/${id}`).expect(200)).body);
  const set = async (agent: Agent, id: string, discount: DiscountInput | null) => {
    const { version } = await order(agent, id);
    return agent.put(`/owner/orders/${id}/discount`).send({ version, discount });
  };
  const askForSale = (
    agent: Agent,
    shop: Shop,
    amount: number,
    sale: Partial<OwnerOrderPayload>,
    qty = 8,
  ) =>
    agent.post('/owner/asks').send({
      cause: 'discount',
      amount,
      why: 'suki',
      orderId: null,
      sale: payload(shop, qty, sale),
    });
  const answer = (agent: Agent, id: string, yes: boolean) =>
    agent.post(`/owner/asks/${id}/answer`).send({ yes, reply: null }).expect(200);
  const see = async (agent: Agent, id: string): Promise<Ask> =>
    AskSchema.parse((await agent.get(`/owner/asks/${id}`).expect(200)).body);
  const code = (res: { body: { code?: string } }) => res.body.code;

  it('a senior card: 20% of their own share, on the order, the receipt and in the books', async () => {
    const { shop, jen, ids } = await crew('off-senior');
    const quote = OwnerQuoteSchema.parse(
      (
        await jen
          .post('/owner/orders/quote')
          .send({ payload: payload(shop, 4, { discount: cards(3, LOLA) }) })
          .expect(200)
      ).body,
    );
    // 600 for three people: 200 is her share.
    expect(quote).toMatchObject({ subtotal: 60000, given: 4000, discount: 4000, total: 56000 });

    const id = await make(jen, shop, 4, { discount: cards(3, LOLA) }, { handedOver: true });
    const o = await order(jen, id);
    expect(o.totals).toMatchObject({ subtotal: 60000, discount: 4000, total: 56000 });
    expect(o.paidAmount).toBe(56000);
    expect(o.discountLabel).toBe('Senior discount');
    expect(o.given).toMatchObject({
      kind: 'cards',
      amount: 4000,
      percent: 20,
      people: 3,
      cards: [{ kind: 'senior', ending: '4567', name: 'Maya Santos' }],
      by: { kind: 'staff', person: { id: ids.jen } },
    });
    // The whole number never leaves the server for a screen, and the customer sees neither the number nor the name.
    expect(JSON.stringify(o)).not.toContain('34567');
    const receipt = (await phone(app).get(`/s/${shop.slug}/o/${o.token}`).expect(200)).body;
    expect(OrderReceiptSchema.parse(receipt).discountLabel).toBe('Senior discount');
    expect(JSON.stringify(receipt)).not.toMatch(/4567|Maya/);

    // All of it back: exactly what was paid.
    const back = returnAmount(
      o.lines,
      o.totals.discount,
      new Map(),
      [{ lineId: o.lines[0]?.id ?? '', qty: 4 }],
      o.given?.amount,
    );
    expect(back).toBe(56000);
  });

  it('two cards on one bill, and the prize of a member comes first', async () => {
    const { shop } = await crew('off-prize');
    await shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    // Four stamps from their paper card: the prize is ready.
    const joined = await shop.agent
      .post('/owner/members')
      .send({
        name: 'Bea Cruz',
        phone: nextPhone(),
        email: null,
        stamps: 4,
        agreed: true,
        sharedPhoneOk: false,
      })
      .expect(200);
    const { member } = StarterPinSchema.parse(joined.body);
    const customer = { kind: 'member' as const, memberId: member.id };
    const discount = cards(2, LOLA, LEO);
    const id = await make(shop.agent, shop, 3, { customer, useReward: true, discount });
    const o = await order(shop.agent, id);
    // 450, 50 off for the prize, then 20% of the 400 that is left.
    expect(o.totals).toMatchObject({ subtotal: 45000, discount: 5000 + 8000, total: 32000 });
    expect(o.discountLabel).toBe('Prize + Senior and PWD discount');
    expect(o.given).toMatchObject({ amount: 8000, by: { kind: 'owner' } });

    // The prize is used up: asking for it again changes nothing, and the card alone is no prize.
    const plain = await make(shop.agent, shop, 3, { customer, useReward: false, discount });
    const next = await order(shop.agent, plain);
    expect(next).toMatchObject({ rewardTitle: null, discountLabel: 'Senior and PWD discount' });
    // Edit order keeps both, each worked out again: 300, 50 off, then 20% of 250.
    const res = await shop.agent
      .put(`/owner/orders/${id}`)
      .send({ version: o.version, payload: payload(shop, 2, { customer }) })
      .expect(200);
    expect(OwnerOrderSchema.parse(res.body).totals).toMatchObject({
      discount: 10000,
      total: 20000,
    });
  });

  it('pesos off alone: up to the limit each time and in a day, together with money given back', async () => {
    const { shop, jen, marco } = await crew('off-limit');
    expect(code(await making(jen, shop, 4, { discount: pesos(20100) }).expect(403))).toBe(
      'over_limit',
    );
    const first = await make(jen, shop, 4, { discount: pesos(20000) });
    const second = await make(jen, shop, 4, { discount: pesos(20000) });
    const limit = async () => (await jen.get('/owner/asks/limit').expect(200)).body.givenAlone;
    expect(await limit()).toBe(40000);
    expect(code(await making(jen, shop, 4, { discount: pesos(15000) }).expect(403))).toBe(
      'over_limit',
    );
    // A cancelled order gave nothing, and neither does one that was taken off.
    await marco.post(`/owner/orders/${first}/cancel`).send({ reason: 'Wrong order' }).expect(200);
    expect(await limit()).toBe(20000);
    expect((await set(marco, second, null)).status).toBe(200);
    expect(await limit()).toBe(0);
    // A manager has no limit, and a senior card never needs a yes.
    await make(marco, shop, 4, { discount: pesos(30000) });
    await make(jen, shop, 20, { discount: cards(1, LOLA) });
    expect(await limit()).toBe(0);
  });

  it('a sale that needs a yes: asked, answered, used once, and less for a smaller sale', async () => {
    const { shop, jen, marco, ids } = await crew('off-yes');
    const ask = AskSchema.parse((await askForSale(jen, shop, 30000, {}).expect(200)).body);
    expect(ask).toMatchObject({
      status: 'waiting',
      order: null,
      cause: 'discount',
      amount: 30000,
      off: { from: 120000, why: 'suki', member: null },
      items: [{ name: expect.stringContaining('Smash burger'), qty: 8 }],
      earlier: { gave: 0, asked: 0 },
    });
    // Not answered yet, someone else's question, or for another amount: no.
    const again = (over: Partial<OwnerOrderPayload>, agent = jen) => making(agent, shop, 8, over);
    expect(code(await again({ discount: pesos(30000, ask.id) }).expect(409))).toBe('ask_ended');
    await answer(marco, ask.id, true);
    expect(code(await again({ discount: pesos(40000, ask.id) }).expect(409))).toBe('ask_ended');
    expect(code(await again({ discount: pesos(30000, ask.id) }, marco).expect(409))).toBe(
      'ask_ended',
    );
    // It is not an act on an order, so it is never used by itself.
    expect(code(await jen.post(`/owner/asks/${ask.id}/use`).expect(409))).toBe(
      'invalid_transition',
    );
    expect(
      code(
        await jen.post(`/owner/asks/${ask.id}/later`).send({ sendTo: '09171234567' }).expect(409),
      ),
    ).toBe('invalid_transition');

    // Six instead of eight: 300 of 1,200 is 225 of 900.
    const clientKey = randomUUID();
    const discount = pesos(30000, ask.id);
    const id = await make(jen, shop, 6, { discount }, { clientKey });
    const o = await order(jen, id);
    expect(o.totals).toMatchObject({ discount: 22500, total: 67500 });
    expect(o.given).toMatchObject({ why: 'suki', yes: { person: { id: ids.marco } } });
    expect(await see(jen, ask.id)).toMatchObject({ status: 'used', order: { id } });
    // The same tap again is the same order; another order can't have the yes.
    expect(await make(jen, shop, 6, { discount }, { clientKey })).toBe(id);
    expect(code(await again({ discount }).expect(409))).toBe('ask_ended');
    expect((await jen.get('/owner/asks/limit').expect(200)).body.givenAlone).toBe(0);

    // Two fewer on Edit order, then back: the yes keeps its measure, and nothing is added up twice.
    const edit = async (qty: number) => {
      const { version } = await order(jen, id);
      const res = await jen
        .put(`/owner/orders/${id}`)
        .send({ version, payload: payload(shop, qty) })
        .expect(200);
      return OwnerOrderSchema.parse(res.body).totals.discount;
    };
    expect(await edit(4)).toBe(15000);
    expect(await edit(12)).toBe(30000);
    const { version } = await order(jen, id);
    await jen
      .put(`/owner/orders/${id}`)
      .send({ version, payload: payload(shop, 4, { discount: pesos(100) }) })
      .expect(422);
  });

  it('a yes that ran out, a no, and a newer question', async () => {
    const { shop, jen, marco } = await crew('off-late');
    const first = AskSchema.parse((await askForSale(jen, shop, 30000, {}).expect(200)).body);
    const second = AskSchema.parse((await askForSale(jen, shop, 25000, {}).expect(200)).body);
    expect((await see(jen, first.id)).status).toBe('stopped');
    expect(z.array(AskSchema).parse((await marco.get('/owner/asks')).body)).toHaveLength(1);
    await answer(marco, second.id, true);
    await postgres.query(
      `update public.asks set asked_at = asked_at - interval '16 min', answered_at = answered_at - interval '16 min' where id = $1`,
      [second.id],
    );
    const discount = pesos(25000, second.id);
    expect(code(await making(jen, shop, 8, { discount }).expect(409))).toBe('ask_ended');
    const third = AskSchema.parse((await askForSale(jen, shop, 25000, {}).expect(200)).body);
    await answer(marco, third.id, false);
    expect(code(await making(jen, shop, 8, { discount: pesos(25000, third.id) }).expect(409))).toBe(
      'ask_ended',
    );
    // More than the items cost, and a manager who has nobody to ask.
    await askForSale(jen, shop, 130000, {}).expect(422);
    await askForSale(marco, shop, 30000, {}).expect(403);
  });

  it('on an open order: given, changed, taken off, and only by the newest version', async () => {
    const { shop, jen, marco, ids } = await crew('off-open');
    const id = await make(jen, shop, 4, { type: 'pickup' }, { paid: false });
    const o = OwnerOrderSchema.parse((await set(jen, id, cards(1, LOLA))).body);
    expect(o.totals).toMatchObject({ discount: 12000, total: 48000 });
    expect(o.messages.at(-1)?.text).toBe(
      'The shop changed your order: gave you ₱120 off. New total ₱480.',
    );
    expect(
      code(await jen.put(`/owner/orders/${id}/discount`).send({ version: 1, discount: null })),
    ).toBe('order_changed');
    // More than the limit: the question is about this order, and its yes does it.
    expect(code(await set(jen, id, pesos(30000)))).toBe('over_limit');
    const ask = AskSchema.parse(
      (
        await jen
          .post('/owner/asks')
          .send({ cause: 'discount', amount: 30000, why: 'sorry', orderId: id, sale: null })
          .expect(200)
      ).body,
    );
    // What the items cost without the senior discount it has now.
    expect(ask).toMatchObject({ order: { id }, off: { from: 60000, why: 'sorry' } });
    expect((await order(jen, id)).askId).toBe(ask.id);
    await answer(marco, ask.id, true);
    const after = OwnerOrderSchema.parse(
      (await jen.post(`/owner/asks/${ask.id}/use`).expect(200)).body,
    );
    expect(after.totals).toMatchObject({ discount: 30000, total: 30000 });
    expect(after.given).toMatchObject({
      kind: 'pesos',
      why: 'sorry',
      by: { person: { id: ids.jen } },
      yes: { person: { id: ids.marco } },
    });
    expect(after.discountLabel).toBeNull();
    const off = OwnerOrderSchema.parse((await set(jen, id, null)).body);
    expect(off.totals).toMatchObject({ discount: 0, total: 60000 });
    expect(off.given).toBeNull();

    // Out of reach: another shop's order, a finished one.
    const other = await crew('off-other');
    await other.jen
      .put(`/owner/orders/${id}/discount`)
      .send({ version: 1, discount: null })
      .expect(404);
    const done = await make(jen, shop, 1, {}, { handedOver: true });
    expect(code(await set(marco, done, pesos(100)))).toBe('order_locked');
  });

  it('an order that was paid already: one yes for the discount and for its change', async () => {
    const { shop, jen, marco } = await crew('off-paid');
    const id = await make(jen, shop, 8, { type: 'pickup' });
    const ask = AskSchema.parse(
      (
        await jen
          .post('/owner/asks')
          .send({ cause: 'discount', amount: 30000, why: 'flaw', orderId: id, sale: null })
          .expect(200)
      ).body,
    );
    await answer(marco, ask.id, true);
    await jen.post(`/owner/asks/${ask.id}/use`).expect(200);
    await jen.post(`/owner/orders/${id}/payments/give-back`).expect(200);
    const o = await order(jen, id);
    expect(o.paidAmount).toBe(o.totals.total);
    expect(o.payments.at(-1)).toMatchObject({ kind: 'give_back', amount: 30000 });
    expect((await jen.get('/owner/asks/limit').expect(200)).body.givenAlone).toBe(0);

    // A card that shows up after the payment is money out of the drawer: the limit counts.
    const late = await make(jen, shop, 8, { type: 'pickup' });
    expect((await set(jen, late, cards(1, LOLA))).status).toBe(200);
    expect(code(await jen.post(`/owner/orders/${late}/payments/give-back`).expect(403))).toBe(
      'over_limit',
    );
  });

  it('not for a shop on Starter, and no senior card at a clothes shop', async () => {
    const starter = await liveShop(app, 'off-starter');
    expect(
      code(await making(starter.agent, starter, 2, { discount: cards(1, LOLA) }).expect(403)),
    ).toBe('plan_needed');
    const { shop, marco } = await crew('off-retail');
    await postgres.query(`update public.tenants set kind = 'retail' where id = $1`, [shop.shopId]);
    expect(code(await making(marco, shop, 2, { discount: cards(1, LOLA) }).expect(422))).toBe(
      'invalid_input',
    );
    await make(marco, shop, 2, { discount: pesos(5000) });
  });

  it('Activity says who gave what, on which card, and when a card comes back the same day', async () => {
    const { shop, jen, marco, ids } = await crew('off-log');
    await make(jen, shop, 4, { discount: cards(1, LOLA) });
    const second = await make(jen, shop, 2, { discount: cards(2, { ...LOLA, idNo: '12 34567' }) });
    const third = await make(jen, shop, 2, { discount: pesos(5000) });
    await set(marco, third, cards(1, LEO));
    await set(marco, third, null);
    const page = ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity?group=money').expect(200)).body,
    );
    const lines = page.lines.map((l) =>
      l.kind === 'discount'
        ? [l.kind, l.amount, l.cards.map((c) => `${c.kind} ${c.ending}`).join(), l.why, l.again]
        : l.kind === 'discount_off'
          ? [l.kind, l.amount]
          : [l.kind],
    );
    expect(lines).toEqual([
      ['discount_off', 6000],
      ['discount', 6000, 'pwd 0009', null, 0],
      ['discount', 5000, '', 'suki', 0],
      ['discount', 3000, 'senior 4567', null, 1],
      ['discount', 12000, 'senior 4567', null, 1],
    ]);
    const today = ActivityTodaySchema.parse(
      (await shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    expect(today).toMatchObject({ discounts: 15000, discountsTimes: 2, gaveBack: 0 });
    expect(
      today.people.find((p) => p.by.kind === 'staff' && p.by.person.id === ids.jen),
    ).toMatchObject({ out: 15000, outTimes: 2 });
    await marco.post(`/owner/orders/${second}/cancel`).send({ reason: 'Wrong order' }).expect(200);
    const after = ActivityTodaySchema.parse(
      (await shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    expect(after).toMatchObject({ discounts: 12000, discountsTimes: 1 });
  });

  it('the owner’s download lists every card with its whole number', async () => {
    const { shop, jen } = await crew('off-export');
    await make(jen, shop, 4, { discount: cards(3, LOLA, LEO) }, { handedOver: true });
    // Not finished, so not in the books yet.
    await make(jen, shop, 1, { discount: cards(1, LEO) });
    const asked = DataExportSchema.parse(
      (
        await shop.agent
          .post('/owner/exports')
          .send({ range: 'this_month', parts: { orders: true, payments: false, proofs: false } })
          .expect(200)
      ).body,
    );
    let url: string | null = null;
    for (let i = 0; i < 40 && !url; i += 1) {
      const res = await shop.agent.get(`/owner/exports/${asked.id}`).expect(200);
      url = DataExportSchema.parse(res.body).url;
      if (!url) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const res = await fetch(url ?? '');
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const rows = strFromU8(files['senior-pwd.csv'] ?? new Uint8Array())
      .trim()
      .split(/\r?\n/);
    expect(rows).toHaveLength(3);
    // 600 for three: 200 each, 40 off each.
    expect(rows[1]).toContain(
      '"Senior","Maya Santos","12-34567","200.00","40.00","160.00","Jen Flores"',
    );
    expect(rows[2]).toContain('"PWD","Leo Cruz","13-5416-000-0009","200.00","40.00","160.00"');
  });
});
