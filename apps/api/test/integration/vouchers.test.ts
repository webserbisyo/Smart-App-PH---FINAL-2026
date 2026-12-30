import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  manilaDate,
  MemberVouchersSchema,
  OrderReceiptSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  OwnerQuoteSchema,
  OwnerSettingsSchema,
  OwnerVouchersSchema,
  returnAmount,
  type OwnerOrder,
  type OwnerOrderPayload,
  type VoucherInput,
} from '@smartapp/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { integrationApp, liveShop, nextPhone, phone, putOnPro } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;

// The item of every shop here costs 150 pesos.
const FIFTY: VoucherInput = {
  code: 'KANTO50',
  gives: { kind: 'pesos', amount: 5000 },
  minOrder: 30000,
  who: 'all',
  eachMax: 1,
  totalMax: null,
  lastDay: null,
};

describe('vouchers (T241)', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    app = await integrationApp();
  });
  afterAll(async () => {
    await app.close();
  });

  const proShop = async (name: string) => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    return shop;
  };
  const list = async (shop: Shop) =>
    OwnerVouchersSchema.parse((await shop.agent.get('/owner/vouchers').expect(200)).body);
  const make = async (shop: Shop, over: Partial<VoucherInput> = {}) => {
    const res = await shop.agent.post('/owner/vouchers').send({ ...FIFTY, ...over });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { vouchers } = OwnerVouchersSchema.parse(res.body);
    const made = vouchers[0];
    if (!made) throw new Error('no voucher');
    return made;
  };
  const line = (shop: Shop, qty: number) => ({
    itemId: shop.itemId,
    variantId: shop.variantId,
    optionIds: [],
    qty,
    note: '',
  });
  const online = (shop: Shop, qty: number, voucherCode: string | null, tel = nextPhone()) => ({
    type: 'pickup',
    scheduledAt: null,
    lines: [line(shop, qty)],
    customer: { name: 'Bea Cruz', phone: tel, email: null },
    delivery: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    voucherCode,
  });
  const quote = async (shop: Shop, body: object) =>
    (await phone(app).post(`/s/${shop.slug}/quote`).send(body).expect(200)).body;
  const why = async (shop: Shop, body: object): Promise<string[]> =>
    (await quote(shop, body)).problems.map((p: { code: string }) => p.code);
  const place = (shop: Shop, body: object) =>
    phone(app)
      .post(`/s/${shop.slug}/orders`)
      .send({ ...body, clientKey: randomUUID() });
  const counter = (shop: Shop, qty: number, over: Partial<OwnerOrderPayload> = {}) => ({
    type: 'walk_in',
    scheduledAt: null,
    lines: [line(shop, qty)],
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
  const ring = (shop: Shop, body: object, paid = true, handedOver = false) =>
    shop.agent.post('/owner/orders').send({
      payload: body,
      pay: { kind: paid ? 'paid' : 'unpaid', amount: null },
      handedOver,
      clientKey: randomUUID(),
    });
  const order = async (shop: Shop, id: string): Promise<OwnerOrder> =>
    OwnerOrderSchema.parse((await shop.agent.get(`/owner/orders/${id}`).expect(200)).body);
  const sell = async (shop: Shop, body: object, paid = true, handedOver = false) => {
    const res = await ring(shop, body, paid, handedOver);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return order(shop, OwnerOrderCreatedSchema.parse(res.body).orderId);
  };

  it('is part of Pro, checks what it gives, and stays in its own shop', async () => {
    const starter = await liveShop(app, 'vou-starter');
    const no = await starter.agent.post('/owner/vouchers').send(FIFTY).expect(403);
    expect(no.body.code).toBe('plan_needed');
    const shop = await proShop('vou-rules');
    const bad = (over: object) =>
      shop.agent
        .post('/owner/vouchers')
        .send({ ...FIFTY, ...over })
        .expect(400);
    await bad({ code: 'K5' });
    await bad({ gives: { kind: 'percent', percent: 10 } });
    await bad({ gives: { kind: 'pesos', amount: 0 } });
    const made = await make(shop, { code: ' kanto 50 ' });
    expect(made).toMatchObject({
      code: 'KANTO50',
      title: '₱50 off',
      on: true,
      used: 0,
      most: null,
    });
    const twice = await shop.agent.post('/owner/vouchers').send(FIFTY).expect(409);
    expect(twice.body.code).toBe('voucher_code_taken');
    const past = { ...FIFTY, code: 'OLD', lastDay: addDays(manilaDate(new Date()), -1) };
    await shop.agent.post('/owner/vouchers').send(past).expect(422);

    const other = await proShop('vou-other');
    await other.agent.put(`/owner/vouchers/${made.id}`).send(FIFTY).expect(404);
    await other.agent.delete(`/owner/vouchers/${made.id}`).expect(404);
    const theirItem = { kind: 'item', itemId: shop.itemId, variantId: shop.variantId };
    const stolen = await other.agent.post('/owner/vouchers').send({ ...FIFTY, gives: theirItem });
    expect(stolen.body.code).toBe('item_unavailable');
    expect(await why(other, online(other, 2, 'KANTO50'))).toEqual(['voucher_unknown']);
  });

  it('a customer types it: the price check, the order, once a person', async () => {
    const shop = await proShop('vou-online');
    await make(shop);
    expect(await why(shop, online(shop, 1, 'kanto50'))).toEqual(['voucher_min']);
    const tel = nextPhone();
    expect(await quote(shop, online(shop, 2, 'kanto 50', tel))).toMatchObject({
      subtotal: 30000,
      discount: 5000,
      total: 25000,
      voucher: { code: 'KANTO50', kind: 'pesos', title: '₱50 off', amount: 5000 },
      problems: [],
    });
    const res = await place(shop, online(shop, 2, 'KANTO50', tel));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const receipt = OrderReceiptSchema.parse(
      (await phone(app).get(`/s/${shop.slug}/o/${res.body.token}`).expect(200)).body,
    );
    expect(receipt.totals).toMatchObject({ discount: 5000, total: 25000 });
    expect(receipt.voucher).toMatchObject({ code: 'KANTO50', amount: 5000 });
    const again = await place(shop, online(shop, 2, 'KANTO50', tel));
    expect([again.status, again.body.code]).toEqual([409, 'voucher_once']);
    // The page says what it brought in.
    const page = await list(shop);
    expect(page.vouchers[0]).toMatchObject({ used: 1, sales: 25000, gave: 5000 });
    expect(page.lately).toHaveLength(1);
    expect(page.lately[0]).toMatchObject({ code: 'KANTO50', saved: 5000, name: 'Bea Cruz' });
  });

  it('the last one goes to one phone, and a cancelled order gives it back', async () => {
    const shop = await proShop('vou-last');
    await make(shop, { totalMax: 1 });
    const both = await Promise.all([
      place(shop, online(shop, 2, 'KANTO50')),
      place(shop, online(shop, 2, 'KANTO50')),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)?.body.code).toBe('voucher_all_used');
    const [use] = (await list(shop)).lately;
    await shop.agent
      .post(`/owner/orders/${use?.orderId}/cancel`)
      .send({ reason: 'customer_request' })
      .expect(200);
    expect((await list(shop)).vouchers[0]).toMatchObject({ used: 0, gave: 0 });
    expect((await order(shop, use?.orderId ?? '')).voucher).toMatchObject({ code: 'KANTO50' });
    await place(shop, online(shop, 2, 'KANTO50')).expect(200);
  });

  it('who it is for: members only, and first orders only', async () => {
    const shop = await proShop('vou-who');
    await make(shop, { code: 'SUKI', who: 'members', minOrder: 0 });
    await make(shop, { code: 'BAGO', who: 'first', minOrder: 0 });
    const tel = nextPhone();
    const guest = await place(shop, online(shop, 1, 'SUKI', tel));
    expect(guest.body.code).toBe('voucher_members');
    await place(shop, online(shop, 1, 'BAGO', tel)).expect(200);
    const second = await place(shop, online(shop, 1, 'BAGO', tel));
    expect(second.body.code).toBe('voucher_first');
    // The counter needs to know who it is.
    const nobody = counter(shop, 1, {
      customer: { kind: 'guest', name: 'Walk-in', phone: null },
      voucherCode: 'BAGO',
    });
    const q = OwnerQuoteSchema.parse(
      (await shop.agent.post('/owner/orders/quote').send({ payload: nobody }).expect(200)).body,
    );
    expect(q.problems.map((p) => p.code)).toEqual(['voucher_who']);
  });

  it('at the counter: a percent up to its most, and a discount takes its place', async () => {
    const shop = await proShop('vou-counter');
    await make(shop, {
      code: 'TEN',
      gives: { kind: 'percent', percent: 10, most: 6000 },
      minOrder: 0,
      eachMax: null,
      totalMax: 5,
    });
    expect((await list(shop)).vouchers[0]?.most).toBe(30000);
    const small = await sell(shop, counter(shop, 1, { voucherCode: 'TEN' }), false);
    expect(small.totals).toMatchObject({ discount: 1500, total: 13500 });
    const big = await sell(shop, counter(shop, 10, { voucherCode: 'TEN' }), false);
    expect(big.totals).toMatchObject({ discount: 6000, total: 144000 });
    const given = { kind: 'pesos', amount: 2000, why: 'suki', askId: null };
    const both = await ring(shop, counter(shop, 2, { voucherCode: 'TEN', discount: given }));
    expect(both.body.code).toBe('voucher_alone');
    // Fewer items: the voucher follows.
    const edited = await shop.agent
      .put(`/owner/orders/${big.id}`)
      .send({ version: big.version, payload: counter(shop, 2) })
      .expect(200);
    expect(edited.body.totals).toMatchObject({ discount: 3000, total: 27000 });
    const swapped = OwnerOrderSchema.parse(
      (
        await shop.agent
          .put(`/owner/orders/${big.id}/discount`)
          .send({ version: edited.body.version, discount: given })
          .expect(200)
      ).body,
    );
    expect(swapped.totals).toMatchObject({ discount: 2000, total: 28000 });
    expect(swapped.voucher).toBeNull();
    expect((await list(shop)).vouchers[0]?.used).toBe(1);
  });

  it('a free item: it must be in the order, money back leaves the free one out, the menu keeps it', async () => {
    const shop = await proShop('vou-item');
    const made = await make(shop, {
      code: 'LIBRE',
      gives: { kind: 'item', itemId: shop.itemId, variantId: shop.variantId },
      minOrder: 0,
      totalMax: 10,
    });
    expect(made).toMatchObject({ title: 'Free Smash burger', most: 150000 });
    const o = await sell(shop, counter(shop, 3, { voucherCode: 'LIBRE' }), true, true);
    expect(o.totals).toMatchObject({ discount: 15000, total: 30000 });
    // Both paid burgers go back: 300, never more than was paid.
    const paid = o.lines.find((l) => l.qty === 2) ?? o.lines[0];
    const picks = [{ lineId: paid?.id ?? '', qty: 2 }];
    const amount = returnAmount(o.lines, 0, new Map(), picks);
    expect(amount).toBe(30000);
    await shop.agent
      .post(`/owner/orders/${o.id}/returns`)
      .send({ picks, amount, why: 'wrong', method: 'cash' })
      .expect(200);
    const gone = await shop.agent
      .patch(`/owner/items/${shop.itemId}/status`)
      .send({ status: 'hidden' });
    expect([gone.status, gone.body.code]).toEqual([409, 'item_is_reward']);
    // Removed: its code is free and the item can go.
    await shop.agent.delete(`/owner/vouchers/${made.id}`).expect(200);
    expect(await list(shop)).toMatchObject({ vouchers: [] });
    expect((await order(shop, o.id)).voucher).toMatchObject({ title: 'Free Smash burger' });
    await make(shop, { code: 'LIBRE' });
  });

  it('free delivery: no fee, and an edit keeps it', async () => {
    const shop = await proShop('vou-delivery');
    const { ordering } = OwnerSettingsSchema.parse(
      (await shop.agent.get('/owner/settings').expect(200)).body,
    );
    await shop.agent
      .put('/owner/settings/ordering')
      .send({ orderTypes: ['pickup', 'delivery'], rules: ordering.rules })
      .expect(200);
    await make(shop, { code: 'HATID', gives: { kind: 'delivery' }, minOrder: 0 });
    expect(await why(shop, online(shop, 1, 'HATID'))).toEqual(['voucher_delivery']);
    const body = counter(shop, 1, {
      type: 'delivery',
      delivery: {
        spot: null,
        zoneId: null,
        addressLine: '12 Mabini St, Quezon City',
        houseNo: null,
        floor: null,
        landmark: null,
      },
      deliveryFee: 5000,
      paymentMethod: 'gcash',
      voucherCode: 'HATID',
      override: true,
    });
    const o = await sell(shop, body, false);
    expect(o.totals).toMatchObject({ deliveryFee: 0, discount: 0, total: 15000 });
    expect(o.voucher).toMatchObject({ kind: 'delivery', amount: 5000 });
    const rest = { ...body, voucherCode: undefined };
    const edited = await shop.agent
      .put(`/owner/orders/${o.id}`)
      .send({ version: o.version, payload: { ...rest, deliveryFee: 0, lines: [line(shop, 2)] } })
      .expect(200);
    expect(edited.body.totals).toMatchObject({ deliveryFee: 0, total: 30000 });
    expect(edited.body.voucher).toMatchObject({ amount: 5000 });
  });

  it('once used only its last day and how many can change; stopped, nobody can use it', async () => {
    const shop = await proShop('vou-change');
    const made = await make(shop);
    await place(shop, online(shop, 2, 'KANTO50')).expect(200);
    const put = (over: Partial<VoucherInput>) =>
      shop.agent.put(`/owner/vouchers/${made.id}`).send({ ...FIFTY, ...over });
    expect((await put({ gives: { kind: 'pesos', amount: 9000 } })).body.code).toBe(
      'voucher_locked',
    );
    const day = addDays(manilaDate(new Date()), 7);
    await put({ lastDay: day, totalMax: 40 }).expect(200);
    expect((await list(shop)).vouchers[0]).toMatchObject({ lastDay: day, totalMax: 40 });
    await shop.agent.post(`/owner/vouchers/${made.id}/turn`).send({ on: false }).expect(200);
    expect(await why(shop, online(shop, 2, 'KANTO50'))).toEqual(['voucher_ended']);
    expect((await shop.agent.get('/owner/vouchers/ready').expect(200)).body).toEqual([]);
    await shop.agent.post(`/owner/vouchers/${made.id}/turn`).send({ on: true }).expect(200);
    const ready = await shop.agent.get('/owner/vouchers/ready').expect(200);
    expect(MemberVouchersSchema.parse(ready.body).map((v) => v.code)).toEqual(['KANTO50']);
    // Who is not logged in sees no list: they type the code.
    expect((await phone(app).get(`/s/${shop.slug}/vouchers`).expect(200)).body).toEqual([]);
  });
});
