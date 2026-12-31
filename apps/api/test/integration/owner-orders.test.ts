import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  BoardOrderSchema,
  ChatSummarySchema,
  MemberDetailSchema,
  OpenStateSchema,
  OrderReceiptSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  OwnerSettingsSchema,
  PaymentSchema,
  ScheduleSchema,
  type OrderPayload,
  type OwnerOrderPayload,
  type StampCardSettings,
} from '@smartapp/core';
import {
  integrationApp,
  latestCode,
  liveShop,
  nextPhone,
  phone,
  uniqueEmail,
  WEBP,
  welcomeOn,
} from './support.js';
import { Db } from '../../src/db/db.service.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;

const PlacedSchema = z.object({ orderId: z.string(), orderNo: z.number(), token: z.string() });
const BoardSchema = z.array(BoardOrderSchema);

describe('owner Orders (phase 5)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  function payload(
    shop: Shop,
    over: Partial<OrderPayload> = {},
  ): OrderPayload & { clientKey: string } {
    return {
      type: 'pickup',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { name: 'Ana', phone: nextPhone(), email: null },
      delivery: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      clientKey: randomUUID(),
      ...over,
    };
  }

  async function place(shop: Shop, over: Partial<OrderPayload> = {}) {
    return PlacedSchema.parse(
      (await phone(app).post(`/s/${shop.slug}/orders`).send(payload(shop, over)).expect(200)).body,
    );
  }

  /** The customer's payment photo: room, the file, then the reference. Gives the stored path back. */
  async function sendProof(shop: Shop, token: string, referenceNo: string): Promise<string> {
    const room = z
      .object({ uploadUrl: z.string(), path: z.string() })
      .parse(
        (await phone(app).post(`/s/${shop.slug}/o/${token}/proof-upload`).send({}).expect(200))
          .body,
      );
    const sent = await fetch(room.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/webp' },
      body: WEBP,
    });
    expect(sent.ok).toBe(true);
    await phone(app)
      .post(`/s/${shop.slug}/o/${token}/proof`)
      .send({ method: 'gcash', referenceNo, path: room.path })
      .expect(200);
    return room.path;
  }

  function ownerPayload(shop: Shop, over: Partial<OwnerOrderPayload> = {}): OwnerOrderPayload {
    return {
      type: 'walk_in',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { kind: 'guest', name: '', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      ...over,
    };
  }

  it("shows the shop's open orders, and nothing of another shop", async () => {
    const shop = await liveShop(app, 'oo-board');
    const other = await liveShop(app, 'oo-board-b');
    const placed = await place(shop);

    const board = BoardSchema.parse(
      (await shop.agent.get('/owner/orders').query({ open: 'true' }).expect(200)).body,
    );
    expect(board.map((o) => o.orderNo)).toEqual([placed.orderNo]);
    expect(board[0]?.seenAt).toBeNull();
    const theirs = BoardSchema.parse(
      (await other.agent.get('/owner/orders').query({ open: 'true' }).expect(200)).body,
    );
    expect(theirs).toEqual([]);
    await other.agent.get(`/owner/orders/${placed.orderId}`).expect(404);
    await other.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'preparing' })
      .expect(404);

    const seen = BoardOrderSchema.parse(
      (await shop.agent.post(`/owner/orders/${placed.orderId}/seen`).send({}).expect(200)).body,
    );
    expect(seen.seenAt).not.toBeNull();

    // Find by number, "#01" style, and by the scanned token.
    const found = BoardSchema.parse(
      (
        await shop.agent
          .get('/owner/orders/find')
          .query({ code: `#0${placed.orderNo}` })
          .expect(200)
      ).body,
    );
    expect(found.map((o) => o.id)).toEqual([placed.orderId]);
    const byToken = BoardSchema.parse(
      (await shop.agent.get('/owner/orders/find').query({ code: placed.token }).expect(200)).body,
    );
    expect(byToken).toHaveLength(1);

    // Today's list by business day.
    const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
    const list = BoardSchema.parse(
      (
        await shop.agent
          .get('/owner/orders')
          .query({ from: today, to: today, q: 'ana' })
          .expect(200)
      ).body,
    );
    expect(list).toHaveLength(1);
  });

  it('search finds a cancelled order on any day, with the phone typed any way (T126)', async () => {
    const shop = await liveShop(app, 'oo-search');
    const typed = nextPhone(); // 0919XXXXXXX, saved as +63919XXXXXXX
    const placed = await place(shop, {
      customer: { name: 'Bea', phone: typed, email: null },
    });
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/cancel`)
      .send({ reason: 'Customer asked' })
      .expect(200);

    // The open-orders search no longer has it; the any-day search does, however the phone is typed.
    const open = BoardSchema.parse(
      (await shop.agent.get('/owner/orders').query({ open: 'true', q: 'bea' }).expect(200)).body,
    );
    expect(open).toEqual([]);
    const spaced = `${typed.slice(0, 4)} ${typed.slice(4, 7)} ${typed.slice(7)}`;
    for (const q of [typed, spaced, `+63 ${typed.slice(1)}`, typed.slice(1), 'Bea']) {
      const found = BoardSchema.parse(
        (await shop.agent.get('/owner/orders').query({ any: 'true', q }).expect(200)).body,
      );
      expect(found.map((o) => o.id)).toEqual([placed.orderId]);
    }
    // A receipt QR scanned into search finds its order by token (T151), on the backup address and on
    // the shop's own subdomain; another shop's search finds nothing.
    for (const q of [
      `https://shop.webserbisyo.com/${shop.slug}/o/${placed.token}`,
      `https://${shop.slug}.webserbisyo.com/o/${placed.token}`,
    ]) {
      const scanned = BoardSchema.parse(
        (await shop.agent.get('/owner/orders').query({ any: 'true', q }).expect(200)).body,
      );
      expect(scanned.map((o) => o.id)).toEqual([placed.orderId]);
    }
    const other = await liveShop(app, 'oo-search-other');
    const elsewhere = BoardSchema.parse(
      (
        await other.agent
          .get('/owner/orders')
          .query({ any: 'true', q: `https://shop.webserbisyo.com/${shop.slug}/o/${placed.token}` })
          .expect(200)
      ).body,
    );
    expect(elsewhere).toEqual([]);
    // Any day needs something to search for.
    await shop.agent.get('/owner/orders').query({ any: 'true' }).expect(400);
  });

  it('moves an order forward, takes it back within 10 seconds, and needs payment to finish', async () => {
    const shop = await liveShop(app, 'oo-steps');
    const placed = await place(shop);
    const step = (to: string) =>
      shop.agent.post(`/owner/orders/${placed.orderId}/advance`).send({ toStatus: to });

    const preparing = OwnerOrderSchema.parse((await step('preparing').expect(200)).body);
    expect(preparing.status).toBe('preparing');
    const back = OwnerOrderSchema.parse(
      (await shop.agent.post(`/owner/orders/${placed.orderId}/recall`).send({}).expect(200)).body,
    );
    expect(back.status).toBe('placed');

    await step('ready').expect(200);
    await step('preparing')
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('invalid_transition'));
    await step('completed')
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('not_paid'));
    const paid = PaymentSchema.parse(
      (
        await shop.agent
          .post(`/owner/orders/${placed.orderId}/payments`)
          .send({ method: 'cash' })
          .expect(200)
      ).body,
    );
    expect(paid.status).toBe('paid');
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/payments`)
      .send({ method: 'cash' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('already_paid'));
    const done = OwnerOrderSchema.parse((await step('completed').expect(200)).body);
    expect(done.status).toBe('completed');

    const receipt = OrderReceiptSchema.parse(
      (await phone(app).get(`/s/${shop.slug}/o/${placed.token}`).expect(200)).body,
    );
    expect(receipt.status).toBe('completed');
    expect(receipt.events.map((e) => e.status)).toEqual(['placed', 'ready', 'completed']);
  });

  it("a late order from an earlier day, finished today, is in today's list (T257)", async () => {
    const shop = await liveShop(app, 'oo-late-done');
    const placed = await place(shop);
    const db = app.get(Db);
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Manila',
      });
    // It was for a week ago and nobody finished it then.
    await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
      db.tx.execute(
        sql`update public.orders set business_date = ${day(-7)}::date where id = ${placed.orderId}::uuid`,
      ),
    );
    const listed = async (from: string) =>
      BoardSchema.parse(
        (await shop.agent.get(`/owner/orders?from=${from}&to=${from}`).expect(200)).body,
      ).map((o) => o.id);
    expect(await listed(day(0))).not.toContain(placed.orderId);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/payments`)
      .send({ method: 'cash' })
      .expect(200);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'completed' })
      .expect(200);
    expect(await listed(day(0))).toContain(placed.orderId);
    expect(await listed(day(-7))).toContain(placed.orderId);
  });

  it('a cancel gives the daily limit back once', async () => {
    const shop = await liveShop(app, 'oo-cancel', { dailyLimit: 1 });
    const first = await place(shop);
    await phone(app).post(`/s/${shop.slug}/orders`).send(payload(shop)).expect(409);
    await shop.agent
      .post(`/owner/orders/${first.orderId}/cancel`)
      .send({ reason: '  ' })
      .expect(422);
    const cancelled = OwnerOrderSchema.parse(
      (
        await shop.agent
          .post(`/owner/orders/${first.orderId}/cancel`)
          .send({ reason: 'Ran out of buns' })
          .expect(200)
      ).body,
    );
    expect(cancelled.status).toBe('cancelled');
    await shop.agent
      .post(`/owner/orders/${first.orderId}/cancel`)
      .send({ reason: 'Again' })
      .expect(409);
    await place(shop);
  });

  it('checks a payment photo: No with a reason, then Yes', async () => {
    const shop = await liveShop(app, 'oo-pay', { gcash: true });
    const placed = await place(shop, { paymentMethod: 'gcash' });
    const sendPhoto = (referenceNo: string) => sendProof(shop, placed.token, referenceNo);

    // An unpaid transfer can't start.
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'preparing' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('not_paid'));

    const path = await sendPhoto('5551112222');
    const link = z
      .object({ url: z.string().url() })
      .parse((await shop.agent.get('/owner/proofs').query({ path }).expect(200)).body);
    expect(link.url).toContain('/proofs/');

    const chats = z
      .array(ChatSummarySchema)
      .parse((await shop.agent.get('/owner/chats').expect(200)).body);
    expect(chats[0]?.orderId).toBe(placed.orderId);
    expect(chats[0]?.waitingSince).not.toBeNull();
    // The Messages list draws the order type and the total (T192).
    expect(chats[0]?.type).toBe('pickup');
    expect(chats[0]?.total).toBeGreaterThan(0);

    await shop.agent
      .post(`/owner/payments/${placed.orderId}/review`)
      .send({ approve: false })
      .expect(422);
    const rejected = PaymentSchema.parse(
      (
        await shop.agent
          .post(`/owner/payments/${placed.orderId}/review`)
          .send({ approve: false, rejectReason: 'Amount is short' })
          .expect(200)
      ).body,
    );
    expect(rejected.status).toBe('unpaid');
    expect(rejected.proofs[0]?.status).toBe('rejected');

    // A turned-down reference may be sent again.
    await sendPhoto('5551112222');
    const approved = PaymentSchema.parse(
      (
        await shop.agent
          .post(`/owner/payments/${placed.orderId}/review`)
          .send({ approve: true })
          .expect(200)
      ).body,
    );
    expect(approved.status).toBe('paid');
    expect(approved.paidAmount).toBe(15000);
    await shop.agent
      .post(`/owner/payments/${placed.orderId}/review`)
      .send({ approve: true })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('payment_not_pending'));

    const seen = ChatSummarySchema.parse(
      (await shop.agent.post(`/owner/chats/${placed.orderId}/seen`).send({}).expect(200)).body,
    );
    expect(seen.unseen).toBe(0);
  });

  it('a downpayment: half ahead on a booked order, then the rest any way (T195)', async () => {
    const shop = await liveShop(app, 'oo-down', { gcash: true });
    const settings = OwnerSettingsSchema.parse(
      (await shop.agent.get('/owner/settings').expect(200)).body,
    );
    await shop.agent
      .put('/owner/settings/payments')
      .send({ ...settings.payments, downpayment: { kind: 'percent', value: 50 } })
      .expect(200);

    // For today nothing changes: the whole total, cash welcome.
    const today = await place(shop);
    const todayReceipt = OrderReceiptSchema.parse(
      (await phone(app).get(`/s/${shop.slug}/o/${today.token}`).expect(200)).body,
    );
    expect(todayReceipt.downpayment).toBeNull();

    const schedule = ScheduleSchema.parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/schedule`)
          .send({ type: 'pickup', lines: [{ itemId: shop.itemId, qty: 1 }] })
          .expect(200)
      ).body,
    );
    const scheduledAt =
      schedule.days.flatMap((d) => d.slots).find((slot) => slot.state === 'open')?.at ?? null;
    expect(scheduledAt).not.toBeNull();

    // A booked order is paid ahead, so cash is not a way to make it.
    await phone(app)
      .post(`/s/${shop.slug}/orders`)
      .send(payload(shop, { scheduledAt }))
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('payment_unavailable'));

    const booked = await place(shop, { scheduledAt, paymentMethod: 'gcash' });
    const receipt = OrderReceiptSchema.parse(
      (await phone(app).get(`/s/${shop.slug}/o/${booked.token}`).expect(200)).body,
    );
    expect(receipt).toMatchObject({ downpayment: 7500, paidAmount: 0, balanceMethod: null });
    expect(receipt.payment?.amount).toBe(7500);

    // The photo waits: it is answered first, then only the downpayment counts as paid.
    await sendProof(shop, booked.token, '5553334444');
    await shop.agent
      .post(`/owner/orders/${booked.orderId}/payments`)
      .send({ method: 'cash' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('invalid_transition'));
    const approved = PaymentSchema.parse(
      (
        await shop.agent
          .post(`/owner/payments/${booked.orderId}/review`)
          .send({ approve: true })
          .expect(200)
      ).body,
    );
    expect(approved).toMatchObject({ status: 'unpaid', paidAmount: 7500 });

    // No second photo, the shop collects the rest; the order can start but not finish.
    await phone(app)
      .post(`/s/${shop.slug}/o/${booked.token}/proof-upload`)
      .send({})
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('order_not_payable'));
    for (const toStatus of ['preparing', 'ready']) {
      await shop.agent
        .post(`/owner/orders/${booked.orderId}/advance`)
        .send({ toStatus })
        .expect(200);
    }
    await shop.agent
      .post(`/owner/orders/${booked.orderId}/advance`)
      .send({ toStatus: 'completed' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('not_paid'));

    // The rest in two goes: more than what is left is refused.
    const pay = (body: object, status: number) =>
      shop.agent.post(`/owner/orders/${booked.orderId}/payments`).send(body).expect(status);
    await pay({ method: 'cash', amount: 7600 }, 422);
    await pay({ method: 'cash', amount: 2500 }, 200);
    const last = PaymentSchema.parse((await pay({ method: 'cash' }, 200)).body);
    expect(last).toMatchObject({ status: 'paid', paidAmount: 15000 });
    const done = OwnerOrderSchema.parse(
      (await shop.agent.get(`/owner/orders/${booked.orderId}`).expect(200)).body,
    );
    expect(done).toMatchObject({
      paymentMethod: 'gcash',
      downpayment: 7500,
      balanceMethod: 'cash',
      paidAmount: 15000,
    });
  });

  it('New order: a handed-over walk-in is done at once, and a retry gives the same order', async () => {
    const shop = await liveShop(app, 'oo-new');
    const clientKey = randomUUID();
    const body = {
      payload: ownerPayload(shop),
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      clientKey,
    };
    const made = OwnerOrderCreatedSchema.parse(
      (await shop.agent.post('/owner/orders').send(body).expect(200)).body,
    );
    expect(made.status).toBe('completed');
    const again = OwnerOrderCreatedSchema.parse(
      (await shop.agent.post('/owner/orders').send(body).expect(200)).body,
    );
    expect(again).toEqual(made);
    const detail = OwnerOrderSchema.parse(
      (await shop.agent.get(`/owner/orders/${made.orderId}`).expect(200)).body,
    );
    expect(detail).toMatchObject({
      source: 'owner',
      paidAmount: 15000,
      paymentStatus: 'paid',
      customerName: 'Walk-in',
      customerPhone: null,
    });

    // A part payment must be more than 0 and less than the total.
    await shop.agent
      .post('/owner/orders')
      .send({
        ...body,
        pay: { kind: 'part', amount: 15000 },
        handedOver: false,
        clientKey: randomUUID(),
      })
      .expect(422);
  });

  it('New order: a member uses their prize at the counter, and the handed-over order earns its stamp', async () => {
    const shop = await liveShop(app, 'oo-prize');
    const card: StampCardSettings = {
      status: 'on',
      rule: { minOrderTotal: 0, stampsNeeded: 4, welcomeStamps: 1, maxEarned: 1, period: 'day' },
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
    await shop.agent.put('/owner/stamp-card').send(card).expect(200);
    const email = uniqueEmail('prize');
    const member = phone(app);
    await member.post('/auth/member/code').send({ email }).expect(200);
    const code = await latestCode(email, /code/i);
    await member.post('/auth/member/verify').send({ email, code }).expect(200);
    const joined = await member
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Rosa', phone: nextPhone() })
      .expect(200);
    await welcomeOn(member, shop.slug);
    const found = await shop.agent
      .get(`/owner/members/find?code=${encodeURIComponent(String(joined.body.memberCode))}`)
      .expect(200);
    const id = z.string().parse(found.body.customerId);
    // The welcome stamp and three from the counter make the card full.
    for (let i = 0; i < 3; i++) {
      await shop.agent
        .post(`/owner/members/${id}/adjust`)
        .send({ delta: 1, reason: 'goodwill', note: null })
        .expect(200);
    }

    const made = OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: ownerPayload(shop, {
              customer: { kind: 'member', memberId: id },
              useReward: true,
            }),
            pay: { kind: 'paid', amount: null },
            handedOver: true,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    expect(made.status).toBe('completed');
    const detail = OwnerOrderSchema.parse(
      (await shop.agent.get(`/owner/orders/${made.orderId}`).expect(200)).body,
    );
    expect(detail.totals).toMatchObject({ subtotal: 15000, discount: 5000, total: 10000 });
    expect(detail.rewardTitle).toBe('₱50 off');
    // 4 used for the prize, 1 earned by the finished order.
    const after = MemberDetailSchema.parse(
      (await shop.agent.get(`/owner/members/${id}`).expect(200)).body,
    );
    expect(after.balance).toBe(1);
  });

  it('Edit order: a new price, a chat line, and order_changed for an old version', async () => {
    const shop = await liveShop(app, 'oo-edit');
    const made = OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: ownerPayload(shop, {
              type: 'pickup',
              customer: { kind: 'guest', name: 'Ben', phone: '0917 555 1234' },
            }),
            pay: { kind: 'unpaid', amount: null },
            handedOver: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    const quote = await shop.agent
      .post('/owner/orders/quote')
      .send({
        payload: ownerPayload(shop, {
          type: 'pickup',
          lines: [
            { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 3, note: '' },
          ],
        }),
        orderId: made.orderId,
      })
      .expect(200);
    expect(quote.body.total).toBe(45000);

    const edited = OwnerOrderSchema.parse(
      (
        await shop.agent
          .put(`/owner/orders/${made.orderId}`)
          .send({
            version: 1,
            payload: ownerPayload(shop, {
              type: 'pickup',
              customer: { kind: 'guest', name: 'Ben', phone: '0917 555 1234' },
              lines: [
                { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 3, note: '' },
              ],
            }),
          })
          .expect(200)
      ).body,
    );
    expect(edited.version).toBe(2);
    expect(edited.totals.total).toBe(45000);
    expect(edited.lines[0]?.qty).toBe(3);
    expect(edited.messages.some((m) => m.kind === 'changed' && m.text?.includes('₱450'))).toBe(
      true,
    );
    await shop.agent
      .put(`/owner/orders/${made.orderId}`)
      .send({ version: 1, payload: ownerPayload(shop, { type: 'pickup' }) })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('order_changed'));
  });

  it('Edit order keeps the delivery address and pin; the rider save keeps what it is not sent (T199)', async () => {
    const shop = await liveShop(app, 'oo-address', { gcash: true });
    const current = OwnerSettingsSchema.parse(
      (await shop.agent.get('/owner/settings').expect(200)).body,
    );
    await shop.agent
      .put('/owner/settings/ordering')
      .send({ orderTypes: ['pickup', 'delivery'], rules: current.ordering.rules })
      .expect(200);
    const delivery = {
      spot: { lat: 14.6, lng: 121.05 },
      zoneId: null,
      addressLine: '12 Mabini St, Quezon City',
      houseNo: 'Unit 4',
      floor: '2nd floor',
      landmark: 'Blue gate',
    };
    const whole = 'Unit 4, 2nd floor, 12 Mabini St, Quezon City, Blue gate';
    const body = ownerPayload(shop, {
      type: 'delivery',
      paymentMethod: 'gcash',
      customer: { kind: 'guest', name: 'Ben', phone: '0917 555 1234' },
      delivery,
      deliveryFee: 5000,
    });
    const made = OwnerOrderCreatedSchema.parse(
      (
        await shop.agent
          .post('/owner/orders')
          .send({
            payload: body,
            pay: { kind: 'paid', amount: null },
            handedOver: false,
            clientKey: randomUUID(),
          })
          .expect(200)
      ).body,
    );
    const before = OwnerOrderSchema.parse(
      (await shop.agent.get(`/owner/orders/${made.orderId}`).expect(200)).body,
    );
    expect(before.deliveryAddress).toBe(whole);

    const db = app.get(Db);
    const pin = async () =>
      (
        await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
          db.tx.execute<{ lat: number; lng: number; house_no: string; landmark: string }>(
            sql`select lat, lng, house_no, landmark from public.orders where id = ${made.orderId}::uuid`,
          ),
        )
      ).rows[0];
    const lines = [
      { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 2, note: '' },
    ];
    const put = (version: number, next: OwnerOrderPayload) =>
      shop.agent.put(`/owner/orders/${made.orderId}`).send({ version, payload: next }).expect(200);

    // No address sent: everything about it stays.
    const kept = OwnerOrderSchema.parse((await put(1, { ...body, lines, delivery: null })).body);
    expect(kept.deliveryAddress).toBe(whole);
    expect(kept.totals.total).toBe(35000);
    expect(kept.dueAt).toBe(before.dueAt);
    expect(await pin()).toMatchObject({ lat: 14.6, lng: 121.05, house_no: 'Unit 4' });

    // The whole line sent back with one more hint: the pin stays and the hint is added.
    const hinted = OwnerOrderSchema.parse(
      (
        await put(2, {
          ...body,
          lines,
          delivery: {
            spot: null,
            zoneId: null,
            addressLine: whole,
            houseNo: null,
            floor: null,
            landmark: 'Ring twice',
          },
        })
      ).body,
    );
    expect(hinted.deliveryAddress).toBe(`${whole}, Ring twice`);
    expect(await pin()).toMatchObject({ lat: 14.6, lng: 121.05, house_no: 'Unit 4' });

    const save = (info: Record<string, string>) =>
      shop.agent.patch(`/owner/orders/${made.orderId}/delivery`).send(info);
    await save({ riderPhone: '0917 555 9999' }).expect(422);
    await save({ riderName: 'Jun', riderPhone: '0917 555 9999' }).expect(200);
    const linked = OwnerOrderSchema.parse(
      (await save({ trackingUrl: 'https://example.com/track/1' }).expect(200)).body,
    );
    expect(linked.rider).toMatchObject({ name: 'Jun', phone: '0917 555 9999' });
    expect(linked.trackingUrl).toBe('https://example.com/track/1');
    const cleared = OwnerOrderSchema.parse(
      (await save({ riderName: '', riderPhone: '', provider: '' }).expect(200)).body,
    );
    expect(cleared.rider).toBeNull();
    expect(cleared.trackingUrl).toBe('https://example.com/track/1');
  });

  it('changes the time of a booked pickup and words it for the customer', async () => {
    const shop = await liveShop(app, 'oo-move');
    const lines = [{ itemId: shop.itemId, qty: 1 }];
    const schedule = ScheduleSchema.parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/schedule`)
          .send({ type: 'pickup', lines })
          .expect(200)
      ).body,
    );
    const open = schedule.days.flatMap((d) => d.slots.filter((s) => s.state === 'open'));
    const first = open[0]?.at ?? null;
    const later = open[3]?.at ?? '';
    const placed = await place(shop, { scheduledAt: first });

    const moved = OwnerOrderSchema.parse(
      (
        await shop.agent
          .post(`/owner/orders/${placed.orderId}/reschedule`)
          .send({ scheduledAt: later })
          .expect(200)
      ).body,
    );
    expect(moved.scheduledAt).toBe(later);
    expect(moved.messages.at(-1)?.text).toMatch(/^Time changed to \w{3}, \w{3} \d{1,2}, /);
    const own = ScheduleSchema.parse(
      (await shop.agent.get(`/owner/orders/${placed.orderId}/schedule`).expect(200)).body,
    );
    expect(own.days.length).toBeGreaterThan(0);
  });

  it('busy and paused reach the storefront at once', async () => {
    const shop = await liveShop(app, 'oo-pause');
    const busy = OpenStateSchema.parse(
      (await shop.agent.post('/owner/pause').send({ mode: 'busy_15' }).expect(200)).body,
    );
    expect(busy.state).toBe('busy');
    const q = await phone(app)
      .post(`/s/${shop.slug}/quote`)
      .send({ ...payload(shop), clientKey: undefined })
      .expect(200);
    expect(q.body.problems.map((p: { code: string }) => p.code)).toContain('shop_busy');
    const open = OpenStateSchema.parse(
      (await shop.agent.post('/owner/pause').send({ mode: 'resume' }).expect(200)).body,
    );
    expect(open.state).toBe('open');

    const rules = await shop.agent.get('/owner/booking-rules').expect(200);
    const saved = await shop.agent
      .put('/owner/booking-rules')
      .send({ ...rules.body, ordersPerSlot: 4 })
      .expect(200);
    expect(saved.body.ordersPerSlot).toBe(4);
  });

  it('a paused plan takes no New order, a resend still gets its order, edits work, demo shops never pause (T174)', async () => {
    const shop = await liveShop(app, 'oo-plan');
    const db = app.get(Db);
    const asAdmin = (query: ReturnType<typeof sql>) =>
      db.run({ userId: null, shopId: null, role: 'admin' }, () => db.tx.execute(query));
    const order = (clientKey: string) => ({
      payload: ownerPayload(shop),
      pay: { kind: 'unpaid', amount: null },
      handedOver: false,
      clientKey,
    });
    const firstKey = randomUUID();
    const made = OwnerOrderCreatedSchema.parse(
      (await shop.agent.post('/owner/orders').send(order(firstKey)).expect(200)).body,
    );

    // Paid until 10 days ago: past the 7 days of grace, so the plan paused the shop.
    await asAdmin(sql`
      update public.tenants set trial_ends_at = null,
        paid_until = (now() at time zone 'Asia/Manila')::date - 10
      where id = ${shop.shopId}::uuid`);
    const mine = await shop.agent.get('/owner/storefront').expect(200);
    expect(mine.body).toMatchObject({ storefront: { pause: { paused: true, plan: true } } });
    await shop.agent
      .post('/owner/orders')
      .send(order(randomUUID()))
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('plan_paused'));
    // A phone resending the order it made before the pause gets that order back.
    const again = OwnerOrderCreatedSchema.parse(
      (await shop.agent.post('/owner/orders').send(order(firstKey)).expect(200)).body,
    );
    expect(again.orderId).toBe(made.orderId);
    // Orders the shop already has can still change.
    const edited = OwnerOrderSchema.parse(
      (
        await shop.agent
          .put(`/owner/orders/${made.orderId}`)
          .send({
            version: 1,
            payload: ownerPayload(shop, {
              lines: [
                { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 2, note: '' },
              ],
            }),
          })
          .expect(200)
      ).body,
    );
    expect(edited.version).toBe(2);

    // A demo shop never pauses, whatever its dates say.
    await asAdmin(sql`update public.tenants set is_demo = true where id = ${shop.shopId}::uuid`);
    await shop.agent.post('/owner/orders').send(order(randomUUID())).expect(200);
  });
});
