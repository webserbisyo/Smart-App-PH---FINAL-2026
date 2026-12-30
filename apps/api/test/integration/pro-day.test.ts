import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ArmedDeviceSchema,
  CountedDrawerSchema,
  DrawerDetailSchema,
  FirstPinSchema,
  HomeSummarySchema,
  manilaDate,
  MemberDetailSchema,
  MyDrawerSchema,
  OfflinePackSchema,
  offlineTotals,
  OfflineUploadAnswerSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  OwnerVouchersSchema,
  returnAmount,
  SalesDataSchema,
  StarterPinSchema,
  StockBookSchema,
  type DiscountInput,
  type OfflineSaleUpload,
  type OwnerOrderPayload,
  type StampCardSettings,
} from '@smartapp/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { payloadHashOf } from '../../src/offline/offline-sales.service.js';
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
} from './support.js';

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
const LOLA: DiscountInput = {
  kind: 'cards',
  people: 1,
  cards: [{ kind: 'senior', idNo: 'OSCA-4567', name: 'Remedios Cruz' }],
};

// Every part of Pro has its own tests. This is one shop using all of them on one day, counted by hand: the drawer, the
// stock, the points, the vouchers, Sales and Home must tell the same story. An item costs 150 pesos.
describe('one day on Pro', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    app = await integrationApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('the drawer, stock, points, vouchers, Sales and Home agree', async () => {
    const shop = await liveShop(app, 'pro-day', { gcash: true });
    const owner = shop.agent;
    await putOnPro(app, shop.shopId);

    // Morning, the owner: points, a voucher, what an item costs, 20 on the shelf, a cashier.
    await owner.put('/owner/stamp-card').send(CARD).expect(200);
    const prize = {
      id: null,
      points: 10,
      kind: 'discount',
      amount: 2000,
      itemId: null,
      variantId: null,
      title: '₱20 off',
    };
    await owner
      .put('/owner/stamp-card/points')
      .send({ pesosPerPoint: 50, perStamp: 10, prizes: [prize] })
      .expect(200);
    await owner
      .post('/owner/vouchers')
      .send({
        code: 'KANTO50',
        gives: { kind: 'pesos', amount: 5000 },
        minOrder: 30000,
        who: 'all',
        eachMax: 1,
        totalMax: null,
        lastDay: null,
      })
      .expect(200);
    await owner
      .put('/owner/sales/costs')
      .send({ costs: [{ variantId: shop.variantId, cost: 6000 }] })
      .expect(200);
    await owner
      .post('/owner/stock/count')
      .send({ lines: [{ variantId: shop.variantId, shelf: 20, seen: null }] })
      .expect(200);
    const first = FirstPinSchema.parse(
      (
        await owner
          .post('/owner/team')
          .send({
            name: 'Jen Flores',
            role: 'cashier',
            avatar: { kind: 'initials', theme: 'sky' },
          })
          .expect(201)
      ).body,
    );
    const jen = await signedIn(app, shop.email);
    await jen.post('/owner/team/devices').send({ name: 'Counter' }).expect(201);
    await jen.post('/staff/login').send({ staffId: first.person.id, pin: first.pin }).expect(200);
    await jen.post('/staff/pin').send({ pin: '4821' }).expect(200);

    const drawer = MyDrawerSchema.parse(
      (await jen.post('/owner/drawer').send({ opening: 100_000 }).expect(200)).body,
    );
    const drawerId = drawer.open?.id ?? '';

    const line = (qty: number) => ({
      itemId: shop.itemId,
      variantId: shop.variantId,
      optionIds: [],
      qty,
      note: '',
    });
    const payload = (qty: number, over: Partial<OwnerOrderPayload> = {}): OwnerOrderPayload => ({
      type: 'walk_in',
      scheduledAt: null,
      lines: [line(qty)],
      customer: { kind: 'guest', name: '', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      ...over,
    });
    const order = async (id: string) =>
      OwnerOrderSchema.parse((await owner.get(`/owner/orders/${id}`).expect(200)).body);
    const sell = async (qty: number, over: Partial<OwnerOrderPayload> = {}) => {
      const res = await jen.post('/owner/orders').send({
        payload: payload(qty, over),
        pay: { kind: 'paid', amount: null },
        handedOver: true,
        clientKey: randomUUID(),
      });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return order(OwnerOrderCreatedSchema.parse(res.body).orderId);
    };

    // Bea joins and buys 4: 600 pesos, 12 points.
    const bea = StarterPinSchema.parse(
      (
        await jen
          .post('/owner/members')
          .send({
            name: 'Bea Cruz',
            phone: nextPhone(),
            email: null,
            stamps: 0,
            agreed: true,
            sharedPhoneOk: true,
          })
          .expect(200)
      ).body,
    ).member.id;
    const asBea = { customer: { kind: 'member' as const, memberId: bea } };
    const four = await sell(4, asBea);
    expect(four.totals.total).toBe(60_000);
    // A senior buys 1: 120.
    expect((await sell(1, { discount: LOLA })).totals.total).toBe(12_000);
    // Bea again, 2 with the voucher: 250, 5 points.
    expect((await sell(2, { ...asBea, voucherCode: 'KANTO50' })).totals.total).toBe(25_000);
    // One of her first four comes back: 150 in cash, and the 3 points it gave.
    const picks = [{ lineId: four.lines[0]?.id ?? '', qty: 1 }];
    const amount = returnAmount(four.lines, four.totals.discount, new Map(), picks);
    expect(amount).toBe(15_000);
    await jen
      .post(`/owner/orders/${four.id}/returns`)
      .send({ picks, amount, why: 'wrong', method: 'cash' })
      .expect(200);
    // A customer at home, 2 with the same voucher: 250, still to be paid.
    await phone(app)
      .post(`/s/${shop.slug}/orders`)
      .send({
        type: 'pickup',
        scheduledAt: null,
        lines: [line(2)],
        customer: { name: 'Ana Reyes', phone: nextPhone(), email: null },
        delivery: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: false,
        voucherCode: 'KANTO50',
        clientKey: randomUUID(),
      })
      .expect(200);

    // The internet goes away. The owner's phone sells 1 to another senior: 120 in the same drawer.
    const email = uniqueEmail('pro-day-founder');
    const founderId = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(founderId, { app_metadata: { platform_admin: true } });
    const founder = await signedIn(app, email);
    await founder.put(`/admin/shops/${shop.shopId}/test`).send({ isTest: true }).expect(200);
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: true }).expect(200);
    const deviceId = randomUUID();
    const device = ArmedDeviceSchema.parse(
      (
        await owner
          .post('/owner/offline/devices')
          .send({ deviceId, name: 'Phone', installed: true, persisted: true })
          .expect(200)
      ).body,
    );
    const pack = OfflinePackSchema.parse(
      (await owner.get(`/owner/offline/pack?deviceId=${deviceId}`).expect(200)).body,
    );
    const offline = payload(1, { discount: LOLA });
    const priced = offlineTotals(offline.lines, pack.prices, LOLA);
    if (!priced.ok) throw new Error('no price');
    const sale: OfflineSaleUpload = {
      v: 1,
      clientKey: randomUUID(),
      shopId: shop.shopId,
      userId: shop.userId,
      deviceId,
      seq: 1,
      label: `${device.label}-1`,
      packId: pack.packId,
      createdAt: new Date().toISOString(),
      serverOffsetMs: null,
      payload: offline,
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      prices: priced.used,
      totals: priced.totals,
      payloadHash: '0'.repeat(64),
    };
    const sent = OfflineUploadAnswerSchema.parse(
      (
        await owner
          .post('/owner/orders/offline')
          .send({ ...sale, payloadHash: payloadHashOf(sale) })
          .expect(200)
      ).body,
    );
    expect(sent.flags).toEqual([]);

    // Evening. Sold: 4 + 1 + 2 + 2 + 1 = 10 of 20.
    const stock = StockBookSchema.parse((await owner.get('/owner/stock').expect(200)).body);
    expect(stock.sizes[0]?.left).toBe(10);
    // 12 + 5 - 3 points.
    const member = MemberDetailSchema.parse(
      (await owner.get(`/owner/members/${bea}`).expect(200)).body,
    );
    expect(member.balance).toBe(14);
    const { vouchers } = OwnerVouchersSchema.parse(
      (await owner.get('/owner/vouchers').expect(200)).body,
    );
    expect(vouchers[0]).toMatchObject({ code: 'KANTO50', used: 2, gave: 10_000, sales: 50_000 });

    // 1,000 + 600 + 120 + 250 + 120 - 150 = 1,940. The 250 of the app is not here yet.
    const open = DrawerDetailSchema.parse(
      (await owner.get(`/owner/drawers/${drawerId}`).expect(200)).body,
    );
    expect(open).toMatchObject({
      shouldBe: 194_000,
      sums: { cashIn: 109_000, cashInTimes: 4, cashBack: 15_000, movedIn: 0, movedOut: 0 },
    });
    const count = await jen
      .post(`/owner/drawers/${drawerId}/count`)
      .send({ counted: 194_000, takeOver: false })
      .expect(200);
    expect(CountedDrawerSchema.parse(count.body)).toEqual({ result: 'exact', streak: 1 });

    // 10 x 150 = 1,500, less 30 + 50 + 50 + 30, less the 150 that went back.
    const today = manilaDate(new Date());
    const sales = SalesDataSchema.parse(
      (await owner.get('/owner/sales').query({ from: today, to: today }).expect(200)).body,
    );
    expect(sales.path).toEqual({
      menu: 150_000,
      discounts: 16_000,
      givenBack: 15_000,
      delivery: 0,
      sales: 119_000,
      cost: 60_000,
      left: 59_000,
    });
    expect(sales.numbers).toMatchObject({ sales: 119_000, orders: 5 });
    expect(sales.sellers.reduce((n, s) => n + s.sales, 0)).toBe(119_000);
    const home = HomeSummarySchema.parse((await owner.get('/owner/home').expect(200)).body);
    expect(home.today).toMatchObject({ sales: 119_000, orders: 5 });
  });
});
