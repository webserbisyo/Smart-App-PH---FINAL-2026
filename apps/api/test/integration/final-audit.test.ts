import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AdminShopDetailSchema, PlanSchema } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Db } from '../../src/db/db.service.js';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import { MetaGraph, RecordingMetaGraph } from '../../src/platform/meta-graph.js';
import {
  admin,
  latestCode,
  liveShop,
  makeAccount,
  ownerWithShop,
  PASSWORD,
  phone,
  shopInput,
  signedIn,
  uniqueEmail,
  upload,
} from './support.js';

/**
 * Final Super Admin audit (2026-11-30, fixed in T134). Each test states the behaviour we want; the F-number
 * is the finding in docs/audits/super-admin-final-audit-2026-11-30.md. All of them failed before the fixes.
 */
const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;
const N = z.array(z.object({ n: z.coerce.number() }));
const Day = z.array(z.object({ d: z.string().nullable() }));
const plusMonths = (day: string, months: number) => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};
const plusDays = (day: string, days: number) => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
const daysFrom = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

describe('final audit: Super Admin', () => {
  let app: NestExpressApplication;
  let db: Db;
  let meta: RecordingMetaGraph;
  let adminAgent: Awaited<ReturnType<typeof signedIn>>;
  const asAdmin = <T>(fn: () => Promise<T>) => db.run(ADMIN, fn);
  const count = async (query: ReturnType<typeof sql>) =>
    asAdmin(async () => N.parse((await db.tx.execute(query)).rows)[0]?.n ?? -1);
  const paidUntil = async (shopId: string) =>
    asAdmin(
      async () =>
        Day.parse(
          (
            await db.tx.execute(
              sql`select paid_until::text as d from public.tenants where id = ${shopId}::uuid`,
            )
          ).rows,
        )[0]?.d ?? null,
    );
  const setPaid = (shopId: string, days: number) =>
    asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set trial_ends_at = null,
          paid_until = (now() at time zone 'Asia/Manila')::date + ${days}::int
        where id = ${shopId}::uuid`),
    );
  const sendPayment = async (agent: Awaited<ReturnType<typeof ownerWithShop>>['agent']) => {
    const proof = await upload(agent, 'plan_proof');
    return PlanSchema.parse(
      (
        await agent
          .post('/owner/plan/payments')
          .send({
            months: 1,
            method: 'gcash',
            reference: `FIN${randomUUID().slice(0, 8)}`,
            proofPath: proof.ref,
          })
          .expect(201)
      ).body,
    );
  };
  const approve = (shopId: string, paymentId: string) =>
    adminAgent
      .post(`/admin/shops/${shopId}/payments/${paymentId}/review`)
      .send({ verdict: 'approve', amount: null, amountReason: null });
  const record = (shopId: string, reference = `REC${randomUUID().slice(0, 8)}`) =>
    adminAgent
      .post(`/admin/shops/${shopId}/payments`)
      .send({ months: 1, method: 'cash', reference, amount: 39900, note: null });

  beforeAll(async () => {
    meta = new RecordingMetaGraph(true);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MetaGraph)
      .useValue(meta)
      .overrideProvider(EmailSender)
      .useValue(new RecordingEmailSender())
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(Db);
    const email = uniqueEmail('finalfounder');
    const id = await makeAccount(email, 'Final Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    adminAgent = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------------------------------------------------------- Today and Needs you

  it('F1 a shop whose free trial ran out unpaid shows in Needs you', async () => {
    const grace = await liveShop(app, 'TrialOverdue');
    const paused = await liveShop(app, 'TrialPaused');
    await asAdmin(async () => {
      await db.tx.execute(sql`update public.tenants set trial_ends_at = now() - interval '3 days'
        where id = ${grace.shopId}::uuid`);
      await db.tx.execute(sql`update public.tenants set trial_ends_at = now() - interval '12 days'
        where id = ${paused.shopId}::uuid`);
    });
    const today = z
      .object({
        needs: z.array(z.object({ shopId: z.string().nullable(), kind: z.string() })),
        // T139: the day's emails against Resend's free 100.
        emails: z.object({ sent: z.number().int().min(0), limit: z.literal(100) }),
      })
      .parse((await adminAgent.get('/admin/today').expect(200)).body);
    const ids = today.needs.map((n) => n.shopId);
    expect(ids).toContain(grace.shopId);
    expect(ids).toContain(paused.shopId);
  });

  it('F2 Today and the Shops "Needs you" chip name the same shops', async () => {
    const today = z
      .object({ needs: z.array(z.object({ shopId: z.string().nullable() })) })
      .parse((await adminAgent.get('/admin/today').expect(200)).body);
    const list = z
      .object({
        rows: z.array(z.object({ id: z.string() })),
        counts: z.record(z.string(), z.number()),
      })
      .parse((await adminAgent.get('/admin/shops?filter=needs_you').expect(200)).body);
    const fromToday = new Set(today.needs.map((n) => n.shopId).filter((id) => id !== null));
    const fromChip = new Set(list.rows.map((r) => r.id));
    expect([...fromChip].filter((id) => !fromToday.has(id))).toEqual([]);
    expect([...fromToday].filter((id) => !fromChip.has(id))).toEqual([]);
  });

  it('F19 the funnel never counts our own test events as visits', async () => {
    const visits = async () =>
      z
        .object({ funnel: z.object({ visits: z.number() }) })
        .parse((await adminAgent.get('/admin/today').expect(200)).body).funnel.visits;
    const before = await visits();
    await adminAgent.post('/admin/tracking/test').send({}).expect(200);
    await adminAgent.post('/admin/tracking/test').send({}).expect(200);
    expect(await visits()).toBe(before);
    // Meta refuses an event with no customer details (review 12-14 #3): the test event has a made-up one.
    expect(
      await count(sql`select count(*) as n from public.track_events
        where event_id like 'pv:test-%' and user_data ? 'em' and user_data ? 'external_id'
          and created_at > now() - interval '1 minute'`),
    ).toBeGreaterThanOrEqual(2);
  });

  // ---------------------------------------------------------------- payments, Undo and dates

  it('F5 Undo approval keeps extra days given after the approval', async () => {
    const owner = await ownerWithShop(app, 'UndoExtra');
    await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200);
    await setPaid(owner.shopId, 5);
    const base = await paidUntil(owner.shopId);
    const plan = await sendPayment(owner.agent);
    await approve(owner.shopId, plan.pending?.id ?? '').expect(200);
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/extra-days`)
      .send({ days: 7, reason: 'Sorry for the outage' })
      .expect(200);
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${plan.pending?.id ?? ''}/undo`)
      .send({})
      .expect(200);
    expect(await paidUntil(owner.shopId)).toBe(plusDays(base ?? '', 7));
  });

  it('F6 Undo approval never takes back a payment recorded after it', async () => {
    const owner = await ownerWithShop(app, 'UndoRecord');
    await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200);
    await setPaid(owner.shopId, 5);
    const base = await paidUntil(owner.shopId);
    const plan = await sendPayment(owner.agent);
    await approve(owner.shopId, plan.pending?.id ?? '').expect(200);
    await record(owner.shopId).expect(201);
    const beforeUndo = (await paidUntil(owner.shopId)) ?? '';
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${plan.pending?.id ?? ''}/undo`)
      .send({})
      .expect(200);
    // Only the approved month comes off; the recorded month stays (not back to base).
    const added = daysFrom(base ?? '', plusMonths(base ?? '', 1));
    expect(await paidUntil(owner.shopId)).toBe(plusDays(beforeUndo, -added));
    expect(await paidUntil(owner.shopId)).not.toBe(base);
  });

  it('F7 Approve and Record a payment at the same moment both add their month', async () => {
    const owner = await ownerWithShop(app, 'RaceMonths');
    await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200);
    await setPaid(owner.shopId, 5);
    const base = await paidUntil(owner.shopId);
    const plan = await sendPayment(owner.agent);
    const [a, b] = await Promise.all([
      approve(owner.shopId, plan.pending?.id ?? ''),
      record(owner.shopId),
    ]);
    expect([a.status, b.status]).toEqual([200, 201]);
    expect(await paidUntil(owner.shopId)).toBe(plusMonths(base ?? '', 2));
  });

  it('F7b two Give extra days at the same moment both count, or one is refused', async () => {
    const shop = await liveShop(app, 'RaceExtra');
    await setPaid(shop.shopId, 5);
    const base = await paidUntil(shop.shopId);
    const give = () =>
      adminAgent
        .post(`/admin/shops/${shop.shopId}/extra-days`)
        .send({ days: 3, reason: 'Race test' });
    const [a, b] = await Promise.all([give(), give()]);
    const ok = [a.status, b.status].filter((s) => s === 200).length;
    expect(await paidUntil(shop.shopId)).toBe(plusDays(base ?? '', 3 * ok));
    expect(
      await count(sql`select count(*) as n from public.shop_activity
        where tenant_id = ${shop.shopId}::uuid and kind = 'extra_days'`),
    ).toBe(ok);
  });

  it('F8 two taps on Approve go-live at once: one approval line', async () => {
    const owner = await ownerWithShop(app, 'DoubleLive');
    const tap = () => adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({});
    const [a, b] = await Promise.all([tap(), tap()]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(
      await count(sql`select count(*) as n from public.shop_activity
        where tenant_id = ${owner.shopId}::uuid and kind = 'approved'`),
    ).toBe(1);
  });

  it('F9 cash paid by two different shops can both be recorded', async () => {
    const a = await liveShop(app, 'CashA');
    const b = await liveShop(app, 'CashB');
    const ref = `CASH${randomUUID().slice(0, 4)}`;
    await record(a.shopId, ref).expect(201);
    // The founder has no receipt number for cash; typing the same word for another shop must work.
    const second = await record(b.shopId, ref);
    expect(second.status).toBe(201);
  });

  it('F10 a retried Give extra days (same request id) adds the days once', async () => {
    const shop = await liveShop(app, 'RetryExtra');
    await setPaid(shop.shopId, 5);
    const base = await paidUntil(shop.shopId);
    const key = randomUUID();
    for (let i = 0; i < 2; i++)
      await adminAgent
        .post(`/admin/shops/${shop.shopId}/extra-days`)
        .set('idempotency-key', key)
        .send({ days: 7, reason: 'Network retry' })
        .expect(200);
    expect(await paidUntil(shop.shopId)).toBe(plusDays(base ?? '', 7));
  });

  it('F11 deleting a closed shop keeps the money it paid in the totals', async () => {
    const shop = await liveShop(app, 'DeleteMoney');
    await record(shop.shopId).expect(201);
    const total = async () =>
      z
        .object({ monthTotal: z.number() })
        .parse((await adminAgent.get('/admin/payments?view=all').expect(200)).body).monthTotal;
    const before = await total();
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/close`)
      .send({ reason: 'owner_asked', when: 'now', note: null })
      .expect(200);
    const name = AdminShopDetailSchema.parse(
      (await adminAgent.get(`/admin/shops/${shop.shopId}`).expect(200)).body,
    ).name;
    const del = await adminAgent.delete(`/admin/shops/${shop.shopId}`).send({ confirmName: name });
    // Today: 400 invalid_input (track_events_payment_check fails when the cascade empties plan_payment_id).
    expect(del.body).toEqual({ ok: true });
    expect(await total()).toBe(before);
  });

  it('F12 a shop set to close at period end that pays again stays open for the new month', async () => {
    const shop = await liveShop(app, 'CloseThenPay');
    await setPaid(shop.shopId, 10);
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/close`)
      .send({ reason: 'not_paying', when: 'period_end', note: null })
      .expect(200);
    await record(shop.shopId).expect(201);
    const closesOn = await asAdmin(
      async () =>
        Day.parse(
          (
            await db.tx.execute(
              sql`select closes_on::text as d from public.tenants where id = ${shop.shopId}::uuid`,
            )
          ).rows,
        )[0]?.d ?? null,
    );
    const paid = await paidUntil(shop.shopId);
    expect(closesOn === null || closesOn === paid).toBe(true);
  });

  it('F13 Reopen is refused for a shop that is not closed (an asked shop keeps its request)', async () => {
    const owner = await ownerWithShop(app, 'ReopenAsked');
    await asAdmin(() =>
      db.tx.execute(sql`update public.tenants set stage = 'asked', asked_at = now()
        where id = ${owner.shopId}::uuid`),
    );
    const res = await adminAgent.post(`/admin/shops/${owner.shopId}/reopen`).send({});
    expect(res.status).toBe(409);
  });

  // ---------------------------------------------------------------- help mode

  it('F3 a tab still showing shop A never writes into shop B after help mode moved on', async () => {
    const a = await ownerWithShop(app, 'HelpA');
    const b = await ownerWithShop(app, 'HelpB');
    const start = async (shopId: string) =>
      z
        .object({ id: z.string() })
        .parse(
          (await adminAgent.post('/admin/support').send({ shopId, reason: 'set_up' }).expect(201))
            .body,
        );
    await start(a.shopId);
    // Tab 2 opens help mode on shop B (the cookie is shared by every tab).
    await start(b.shopId);
    // Tab 1 still shows shop A and adds a category. The page knows it is helping shop A.
    await adminAgent
      .post('/owner/categories')
      .set('x-help-shop', a.shopId)
      .send({ name: 'Added from tab A', icon: 'burger' });
    expect(
      await count(sql`select count(*) as n from public.categories
        where tenant_id = ${b.shopId}::uuid and name = 'Added from tab A'`),
    ).toBe(0);
    await adminAgent.post('/admin/support/end').send({}).expect(200);
  });

  // ---------------------------------------------------------------- sign-up and leads

  it('F15 an owner who already has a shop and fills step 1 again is not a new lead', async () => {
    const owner = await ownerWithShop(app, 'AgainOwner');
    await phone(app)
      .post('/signup/leads')
      .send({
        fullName: 'Again Owner',
        email: owner.email,
        phone: '+639171234567',
        termsVersion: '2026-11',
        source: { channel: 'direct', campaign: null },
        eventId: `lead-${randomUUID()}`,
        fbp: null,
        fbc: null,
        pageUrl: 'http://localhost:5173/signup',
      })
      // "This email already has a shop. Log in instead."
      .expect(409)
      .expect((r) => expect(r.body).toMatchObject({ code: 'email_taken' }));
    expect(
      await count(sql`select count(*) as n from public.signup_leads
        where email = ${owner.email} and tenant_id is null`),
    ).toBe(0);
  });

  it('F16 a shop customer (member) can sign up as an owner with the same email', async () => {
    const email = uniqueEmail('member-owner');
    const member = phone(app);
    await member.post('/auth/member/code').send({ email }).expect(200);
    const code = await latestCode(email, /code/i);
    await member.post('/auth/member/verify').send({ email, code }).expect(200);
    const res = await phone(app)
      .post('/auth/sign-up')
      .send({ fullName: 'Member Owner', email, password: PASSWORD });
    // Today: 409 email_taken, worded "This email already has a shop. Log in instead." (no shop, no password).
    expect(res.status).toBe(200);
  });

  it('F17 finishing sign-up with a lead id that no longer exists still makes the shop', async () => {
    const email = uniqueEmail('stale-lead');
    await makeAccount(email);
    const agent = await signedIn(app, email);
    const res = await agent
      .post('/signup/shop')
      .send(shopInput('Stale Lead Shop', 'food', randomUUID()));
    expect(res.status).toBe(201);
  });

  // ---------------------------------------------------------------- tracking and setup

  it('F18 test mode never sends to the live Meta dataset when no test code is set', async () => {
    await adminAgent.put('/admin/tracking').send({ sending: true, testMode: true }).expect(200);
    const before = meta.sent.length;
    await adminAgent.post('/admin/tracking/test').send({}).expect(200);
    for (let i = 0; i < 30 && meta.sent.length === before; i++)
      await new Promise((r) => setTimeout(r, 200));
    const last = meta.sent.at(-1);
    await adminAgent.put('/admin/tracking').send({ sending: false, testMode: true }).expect(200);
    // Either nothing went (no test code to send with), or it went with a test code.
    expect(meta.sent.length === before || (last?.testCode ?? null) !== null).toBe(true);
  });

  it('F20 changing where owners send money is in the audit log with the old and new numbers', async () => {
    const current = z
      .object({
        priceMonthly: z.number(),
        trialDays: z.number(),
        sixMonthBonus: z.boolean(),
        messengerUrl: z.string(),
        payTo: z.object({ accountName: z.string(), gcash: z.string(), maya: z.string() }),
      })
      .parse((await adminAgent.get('/admin/setup').expect(200)).body);
    const next = { ...current, payTo: { ...current.payTo, gcash: '09998887777' } };
    const put = await adminAgent.put('/admin/setup').send(next);
    expect(put.body).toMatchObject({ payTo: { gcash: '09998887777' } });
    await adminAgent.put('/admin/setup').send(current).expect(200);
    const logged = await count(sql`select count(*) as n from public.audit_log
      where action = 'setup.save' and details::text like '%09998887777%'`);
    expect(logged).toBeGreaterThan(0);
  });

  // ---------------------------------------------------------------- added with the fixes (T134)

  it('Void takes back only that payment: its days come off, its events never go, money totals drop', async () => {
    const shop = await liveShop(app, 'VoidMe');
    await setPaid(shop.shopId, 5);
    const base = await paidUntil(shop.shopId);
    const detail = AdminShopDetailSchema.parse((await record(shop.shopId).expect(201)).body);
    const paid = detail.payments[0];
    expect(paid?.receiptNo).toMatch(/^SA-\d{4}-\d{4,}$/);
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/extra-days`)
      .send({ days: 2, reason: 'Sorry' })
      .expect(200);
    const voided = AdminShopDetailSchema.parse(
      (
        await adminAgent
          .post(`/admin/shops/${shop.shopId}/payments/${paid?.id ?? ''}/void`)
          .send({ reason: 'Recorded twice' })
          .expect(200)
      ).body,
    );
    expect(voided.payments[0]).toMatchObject({ status: 'voided', voidReason: 'Recorded twice' });
    expect(await paidUntil(shop.shopId)).toBe(plusDays(base ?? '', 2));
    expect(
      await count(sql`select count(*) as n from public.track_events
        where plan_payment_id = ${paid?.id ?? ''}::uuid and status in ('queued', 'waiting')`),
    ).toBe(0);
    // A second Void is refused.
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/payments/${paid?.id ?? ''}/void`)
      .send({ reason: 'Again' })
      .expect(409);
  });

  it('Not yet sends an asked shop back to setting up with what to fix', async () => {
    const owner = await ownerWithShop(app, 'NotYet');
    await asAdmin(() =>
      db.tx.execute(sql`update public.tenants set stage = 'asked', asked_at = now()
        where id = ${owner.shopId}::uuid`),
    );
    const detail = AdminShopDetailSchema.parse(
      (
        await adminAgent
          .post(`/admin/shops/${owner.shopId}/not-yet`)
          .send({ text: 'Add photos to your items.' })
          .expect(200)
      ).body,
    );
    expect(detail.stage).toBe('setting_up');
    expect(detail.thread.at(-1)).toMatchObject({
      kind: 'not_yet',
      text: 'Add photos to your items.',
    });
    // Only an asked shop.
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/not-yet`)
      .send({ text: 'Again' })
      .expect(409);
  });

  it('Cancel closing calls off a close at period end', async () => {
    const shop = await liveShop(app, 'CancelClose');
    await setPaid(shop.shopId, 10);
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/close`)
      .send({ reason: 'owner_asked', when: 'period_end', note: null })
      .expect(200);
    const detail = AdminShopDetailSchema.parse(
      (await adminAgent.post(`/admin/shops/${shop.shopId}/reopen`).send({}).expect(200)).body,
    );
    expect(detail).toMatchObject({ stage: 'live', closesOn: null });
    expect(detail.activity[0]?.kind).toBe('close_cancelled');
  });

  it('a deleted shop keeps its paid money under its name and its link stays taken', async () => {
    const shop = await liveShop(app, 'DeleteName');
    await record(shop.shopId).expect(201);
    await adminAgent
      .post(`/admin/shops/${shop.shopId}/close`)
      .send({ reason: 'owner_asked', when: 'now', note: null })
      .expect(200);
    const detail = AdminShopDetailSchema.parse(
      (await adminAgent.get(`/admin/shops/${shop.shopId}`).expect(200)).body,
    );
    await adminAgent
      .delete(`/admin/shops/${shop.shopId}`)
      .send({ confirmName: detail.name })
      .expect(200);
    const list = z
      .object({ rows: z.array(z.object({ shopId: z.string().nullable(), shopName: z.string() })) })
      .parse((await adminAgent.get('/admin/payments?view=all').expect(200)).body);
    expect(list.rows.some((r) => r.shopId === null && r.shopName === detail.name)).toBe(true);
    expect(
      await count(sql`select count(*) as n from public.reserved_slugs where slug = ${detail.slug}`),
    ).toBe(1);
    expect(
      await count(
        sql`select count(*) as n from public.signup_leads where email = ${detail.ownerEmail}`,
      ),
    ).toBe(0);
  });

  it('a help tab with no shop named is the founder, not the shop owner', async () => {
    const a = await ownerWithShop(app, 'HelpNoHeader');
    await adminAgent
      .post('/admin/support')
      .send({ shopId: a.shopId, reason: 'set_up' })
      .expect(201);
    // The founder has no shop of their own, so without the tab's shop it is not this shop.
    const own = await adminAgent.get('/owner/shop');
    expect(own.body).not.toMatchObject({ shop: { id: a.shopId } });
    const helped = await adminAgent.get('/owner/shop').set('x-help-shop', a.shopId).expect(200);
    expect(helped.body).toMatchObject({ shop: { id: a.shopId } });
    await adminAgent.post('/admin/support/end').send({}).expect(200);
  });
});
