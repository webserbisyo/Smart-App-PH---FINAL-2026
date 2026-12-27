import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { emailDay, HomeSummarySchema, type OrderPayload } from '@smartapp/core';
import { Db } from '../../src/db/db.service.js';
import { EmailCounter } from '../../src/email/email-counter.js';
import { EmailOutbox } from '../../src/email/email-outbox.service.js';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import { OrderJobs } from '../../src/orders/order-jobs.js';
import { PUSH_OUTBOX_KEEP_DAYS, PushDelivery } from '../../src/push/push-delivery.service.js';
import { PushSender, RecordingPushSender } from '../../src/push/push-sender.js';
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

type Shop = Awaited<ReturnType<typeof liveShop>>;

const PlacedSchema = z.object({ orderId: z.string(), orderNo: z.number(), token: z.string() });
const MessageSchema = z.object({
  web_push: z.literal(8030),
  notification: z.object({ title: z.string(), body: z.string(), navigate: z.string() }),
});
const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;

/** A subscription the way a phone's browser gives it, on a real push service's address. */
function subscription(host = 'fcm.googleapis.com') {
  return {
    endpoint: `https://${host}/fcm/send/${randomUUID()}`,
    expirationTime: null,
    keys: { p256dh: `B${'a'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' },
  };
}

describe('pushes and owner emails (phase 5)', () => {
  let app: NestExpressApplication;
  let pushes: RecordingPushSender;
  let emails: RecordingEmailSender;
  let delivery: PushDelivery;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    const sender = app.get(PushSender);
    const mail = app.get(EmailSender);
    if (!(sender instanceof RecordingPushSender) || !(mail instanceof RecordingEmailSender)) {
      throw new Error('The tests run without push and email keys.');
    }
    pushes = sender;
    emails = mail;
    delivery = app.get(PushDelivery);
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  function payload(shop: Shop, over: Partial<OrderPayload> = {}) {
    return {
      type: 'pickup',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { name: 'Ana Cruz', phone: nextPhone(), email: null },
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

  /** Waits for the after-commit send, which does not hold up the answer. */
  async function until(check: () => boolean): Promise<void> {
    for (let i = 0; i < 40 && !check(); i++) await new Promise((r) => setTimeout(r, 50));
    expect(check()).toBe(true);
  }

  /** The order steps wait out the 10-second Undo; a test moves them to now. */
  async function dueNow(shopId: string): Promise<void> {
    await db.run(ADMIN, async () => {
      await db.tx.execute(
        sql`update public.push_outbox set send_after = now() where tenant_id = ${shopId}::uuid and status = 'queued'`,
      );
    });
  }

  /** The shop's queued and sent emails (T139: none for orders on Starter). */
  async function emailRows(shopId: string) {
    return db.run(ADMIN, async () => {
      const result = await db.tx.execute(
        sql`select kind from public.notification_outbox where tenant_id = ${shopId}::uuid order by created_at`,
      );
      return z
        .array(z.object({ kind: z.string() }))
        .parse(result.rows)
        .map((r) => r.kind);
    });
  }

  const settle = () => new Promise((r) => setTimeout(r, 300));

  async function outbox(shopId: string) {
    return db.run(ADMIN, async () => {
      const result = await db.tx.execute(
        sql`select kind, status, dedupe_key from public.push_outbox where tenant_id = ${shopId}::uuid order by created_at`,
      );
      return z
        .array(z.object({ kind: z.string(), status: z.string(), dedupe_key: z.string() }))
        .parse(result.rows);
    });
  }

  it('serves no key on a laptop, and refuses an address that is not a push service', async () => {
    const key = await phone(app).get('/push/key').expect(200);
    expect(key.body).toEqual({ key: null });

    const shop = await liveShop(app, 'push-bad');
    const placed = await place(shop);
    for (const endpoint of [
      'http://fcm.googleapis.com/fcm/send/x1234567',
      'https://127.0.0.1/fcm/send/x1234567',
      'https://evil.example.com/fcm/send/x1234567',
    ]) {
      await phone(app)
        .post(`/s/${shop.slug}/o/${placed.token}/push`)
        .send({ subscription: { ...subscription(), endpoint } })
        .expect(400);
    }
    // A wrong token is Not found, like the receipt itself.
    await phone(app)
      .post(`/s/${shop.slug}/o/${'x'.repeat(24)}/push`)
      .send({ subscription: subscription() })
      .expect(404);
  });

  it("stops the order's steps on a phone that turned Notify me off", async () => {
    const shop = await liveShop(app, 'push-off');
    const placed = await place(shop);
    const customer = subscription();
    const other = await place(shop);
    for (const order of [placed, other]) {
      await phone(app)
        .post(`/s/${shop.slug}/o/${order.token}/push`)
        .send({ subscription: customer })
        .expect(200);
    }
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/push/off`)
      .send({ endpoint: customer.endpoint })
      .expect(200);
    // A wrong token is Not found, like the receipt.
    await phone(app)
      .post(`/s/${shop.slug}/o/${'x'.repeat(24)}/push/off`)
      .send({ endpoint: customer.endpoint })
      .expect(404);

    for (const order of [placed, other]) {
      await shop.agent
        .post(`/owner/orders/${order.orderId}/advance`)
        .send({ toStatus: 'preparing' })
        .expect(200);
    }
    await dueNow(shop.shopId);
    const before = pushes.sent.length;
    await delivery.sendDue();
    const sent = pushes.sent
      .slice(before)
      .filter((p) => p.target.endpoint === customer.endpoint)
      .map((p) => MessageSchema.parse(JSON.parse(p.body)).notification.navigate);
    // Only the order that still has Notify me on.
    expect(sent).toEqual([`http://localhost:3000/${shop.slug}/o/${other.token}`]);
  });

  it("tells the owner's device about a new order (no email on Starter), then the customer about each step", async () => {
    const shop = await liveShop(app, 'push-steps');
    const ownerDevice = subscription('web.push.apple.com');
    await shop.agent.post('/owner/push').send({ subscription: ownerDevice }).expect(200);
    const check = await shop.agent
      .post('/owner/push/check')
      .send({ endpoint: ownerDevice.endpoint })
      .expect(200);
    expect(check.body).toEqual({ on: true });

    // Send a test alert (T153): one push to this device only, back to Settings; another address can't.
    await shop.agent
      .post('/owner/push/test')
      .send({ endpoint: ownerDevice.endpoint })
      .expect(200, { sent: true });
    const test = pushes.sent.find(
      (p) => p.target.endpoint === ownerDevice.endpoint && p.body.includes('owner-test'),
    );
    const testMessage = MessageSchema.parse(JSON.parse(test?.body ?? '{}'));
    expect(testMessage.notification.navigate).toBe('http://localhost:5173/settings/notifications');
    const stranger = subscription();
    const refused = await shop.agent
      .post('/owner/push/test')
      .send({ endpoint: stranger.endpoint })
      .expect(409);
    expect(refused.body.code).toBe('push_not_reached');

    const isAlert = (p: (typeof pushes.sent)[number]) =>
      p.target.endpoint === ownerDevice.endpoint && !p.body.includes('owner-test');
    const placed = await place(shop);
    await until(() => pushes.sent.some(isAlert));
    const alert = pushes.sent.find(isAlert);
    const alertMessage = MessageSchema.parse(JSON.parse(alert?.body ?? '{}'));
    expect(alertMessage.notification.title).toMatch(/^New order #\d{3} · ₱150$/);
    // First name only: never the full name, phone or address.
    expect(alertMessage.notification.body).toContain('Ana ·');
    expect(alertMessage.notification.body).not.toContain('Cruz');
    expect(alertMessage.notification.navigate).toBe(
      `http://localhost:5173/orders/${placed.orderId}`,
    );
    expect(alert?.options.urgency).toBe('high');
    // T139: order emails come with Pro and Business, so a Starter shop gets the push only.
    await settle();
    expect(await emailRows(shop.shopId)).toEqual([]);
    expect(emails.sent.some((m) => m.text.includes(`/orders/${placed.orderId}`))).toBe(false);

    // Notify me on the receipt; asking twice keeps one row.
    const customer = subscription();
    for (let i = 0; i < 2; i++) {
      await phone(app)
        .post(`/s/${shop.slug}/o/${placed.token}/push`)
        .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14)')
        .send({ subscription: customer })
        .expect(200);
    }

    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'preparing' })
      .expect(200);
    // Not yet: the push waits out the owner's 10-second Undo. sendDue covers every shop, and a push left by an
    // earlier test file can come due right now, so look at this customer's phone, not at the count.
    await delivery.sendDue();
    expect(pushes.sent.filter((p) => p.target.endpoint === customer.endpoint)).toEqual([]);
    await dueNow(shop.shopId);
    const before = pushes.sent.length;
    await delivery.sendDue();
    const step = pushes.sent.slice(before).find((p) => p.target.endpoint === customer.endpoint);
    const stepMessage = MessageSchema.parse(JSON.parse(step?.body ?? '{}'));
    expect(stepMessage.notification.body).toMatch(/^Order #\d{3} was accepted/);
    expect(stepMessage.notification.navigate).toBe(
      `http://localhost:3000/${shop.slug}/o/${placed.token}`,
    );
    expect(step?.options).toEqual({
      ttl: 3600,
      urgency: 'high',
      topic: placed.orderId.replace(/-/g, ''),
    });

    // A step taken back within 10 seconds never sends.
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'ready' })
      .expect(200);
    await shop.agent.post(`/owner/orders/${placed.orderId}/recall`).send({}).expect(200);
    await dueNow(shop.shopId);
    // This customer's phone only: another test file's push can come due in the same moment.
    const sentToCustomer = () =>
      pushes.sent.filter((p) => p.target.endpoint === customer.endpoint).length;
    const beforeUndo = sentToCustomer();
    await delivery.sendDue();
    expect(sentToCustomer()).toBe(beforeUndo);
    const rows = await outbox(shop.shopId);
    expect(rows.map((r) => [r.kind, r.status])).toEqual([
      ['owner_new_order', 'sent'],
      ['order_status', 'sent'],
      ['order_status', 'failed'],
    ]);

    // The phone dropped the subscription (410): it goes, and so does its link to the order.
    pushes.answer = 'gone';
    try {
      await shop.agent
        .post(`/owner/orders/${placed.orderId}/advance`)
        .send({ toStatus: 'ready' })
        .expect(200);
      await dueNow(shop.shopId);
      await delivery.sendDue();
    } finally {
      pushes.answer = 'sent';
    }
    const left = await db.run(ADMIN, async () => {
      const result = await db.tx.execute(
        sql`select count(*)::int as n from public.push_subscriptions where endpoint = ${customer.endpoint}`,
      );
      return z.array(z.object({ n: z.number() })).parse(result.rows)[0]?.n;
    });
    expect(left).toBe(0);

    // Alerts off on this device.
    await shop.agent.post('/owner/push/off').send({ endpoint: ownerDevice.endpoint }).expect(200);
    const off = await shop.agent
      .post('/owner/push/check')
      .send({ endpoint: ownerDevice.endpoint })
      .expect(200);
    expect(off.body).toEqual({ on: false });
  });

  it('tells the owner about a payment photo and the customer about a No and a Yes', async () => {
    const shop = await liveShop(app, 'push-pay', { gcash: true });
    const ownerDevice = subscription();
    await shop.agent.post('/owner/push').send({ subscription: ownerDevice }).expect(200);
    const placed = await place(shop, { paymentMethod: 'gcash' });
    const customer = subscription('updates.push.services.mozilla.com');
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/push`)
      .send({ subscription: customer })
      .expect(200);

    const room = z
      .object({ uploadUrl: z.string(), path: z.string() })
      .parse(
        (
          await phone(app)
            .post(`/s/${shop.slug}/o/${placed.token}/proof-upload`)
            .send({})
            .expect(200)
        ).body,
      );
    await fetch(room.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/webp' },
      body: WEBP,
    });
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/proof`)
      .send({ method: 'gcash', referenceNo: '5551112222', path: room.path })
      .expect(200);
    await until(() =>
      pushes.sent.some(
        (p) =>
          p.target.endpoint === ownerDevice.endpoint && p.body.includes('Payment photo to check'),
      ),
    );
    await settle();
    expect(await emailRows(shop.shopId)).toEqual([]);

    await shop.agent
      .post(`/owner/payments/${placed.orderId}/review`)
      .send({ approve: false, rejectReason: 'Amount is short' })
      .expect(200);
    await until(() =>
      pushes.sent.some(
        (p) => p.target.endpoint === customer.endpoint && p.body.includes('was not approved'),
      ),
    );

    // A second photo, approved: the customer hears "Payment received" (T147).
    const again = z
      .object({ uploadUrl: z.string(), path: z.string() })
      .parse(
        (
          await phone(app)
            .post(`/s/${shop.slug}/o/${placed.token}/proof-upload`)
            .send({})
            .expect(200)
        ).body,
      );
    await fetch(again.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/webp' },
      body: WEBP,
    });
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/proof`)
      .send({ method: 'gcash', referenceNo: '5551113333', path: again.path })
      .expect(200);
    await shop.agent
      .post(`/owner/payments/${placed.orderId}/review`)
      .send({ approve: true })
      .expect(200);
    await until(() =>
      pushes.sent.some(
        (p) => p.target.endpoint === customer.endpoint && p.body.includes('Payment received'),
      ),
    );
  });

  it('emails orders on Pro, counts each email and stops the extras at 95 a day (T139)', async () => {
    const shop = await liveShop(app, 'email-pro');
    const counter = app.get(EmailCounter);
    const tier = vi.spyOn(app.get(EmailOutbox), 'planTier').mockResolvedValue('pro');
    const day = emailDay(new Date());
    const setCount = (n: number) =>
      db.run(ADMIN, async () => {
        await db.tx.execute(sql`
          insert into public.email_sends (day, sent) values (${day}::date, ${n})
          on conflict (day) do update set sent = ${n}`);
      });
    const start = await counter.sentOn();
    try {
      await setCount(10);
      const placed = await place(shop);
      await until(() => emails.sent.some((m) => m.text.includes(`/orders/${placed.orderId}`)));
      const mail = emails.sent.find((m) => m.text.includes(`/orders/${placed.orderId}`));
      expect(mail?.to).toBe(shop.email.toLowerCase());
      expect(mail?.subject).toContain(`new order #${String(placed.orderNo).padStart(3, '0')}`);
      expect(mail?.text).not.toContain('Ana');
      await settle();
      expect(await counter.sentOn()).toBe(11);

      // Near Resend's 100 the order emails stop, so login codes keep their room.
      await setCount(95);
      const late = await place(shop);
      await settle();
      expect(emails.sent.some((m) => m.text.includes(`/orders/${late.orderId}`))).toBe(false);
      expect(await emailRows(shop.shopId)).toEqual(['new_order']);
    } finally {
      tier.mockRestore();
      await setCount(start);
    }
  });

  it('shows the email count to the founder and the alerts nudge to an owner (T139)', async () => {
    const shop = await liveShop(app, 'email-home');
    const prefs = z
      .object({ orderEmails: z.boolean() })
      .parse((await shop.agent.get('/owner/notifications').expect(200)).body);
    expect(prefs.orderEmails).toBe(false);
    const before = HomeSummarySchema.parse((await shop.agent.get('/owner/home').expect(200)).body);
    expect(before.alertDevices).toBe(0);
    await shop.agent.post('/owner/push').send({ subscription: subscription() }).expect(200);
    const after = HomeSummarySchema.parse((await shop.agent.get('/owner/home').expect(200)).body);
    expect(after.alertDevices).toBe(1);
  });

  it("sends a member's new orders to their phone without Notify me, and stops when they turn it off (T145)", async () => {
    const shop = await liveShop(app, 'push-member');
    await shop.agent
      .put('/owner/stamp-card')
      .send({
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
      })
      .expect(200);
    const email = uniqueEmail('rosa');
    const member = phone(app);
    await member.post('/auth/member/code').send({ email }).expect(200);
    await member
      .post('/auth/member/verify')
      .send({ email, code: await latestCode(email, /code/i) })
      .expect(200);
    const joined = await member
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Rosa', phone: nextPhone() })
      .expect(200);
    const rosaPhone = subscription();
    await welcomeOn(member, shop.slug, rosaPhone);

    // An order from the storefront: no Notify me tap, the receipt still shows On from the server.
    const placed = PlacedSchema.parse(
      (await member.post(`/s/${shop.slug}/orders`).send(payload(shop)).expect(200)).body,
    );
    const check = (token: string, endpoint: string) =>
      phone(app).post(`/s/${shop.slug}/o/${token}/push/check`).send({ endpoint }).expect(200);
    expect((await check(placed.token, rosaPhone.endpoint)).body).toEqual({ on: true });
    expect((await check(placed.token, subscription().endpoint)).body).toEqual({ on: false });
    await phone(app)
      .post(`/s/${shop.slug}/o/${'x'.repeat(24)}/push/check`)
      .send({ endpoint: rosaPhone.endpoint })
      .expect(404);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'preparing' })
      .expect(200);
    await dueNow(shop.shopId);
    let before = pushes.sent.length;
    await delivery.sendDue();
    expect(
      pushes.sent.slice(before).filter((p) => p.target.endpoint === rosaPhone.endpoint),
    ).toHaveLength(1);
    // Notify me off on this receipt still wins for this order.
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/push/off`)
      .send({ endpoint: rosaPhone.endpoint })
      .expect(200);
    expect((await check(placed.token, rosaPhone.endpoint)).body).toEqual({ on: false });

    // A walk-in the owner hands over for her: the stamp push reaches her phone too.
    const found = await shop.agent
      .get(`/owner/members/find?code=${encodeURIComponent(String(joined.body.memberCode))}`)
      .expect(200);
    const memberId = z.string().parse(found.body.customerId);
    await shop.agent
      .post('/owner/orders')
      .send({
        payload: {
          type: 'walk_in',
          scheduledAt: null,
          lines: [
            { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' },
          ],
          customer: { kind: 'member', memberId },
          delivery: null,
          deliveryFee: null,
          paymentMethod: 'cash',
          paymentAccountId: null,
          note: null,
          useReward: false,
          override: false,
        },
        pay: { kind: 'paid', amount: null },
        handedOver: true,
        clientKey: randomUUID(),
      })
      .expect(200);
    await dueNow(shop.shopId);
    before = pushes.sent.length;
    await delivery.sendDue();
    const stamped = pushes.sent
      .slice(before)
      .filter((p) => p.target.endpoint === rosaPhone.endpoint)
      .map((p) => MessageSchema.parse(JSON.parse(p.body)).notification.body);
    expect(stamped).toHaveLength(1);
    expect(stamped[0]).toMatch(/stamp/i);

    // Account › Turn off on this phone: the phone goes, so the next order reaches nothing and news is off.
    await phone(app)
      .post(`/s/${shop.slug}/push/off`)
      .send({ endpoint: rosaPhone.endpoint })
      .expect(200);
    const next = PlacedSchema.parse(
      (await member.post(`/s/${shop.slug}/orders`).send(payload(shop)).expect(200)).body,
    );
    expect((await check(next.token, rosaPhone.endpoint)).body).toEqual({ on: false });
    expect(
      (
        await phone(app)
          .post(`/s/${shop.slug}/push/news/check`)
          .send({ endpoint: rosaPhone.endpoint })
          .expect(200)
      ).body,
    ).toEqual({ news: false });
    // Turn on again from Account: kept as hers, so her next order reaches it again.
    await member.post(`/s/${shop.slug}/push/on`).send({ subscription: rosaPhone }).expect(200);
    const third = PlacedSchema.parse(
      (await member.post(`/s/${shop.slug}/orders`).send(payload(shop)).expect(200)).body,
    );
    expect((await check(third.token, rosaPhone.endpoint)).body).toEqual({ on: true });
    // Never an address that is not a push service.
    await member
      .post(`/s/${shop.slug}/push/on`)
      .send({ subscription: { ...subscription(), endpoint: 'https://evil.example.com/x1234567' } })
      .expect(400);
  });

  it('clears sent and failed pushes after 30 days, never waiting ones (T145)', async () => {
    const shop = await liveShop(app, 'push-purge');
    const placed = await place(shop);
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/push`)
      .send({ subscription: subscription() })
      .expect(200);
    for (const toStatus of ['preparing', 'ready']) {
      await shop.agent
        .post(`/owner/orders/${placed.orderId}/advance`)
        .send({ toStatus })
        .expect(200);
    }
    await dueNow(shop.shopId);
    await delivery.sendDue();
    const old = `${PUSH_OUTBOX_KEEP_DAYS + 1} days`;
    await db.run(ADMIN, async () => {
      await db.tx.execute(
        sql`update public.push_outbox set created_at = now() - ${old}::interval where tenant_id = ${shop.shopId}::uuid`,
      );
    });
    const rows = await outbox(shop.shopId);
    expect(rows.filter((r) => r.status === 'sent').length).toBeGreaterThan(0);
    // One more step that has not gone yet (it waits out the Undo).
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/advance`)
      .send({ toStatus: 'completed' })
      .expect((res) => expect([200, 409]).toContain(res.status));
    const waiting = (await outbox(shop.shopId)).filter((r) => r.status === 'queued').length;
    expect(await delivery.purgeOld()).toBeGreaterThan(0);
    const left = await outbox(shop.shopId);
    expect(left.every((r) => r.status === 'queued')).toBe(true);
    expect(left).toHaveLength(waiting);
  });

  it('expires an unpaid transfer past its time and tells the phone', async () => {
    const shop = await liveShop(app, 'push-expire', { gcash: true });
    const placed = await place(shop, { paymentMethod: 'gcash' });
    const customer = subscription();
    await phone(app)
      .post(`/s/${shop.slug}/o/${placed.token}/push`)
      .send({ subscription: customer })
      .expect(200);
    await db.run(ADMIN, async () => {
      await db.tx.execute(
        sql`update public.orders set pay_by = now() - interval '1 minute' where id = ${placed.orderId}::uuid`,
      );
    });
    await app.get(OrderJobs).expireUnpaid();
    const receipt = await phone(app).get(`/s/${shop.slug}/o/${placed.token}`).expect(200);
    expect(receipt.body.status).toBe('expired');
    // Once only: a second run finds nothing to do.
    expect(await app.get(OrderJobs).expireUnpaid()).toBe(0);
    await dueNow(shop.shopId);
    await delivery.sendDue();
    expect(
      pushes.sent.some(
        (p) => p.target.endpoint === customer.endpoint && p.body.includes('did not come in time'),
      ),
    ).toBe(true);
  });
});
