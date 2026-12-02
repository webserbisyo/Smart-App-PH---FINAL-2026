import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AdminShopDetailSchema, PlanSchema, TrackingSummarySchema } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Db } from '../../src/db/db.service.js';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import { MetaGraph, RecordingMetaGraph } from '../../src/platform/meta-graph.js';
import { PlanJobs } from '../../src/platform/plan-jobs.js';
import {
  admin,
  latestCode,
  liveShop,
  makeAccount,
  nextPhone,
  ownerWithShop,
  PASSWORD,
  phone,
  shopInput,
  signedIn,
  uniqueEmail,
  upload,
  welcomeOn,
} from './support.js';

/**
 * Pre-launch audit (2026-11-30): scenarios that try to break the API. Each test states the behaviour we want.
 * The findings they first caught (Report 1: M1 = A2, M3 = A1, S1 = A3, S2 = A4, S3 = A5, S4 = A8, S7 = B1) are
 * fixed in T132 (docs/audits/prelaunch-audit-2026-11-30.md), so every test here must pass. A10 (one sign-up lead per person) came after the reports.
 */
const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;
const Placed = z.object({ orderId: z.string(), orderNo: z.number(), token: z.string() });
const N = z.array(z.object({ n: z.coerce.number() }));

describe('audit: Super Admin and plan scenarios', () => {
  let app: NestExpressApplication;
  let db: Db;
  let adminAgent: Awaited<ReturnType<typeof signedIn>>;
  const asAdmin = <T>(fn: () => Promise<T>) => db.run(ADMIN, fn);
  const count = async (query: ReturnType<typeof sql>) =>
    asAdmin(async () => N.parse((await db.tx.execute(query)).rows)[0]?.n ?? -1);

  const sendPayment = async (
    agent: Awaited<ReturnType<typeof ownerWithShop>>['agent'],
    months = 1,
  ) => {
    const proof = await upload(agent, 'plan_proof');
    return PlanSchema.parse(
      (
        await agent
          .post('/owner/plan/payments')
          .send({
            months,
            method: 'gcash',
            reference: `AUD${randomUUID().slice(0, 8)}`,
            proofPath: proof.ref,
          })
          .expect(201)
      ).body,
    );
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MetaGraph)
      .useValue(new RecordingMetaGraph(true))
      .overrideProvider(EmailSender)
      .useValue(new RecordingEmailSender())
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(Db);
    const email = uniqueEmail('auditfounder');
    const id = await makeAccount(email, 'Audit Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    adminAgent = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('A1 close at period end: the shop still takes orders on its last paid day', async () => {
    const shop = await liveShop(app, 'LastDay');
    await asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set paid_until = (now() at time zone 'Asia/Manila')::date, trial_ends_at = null
        where id = ${shop.shopId}::uuid`),
    );
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/close`)
      .send({ reason: 'not_paying', when: 'period_end', note: null })
      .expect(200);
    // Paid through today: the page must still open today.
    const res = await phone(app).get(`/s/${shop.slug}`);
    expect(res.status).toBe(200);
  });

  it('A2 Tracking "by ad" counts each shop once, however many payments it has', async () => {
    const campaign = `audit-${randomUUID().slice(0, 6)}`;
    const shop = await liveShop(app, 'ByAd');
    await asAdmin(async () => {
      await db.tx.execute(
        sql`update public.tenants set campaign = ${campaign} where id = ${shop.shopId}::uuid`,
      );
      for (let i = 0; i < 3; i++)
        await db.tx.execute(sql`
          insert into public.plan_payments (tenant_id, months, amount, method, reference, status, covers_until,
            recorded_by, decided_at)
          values (${shop.shopId}::uuid, 1, 39900, 'cash', ${`AUDBYAD${randomUUID().slice(0, 8)}`},
            'approved', current_date + 30, ${shop.userId}::uuid, now())`);
    });
    const tracking = TrackingSummarySchema.parse(
      (await adminAgent.get('/admin/tracking').expect(200)).body,
    );
    const row = tracking.byAd.find((r) => r.campaign === campaign);
    expect(row).toMatchObject({ signedUp: 1, live: 1, paying: 1 });
  });

  it('A3 two taps on Approve at once: one approval, one chat line, one Activity line', async () => {
    const owner = await ownerWithShop(app, 'DoubleTap');
    await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200);
    const plan = await sendPayment(owner.agent);
    const id = plan.pending?.id ?? '';
    const tap = () =>
      adminAgent
        .post(`/admin/shops/${owner.shopId}/payments/${id}/review`)
        .send({ verdict: 'approve', amount: null, amountReason: null });
    const [a, b] = await Promise.all([tap(), tap()]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(
      await count(sql`select count(*) as n from public.billing_messages
        where tenant_id = ${owner.shopId}::uuid and kind = 'approved'`),
    ).toBe(1);
    expect(
      await count(sql`select count(*) as n from public.shop_activity
        where tenant_id = ${owner.shopId}::uuid and kind = 'payment_approved'`),
    ).toBe(1);
  });

  it("A4 a real shop never takes a demo shop's link (it would get the demo's icons)", async () => {
    const email = uniqueEmail('tala');
    await makeAccount(email);
    const agent = await signedIn(app, email);
    await asAdmin(() =>
      db.tx.execute(
        sql`update public.tenants set slug = slug || '-old' where slug = 'tala-apparel'`,
      ),
    );
    const input = shopInput('Tala Apparel', 'retail');
    await agent.post('/signup/shop').send(input).expect(201);
    const shop = z
      .object({ shop: z.object({ slug: z.string() }) })
      .parse((await agent.get('/owner/shop').expect(200)).body);
    expect(shop.shop.slug).not.toBe('tala-apparel');
  });

  it('A5 an owner who pays while still setting up keeps the free trial after going live', async () => {
    const owner = await ownerWithShop(app, 'EarlyPayer');
    const plan = await sendPayment(owner.agent);
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${plan.pending?.id ?? ''}/review`)
      .send({ verdict: 'approve', amount: null, amountReason: null })
      .expect(200);
    const live = AdminShopDetailSchema.parse(
      (await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200)).body,
    );
    // 14 free days + 1 paid month from going live: at least 40 days from today.
    const paidUntil = live.paidUntil ?? '';
    const days = (Date.parse(paidUntil) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(40);
  });

  it('A6 Super Admin Today counts match a count straight from the database', async () => {
    const today = z
      .object({ liveShops: z.number(), payingShops: z.number() })
      .parse((await adminAgent.get('/admin/today').expect(200)).body);
    const live = await count(sql`select count(*) as n from public.tenants
      where stage = 'live' and not is_demo and not is_test`);
    expect(today.liveShops).toBe(live);
  });

  it('A7 stale sign-ups: 181 days old go, 179 days old stay (D6)', async () => {
    // As the database owner: the API roles may not back-date a lead.
    const pgc = new pg.Client({ connectionString: process.env['DATABASE_URL'] });
    await pgc.connect();
    const make = async (days: number) => {
      const r = await pgc.query<{ id: string }>(
        `insert into public.signup_leads (full_name, email, phone, channel, terms_version, created_at)
         values ('Old Lead', $1, '+639171234567', 'direct', '2026-11', now() - make_interval(days => $2)) returning id`,
        [uniqueEmail('lead'), days],
      );
      return r.rows[0]?.id ?? '';
    };
    const ids = { old: await make(181), young: await make(179) };
    await pgc.end();
    await app.get(PlanJobs).staleLeads();
    expect(
      await count(sql`select count(*) as n from public.signup_leads where id = ${ids.old}::uuid`),
    ).toBe(0);
    expect(
      await count(sql`select count(*) as n from public.signup_leads where id = ${ids.young}::uuid`),
    ).toBe(1);
  });

  it('A8 a shop paused for not paying shows up in Needs you', async () => {
    const shop = await liveShop(app, 'PausedNeed');
    await asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set paid_until = (now() at time zone 'Asia/Manila')::date - 20, trial_ends_at = null
        where id = ${shop.shopId}::uuid`),
    );
    const today = z
      .object({ needs: z.array(z.object({ shopId: z.string().nullable(), kind: z.string() })) })
      .parse((await adminAgent.get('/admin/today').expect(200)).body);
    expect(today.needs.some((n) => n.shopId === shop.shopId)).toBe(true);
  });

  it('A9 Create a shop for a client: a failed set-password email still leaves a way to retry', async () => {
    // Two creates for the same email: the second must not leave the founder stuck on "email taken" with
    // no shop made; it should answer the existing shop or a clear code.
    const email = uniqueEmail('client');
    const body = {
      fullName: 'Client Owner',
      email,
      phone: '+639171234567',
      shopName: `Client ${randomUUID().slice(0, 4)}`,
      kind: 'food',
      city: 'Pasig',
    };
    const first = await adminAgent.post('/admin/shops').send(body);
    const second = await adminAgent.post('/admin/shops').send(body);
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.code).toBeDefined();
  });

  it('A10 one lead per person: Next again or starting over updates it, and finishing claims it', async () => {
    const email = uniqueEmail('lead-once');
    const lead = (over: Record<string, unknown>) => ({
      fullName: 'Lead Once',
      email,
      phone: '+639171234567',
      termsVersion: '2026-11',
      source: { channel: 'facebook_ad', campaign: 'nov-video' },
      eventId: `lead-${randomUUID()}`,
      fbp: null,
      fbc: null,
      pageUrl: 'http://localhost:5173/signup',
      ...over,
    });
    const first = await phone(app).post('/signup/leads').send(lead({})).expect(201);
    // Another browser, a new name and mobile, no ad: the same lead.
    const again = await phone(app)
      .post('/signup/leads')
      .send(
        lead({
          fullName: 'Lead Again',
          phone: '+639181234567',
          source: { channel: 'direct', campaign: null },
        }),
      )
      .expect(201);
    expect(first.body.isNew).toBe(true);
    expect(again.body).toEqual({ leadId: first.body.leadId, isNew: false });
    expect(
      await count(sql`select count(*) as n from public.signup_leads where email = ${email}`),
    ).toBe(1);
    expect(
      await count(sql`select count(*) as n from public.signup_leads
        where email = ${email} and full_name = 'Lead Again' and phone = '+639181234567' and channel = 'facebook_ad'`),
    ).toBe(1);
    expect(
      await count(sql`select count(*) as n from public.track_events
        where name = 'Lead' and lead_id = ${first.body.leadId}::uuid`),
    ).toBe(1);

    // Finishing on a page that lost the lead id still claims it (the confirmed email).
    const agent = phone(app);
    await agent
      .post('/auth/sign-up')
      .set('x-smartapp', '1')
      .send({ fullName: 'Lead Again', email })
      .expect(200);
    const code = await latestCode(email, /code/i);
    await agent
      .post('/auth/sign-up/verify')
      .set('x-smartapp', '1')
      .send({ email, code })
      .expect(200);
    await agent
      .post('/signup/shop')
      .set('x-smartapp', '1')
      .send(shopInput('Lead Once Shop', 'food', null, PASSWORD))
      .expect(201);
    expect(
      await count(
        sql`select count(*) as n from public.signup_leads where email = ${email} and tenant_id is null`,
      ),
    ).toBe(0);
  });
});

describe('audit: members, stamps and orders', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(email: string) {
    const agent = phone(app);
    await agent.post('/auth/member/code').send({ email }).expect(200);
    const code = await latestCode(email, /code/i);
    await agent.post('/auth/member/verify').send({ email, code }).expect(200);
    return agent;
  }

  function order(shop: Awaited<ReturnType<typeof liveShop>>, over: Record<string, unknown> = {}) {
    return {
      type: 'pickup',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { name: 'Guest Buyer', phone: nextPhone(), email: null },
      delivery: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      clientKey: randomUUID(),
      ...over,
    };
  }

  it("B1 someone else's receipt link can't move a guest order onto my card", async () => {
    const shop = await liveShop(app, 'TokenJoin');
    await db.run(ADMIN, () =>
      db.tx.execute(sql`
        insert into public.stamp_cards (tenant_id, status, stamps_needed, welcome_stamps, max_earned, period,
          reward_kind, reward_amount, reward_title)
        values (${shop.shopId}::uuid, 'on', 4, 1, null, null, 'discount', 5000, '₱50 off')`),
    );
    const guest = Placed.parse(
      (await phone(app).post(`/s/${shop.slug}/orders`).send(order(shop)).expect(200)).body,
    );
    const other = await member(uniqueEmail('other'));
    await other
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Other Person', phone: nextPhone(), orderToken: guest.token })
      .expect(200);
    const linked = await db.run(ADMIN, async () => {
      const r = await db.tx.execute(
        sql`select member_id from public.orders where id = ${guest.orderId}::uuid`,
      );
      return z.array(z.object({ member_id: z.string().nullable() })).parse(r.rows)[0]?.member_id;
    });
    // The guest typed a different phone number: their order should not join a stranger's card.
    expect(linked).toBeNull();
  });

  it('B2 a cancelled order that used the reward gives the stamps back once', async () => {
    const shop = await liveShop(app, 'RewardBack');
    await db.run(ADMIN, () =>
      db.tx.execute(sql`
        insert into public.stamp_cards (tenant_id, status, stamps_needed, welcome_stamps, max_earned, period,
          reward_kind, reward_amount, reward_title)
        values (${shop.shopId}::uuid, 'on', 4, 1, null, null, 'discount', 5000, '₱50 off')`),
    );
    const email = uniqueEmail('reward');
    const agent = await member(email);
    const mobile = nextPhone();
    await agent
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Rina Cruz', phone: mobile })
      .expect(200);
    await welcomeOn(agent, shop.slug);
    await db.run(ADMIN, () =>
      db.tx.execute(sql`
        insert into public.stamp_entries (tenant_id, member_id, kind, delta, reason_category)
        select tenant_id, id, 'given', 3, 'goodwill' from public.members
        where tenant_id = ${shop.shopId}::uuid and email = ${email}`),
    );
    const placed = Placed.parse(
      (
        await agent
          .post(`/s/${shop.slug}/orders`)
          .send(
            order(shop, { customer: { name: 'Rina Cruz', phone: mobile, email }, useReward: true }),
          )
          .expect(200)
      ).body,
    );
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body.balance).toBe(0);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/cancel`)
      .send({ reason: 'Out of buns' })
      .expect(200);
    await shop.agent
      .post(`/owner/orders/${placed.orderId}/cancel`)
      .send({ reason: 'Again' })
      .expect(409);
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body.balance).toBe(4);
  });
  it('B3 a huge total (price typo x qty) is a clear answer, never a server error', async () => {
    const shop = await liveShop(app, 'BigTotal');
    await db.run(ADMIN, async () => {
      await db.tx.execute(
        sql`update public.items set base_price = 900000000 where id = ${shop.itemId}::uuid`,
      );
    });
    const body = order(shop, {
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 5, note: '' }],
    });
    const quote = await phone(app).post(`/s/${shop.slug}/quote`).send(body);
    const placed = await phone(app).post(`/s/${shop.slug}/orders`).send(body);
    expect(quote.status).toBeLessThan(500);
    expect(placed.status).toBeLessThan(500);
  });
});
