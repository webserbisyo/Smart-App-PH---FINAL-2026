import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  CounterChangeSchema,
  MemberAccountSchema,
  MemberDetailSchema,
  MembersOverviewSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  returnAmount,
  StampCardSettingsSchema,
  StarterPinSchema,
  type OwnerOrder,
  type OwnerOrderPayload,
  type PointsDraft,
  type StampCardSettings,
} from '@smartapp/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, liveShop, nextPhone, phone, putOnPro } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;

const CARD: StampCardSettings = {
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

// The item of every shop here costs 150 pesos.
describe('points instead of stamps (T240)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });
  afterAll(async () => {
    await app.close();
  });

  const cashOff = (points: number, amount: number) => ({
    id: null,
    points,
    kind: 'discount' as const,
    amount,
    itemId: null,
    variantId: null,
    title: `₱${amount / 100} off`,
  });
  const burger = (shop: Shop, points: number) => ({
    id: null,
    points,
    kind: 'free_item' as const,
    amount: null,
    itemId: shop.itemId,
    variantId: shop.variantId,
    title: 'Free smash burger',
  });
  const draft = (shop: Shop, over: Partial<PointsDraft> = {}): PointsDraft => ({
    pesosPerPoint: 50,
    perStamp: 10,
    prizes: [cashOff(20, 2000), burger(shop, 60)],
    ...over,
  });
  const save = async (shop: Shop, over: Partial<PointsDraft> = {}) =>
    StampCardSettingsSchema.parse(
      (await shop.agent.put('/owner/stamp-card/points').send(draft(shop, over)).expect(200)).body,
    );
  const pointsShop = async (name: string, over: Partial<PointsDraft> = {}) => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    await shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    const card = await save(shop, over);
    return { shop, prizes: card.points?.prizes ?? [] };
  };
  const add = async (shop: Shop, stamps: number) =>
    StarterPinSchema.parse(
      (
        await shop.agent
          .post('/owner/members')
          .send({
            name: 'Bea Cruz',
            phone: nextPhone(),
            email: null,
            stamps,
            agreed: true,
            sharedPhoneOk: true,
          })
          .expect(200)
      ).body,
    );
  const member = async (shop: Shop, id: string) =>
    MemberDetailSchema.parse((await shop.agent.get(`/owner/members/${id}`).expect(200)).body);
  const has = async (shop: Shop, id: string) => (await member(shop, id)).balance;
  const making = (shop: Shop, qty: number, memberId: string, over: Partial<OwnerOrderPayload>) =>
    shop.agent.post('/owner/orders').send({
      payload: {
        type: 'walk_in',
        scheduledAt: null,
        lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
        customer: { kind: 'member', memberId },
        delivery: null,
        deliveryFee: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: false,
        override: false,
        ...over,
      },
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      clientKey: randomUUID(),
    });
  const order = async (shop: Shop, id: string): Promise<OwnerOrder> =>
    OwnerOrderSchema.parse((await shop.agent.get(`/owner/orders/${id}`).expect(200)).body);
  const sell = async (
    shop: Shop,
    qty: number,
    memberId: string,
    over: Partial<OwnerOrderPayload> = {},
  ) =>
    order(
      shop,
      OwnerOrderCreatedSchema.parse((await making(shop, qty, memberId, over).expect(200)).body)
        .orderId,
    );
  const giveBack = async (shop: Shop, id: string, qty: number) => {
    const o = await order(shop, id);
    const picks = [{ lineId: o.lines[0]?.id ?? '', qty }];
    const back = new Map(o.lines.map((l) => [l.id, l.back]));
    const amount = returnAmount(o.lines, o.totals.discount, back, picks);
    await shop.agent
      .post(`/owner/orders/${id}/returns`)
      .send({ picks, amount, why: 'wrong', method: 'cash' })
      .expect(200);
  };
  const online = (shop: Shop, qty: number, over: object = {}) => ({
    type: 'pickup',
    scheduledAt: null,
    lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
    customer: { name: 'Bea Cruz', phone: nextPhone(), email: null },
    delivery: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    ...over,
  });

  it('is part of Pro, and one owner cannot reach into another shop', async () => {
    const shop = await liveShop(app, 'pts-starter');
    const res = await shop.agent.put('/owner/stamp-card/points').send(draft(shop)).expect(403);
    expect(res.body.code).toBe('plan_needed');
    const { shop: mine } = await pointsShop('pts-mine');
    const theirs = await mine.agent
      .put('/owner/stamp-card/points')
      .send(draft(mine, { prizes: [burger(shop, 30)] }));
    expect(theirs.status).toBe(409);
    expect(theirs.body.code).toBe('item_unavailable');
    // Nothing of a refused save stays.
    const card = StampCardSettingsSchema.parse((await mine.agent.get('/owner/stamp-card')).body);
    expect(card.points?.prizes.map((p) => p.points)).toEqual([20, 60]);
  });

  it('refuses two prizes at one number, none, and more than six', async () => {
    const { shop } = await pointsShop('pts-rules');
    const bad = (prizes: PointsDraft['prizes']) =>
      shop.agent.put('/owner/stamp-card/points').send(draft(shop, { prizes })).expect(400);
    await bad([cashOff(20, 2000), burger(shop, 20)]);
    await bad([]);
    await bad([10, 20, 30, 40, 50, 60, 70].map((p) => cashOff(p, 1000)));
    await bad([{ ...cashOff(20, 2000), amount: null }]);
  });

  it('changing over: stamps become points, and back again', async () => {
    const shop = await liveShop(app, 'pts-switch');
    await putOnPro(app, shop.shopId);
    await shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    const bea = (await add(shop, 3)).member.id;
    const none = (await add(shop, 0)).member.id;
    const card = await save(shop);
    expect(card.points).toMatchObject({ pesosPerPoint: 50, perStamp: 10 });
    expect(card.rule.stampsNeeded).toBe(8);
    expect(await has(shop, bea)).toBe(30);
    expect(await has(shop, none)).toBe(0);
    // Saving again changes the rate, never the balances or what a stamp was worth.
    expect((await save(shop, { pesosPerPoint: 20, perStamp: 50 })).points).toMatchObject({
      pesosPerPoint: 20,
      perStamp: 10,
    });
    expect(await has(shop, bea)).toBe(30);
    // 300 pesos at 20 each: 15 more.
    await sell(shop, 2, bea);
    expect(await has(shop, bea)).toBe(45);

    const back = StampCardSettingsSchema.parse(
      (await shop.agent.post('/owner/stamp-card/back-to-stamps').expect(200)).body,
    );
    expect(back.points ?? null).toBeNull();
    expect(back.rule.stampsNeeded).toBe(8);
    expect(await has(shop, bea)).toBe(5);
    // The card gives one stamp a day, and today's order gave points already.
    await sell(shop, 2, bea);
    expect(await has(shop, bea)).toBe(5);
    // The prize of the points card no longer keeps its item on the menu.
    await shop.agent
      .put(`/owner/items/${shop.itemId}/status`)
      .send({ status: 'hidden' })
      .then((r) => expect(r.body.code).not.toBe('item_is_reward'));
  });

  it('an order earns on what was really paid for the items, with no limit a day', async () => {
    const { shop, prizes } = await pointsShop('pts-earn');
    const bea = (await add(shop, 0)).member.id;
    // 1,350 pesos at 50 each.
    await sell(shop, 9, bea);
    expect(await has(shop, bea)).toBe(27);
    // 150 less 20 off: 130 pesos are 2 points, and the prize takes 20.
    const used = await sell(shop, 1, bea, { useReward: true, prizeId: prizes[0]?.id ?? '' });
    expect(used.totals).toMatchObject({ discount: 2000, total: 13000 });
    expect(used.rewardTitle).toBe('₱20 off');
    expect(await has(shop, bea)).toBe(27 - 20 + 2);
    const panel = await member(shop, bea);
    expect(panel.goal).toBe(20);
    const lines = panel.history.map((e) => `${e.kind} ${e.delta} ${e.unit}`);
    expect(lines.sort()).toEqual(['earned 2 point', 'earned 27 point', 'used -20 point']);
    const view = MembersOverviewSchema.parse(
      (await shop.agent.get('/owner/members/overview').expect(200)).body,
    );
    expect(view.progress).toHaveLength(11);
    expect(view.progress[4]).toBe(1);
    const listed = await shop.agent.get('/owner/members?filter=all&sort=last_order&stamps=4');
    expect(listed.body.total).toBe(1);
  });

  it('too few points, a prize that is gone, or no prize picked: the order is refused', async () => {
    const { shop, prizes } = await pointsShop('pts-refuse');
    const bea = (await add(shop, 3)).member.id;
    const code = async (prizeId: string | null) =>
      (await making(shop, 1, bea, { useReward: true, prizeId }).expect(409)).body.code;
    expect(await code(prizes[1]?.id ?? '')).toBe('reward_unavailable');
    expect(await code(null)).toBe('reward_unavailable');
    await save(shop, { prizes: [cashOff(25, 2000)] });
    expect(await code(prizes[0]?.id ?? '')).toBe('reward_unavailable');
    expect(await has(shop, bea)).toBe(30);
  });

  it('the free item: its line is the prize, an edit keeps it, and it stays on the menu', async () => {
    const { shop, prizes } = await pointsShop('pts-item');
    const bea = (await add(shop, 7)).member.id;
    const prizeId = prizes[1]?.id ?? '';
    const made = OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: {
              type: 'walk_in',
              scheduledAt: null,
              lines: [
                { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 2, note: '' },
              ],
              customer: { kind: 'member', memberId: bea },
              delivery: null,
              deliveryFee: null,
              paymentMethod: 'cash',
              paymentAccountId: null,
              note: null,
              useReward: true,
              prizeId,
              override: false,
            },
            pay: { kind: 'unpaid', amount: null },
            handedOver: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    expect(await has(shop, bea)).toBe(10);
    // The owner takes the prize off; this order keeps it.
    await save(shop, { prizes: [cashOff(25, 2000)] });
    const o = await order(shop, made.orderId);
    expect(o.totals).toMatchObject({ discount: 15000, total: 15000 });
    // Cancelled: the points come back, once.
    await shop.agent
      .post(`/owner/orders/${o.id}/cancel`)
      .send({ reason: 'customer_request' })
      .expect(200);
    expect(await has(shop, bea)).toBe(70);
  });

  it('an order placed in stamps and cancelled in points gives back what they were worth', async () => {
    const shop = await liveShop(app, 'pts-midway', { gcash: true });
    await putOnPro(app, shop.shopId);
    await shop.agent.put('/owner/stamp-card').send(CARD).expect(200);
    const bea = (await add(shop, 9)).member.id;
    const res = await shop.agent.post('/owner/orders').send({
      payload: {
        type: 'walk_in',
        scheduledAt: null,
        lines: [
          { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' },
        ],
        customer: { kind: 'member', memberId: bea },
        delivery: null,
        deliveryFee: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: true,
        override: false,
      },
      pay: { kind: 'unpaid', amount: null },
      handedOver: false,
      clientKey: randomUUID(),
    });
    const { orderId } = OwnerOrderCreatedSchema.parse(res.body);
    expect(await has(shop, bea)).toBe(1);
    await save(shop);
    expect(await has(shop, bea)).toBe(10);
    await shop.agent
      .post(`/owner/orders/${orderId}/cancel`)
      .send({ reason: 'customer_request' })
      .expect(200);
    expect(await has(shop, bea)).toBe(90);
  });

  it('money back takes the points with it, in parts and never below zero', async () => {
    const { shop, prizes } = await pointsShop('pts-return');
    const bea = (await add(shop, 0)).member.id;
    const o = await sell(shop, 9, bea);
    expect(await has(shop, bea)).toBe(27);
    await giveBack(shop, o.id, 1);
    // A ninth of 27.
    expect(await has(shop, bea)).toBe(24);
    await sell(shop, 1, bea, { useReward: true, prizeId: prizes[0]?.id ?? '' });
    expect(await has(shop, bea)).toBe(6);
    await giveBack(shop, o.id, 8);
    expect(await has(shop, bea)).toBe(0);
  });

  it('the counter: one tap is worth a stamp, a prize without an order, and Undo', async () => {
    const { shop, prizes } = await pointsShop('pts-counter');
    const bea = (await add(shop, 1)).member.id;
    const tap = (what: string, over: object = {}) =>
      shop.agent.post(`/owner/members/${bea}/${what}`).send({ clientKey: randomUUID(), ...over });
    const given = CounterChangeSchema.parse((await tap('stamp').expect(200)).body);
    expect(given.member.balance).toBe(20);
    expect((await tap('use-reward').expect(409)).body.code).toBe('reward_unavailable');
    const used = CounterChangeSchema.parse(
      (await tap('use-reward', { prizeId: prizes[0]?.id }).expect(200)).body,
    );
    expect(used.member.balance).toBe(0);
    await shop.agent.post(`/owner/members/${bea}/undo`).send({ entryId: used.entryId }).expect(200);
    expect(await has(shop, bea)).toBe(20);
    await shop.agent
      .post(`/owner/members/${bea}/adjust`)
      .send({ delta: -1, reason: 'correction', note: null })
      .expect(200);
    expect(await has(shop, bea)).toBe(10);
  });

  it('online: the member picks a prize, sees points on the way, and two phones use it once', async () => {
    const { shop, prizes } = await pointsShop('pts-online');
    const made = await add(shop, 2);
    const agent = phone(app);
    await agent
      .post(`/s/${shop.slug}/pin/login`)
      .send({ who: made.member.memberCode, pin: made.pin })
      .expect(200);
    await agent
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: 'Bea Cruz', phone: nextPhone(), pin: '7294', agreed: true })
      .expect(200);
    const read = await phone(app).get(`/s/${shop.slug}`).expect(200);
    expect(read.body.storefront.stampCard.points.prizes).toHaveLength(2);
    const prizeId = prizes[0]?.id ?? '';
    const body = () => online(shop, 2, { useReward: true, prizeId });
    const quoted = await agent.post(`/s/${shop.slug}/quote`).send(body()).expect(200);
    expect(quoted.body).toMatchObject({
      discount: 2000,
      prize: { id: prizeId, uses: 20, title: '₱20 off' },
    });
    const both = await Promise.all([
      agent.post(`/s/${shop.slug}/orders`).send({ ...body(), clientKey: randomUUID() }),
      agent.post(`/s/${shop.slug}/orders`).send({ ...body(), clientKey: randomUUID() }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const me = MemberAccountSchema.parse((await agent.get(`/s/${shop.slug}/me`).expect(200)).body);
    // 300 less 20 off: 5 points once it is done.
    expect(me).toMatchObject({ balance: 0, pendingStamps: 5, rewardReady: false });
    expect(me.history[0]).toMatchObject({ kind: 'pending', delta: 5, unit: 'point' });
  });

  it('changing over while people buy: everybody is counted once', async () => {
    const shop = await liveShop(app, 'pts-busy', { gcash: true });
    await putOnPro(app, shop.shopId);
    await shop.agent
      .put('/owner/stamp-card')
      .send({ ...CARD, rule: { ...CARD.rule, maxEarned: null, period: null } })
      .expect(200);
    const bea = (await add(shop, 2)).member.id;
    const sales = Array.from({ length: 6 }, () => making(shop, 1, bea, {}));
    const [saved, ...sold] = await Promise.all([
      shop.agent.put('/owner/stamp-card/points').send(draft(shop)),
      ...sales,
    ]);
    expect(saved?.status).toBe(200);
    expect(sold.every((r) => r.status === 200)).toBe(true);
    // Each sale is one stamp (10 points) before the change or 3 points after it.
    const over = (await has(shop, bea)) - 20;
    const before = (over - 18) / 7;
    expect(Number.isInteger(before) && before >= 0 && before <= 6).toBe(true);
  });
});
