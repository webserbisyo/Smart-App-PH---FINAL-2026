import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  AdminInboxSchema,
  AdminShopDetailSchema,
  PlanSchema,
  SupportSessionSchema,
  planLastRejected,
  planReminderOf,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Db } from '../../src/db/db.service.js';
import { RecordingEmailSender, EmailSender } from '../../src/email/email-sender.js';
import { MetaGraph, RecordingMetaGraph } from '../../src/platform/meta-graph.js';
import { MetaSender } from '../../src/platform/meta-sender.js';
import { PlanJobs } from '../../src/platform/plan-jobs.js';
import { StorefrontCache } from '../../src/public/pages-cache.service.js';
import {
  admin,
  liveShop,
  makeAccount,
  ownerWithShop,
  signedIn,
  uniqueEmail,
  upload,
} from './support.js';

const EventRowSchema = z.object({
  name: z.string(),
  status: z.string(),
  problem: z.string().nullable(),
  action_source: z.string(),
  caused_by: z.string(),
  client_ip: z.string().nullable(),
  client_ua: z.string().nullable(),
  event_time: z.union([z.string(), z.date()]),
  send_after: z.union([z.string(), z.date()]),
  value: z.number().nullable(),
});

describe('phase 7: plan, Super Admin, help mode and Meta (T118)', () => {
  let app: NestExpressApplication;
  let db: Db;
  const graph = new RecordingMetaGraph(true);
  const mail = new RecordingEmailSender();
  let adminAgent: Awaited<ReturnType<typeof signedIn>>;

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);

  const eventsOf = (shopId: string) =>
    asAdmin(async () => {
      const result = await db.tx.execute(sql`
        select name, status, problem, action_source, caused_by, host(client_ip) as client_ip, client_ua,
          event_time, send_after, value
        from public.track_events where tenant_id = ${shopId}::uuid order by created_at, name`);
      return EventRowSchema.array().parse(result.rows);
    });

  const sendPayment = async (
    agent: Awaited<ReturnType<typeof ownerWithShop>>['agent'],
    status = 201,
    reference: string | null = `REF${randomUUID().slice(0, 8)}`,
  ) => {
    const proof = await upload(agent, 'plan_proof');
    return agent
      .post('/owner/plan/payments')
      .set('user-agent', 'Mozilla/5.0 (Owner phone)')
      .send({ months: 1, method: 'gcash', reference, proofPath: proof.ref })
      .expect(status);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MetaGraph)
      .useValue(graph)
      .overrideProvider(EmailSender)
      .useValue(mail)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(Db);
    const email = uniqueEmail('founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    adminAgent = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers Not found to an owner who opens Super Admin (rule 12)', async () => {
    const owner = await ownerWithShop(app, 'Nosy');
    await owner.agent.get('/admin/today').expect(404);
    await owner.agent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(404);
  });

  it("writes a payment's Purchase waiting, with the owner's own time, IP address and browser", async () => {
    const owner = await ownerWithShop(app, 'Payer');
    const res = await sendPayment(owner.agent);
    const plan = PlanSchema.parse(res.body);
    expect(plan.pending?.status).toBe('pending');
    expect(plan.thread.some((l) => l.kind === 'payment')).toBe(true);

    const events = await eventsOf(owner.shopId);
    const byName = new Map(events.map((e) => [e.name, e]));
    expect(byName.get('AddPaymentInfo')?.status).toBe('queued');
    expect(byName.get('Purchase')?.status).toBe('waiting');
    expect(byName.get('Subscribe')?.status).toBe('waiting');
    const purchase = byName.get('Purchase');
    expect(purchase?.action_source).toBe('website');
    expect(purchase?.caused_by).toBe('owner');
    expect(purchase?.client_ip).toMatch(/^10\./);
    expect(purchase?.client_ua).toBe('Mozilla/5.0 (Owner phone)');
    expect(new Date(plan.pending?.submittedAt ?? 0).getTime()).toBe(
      new Date(purchase?.event_time ?? 1).getTime(),
    );

    // One payment waits at a time; a reference another shop used is refused.
    expect((await sendPayment(owner.agent, 409)).body).toMatchObject({
      code: 'payment_not_pending',
    });
  });

  it('refuses a reference number another shop already sent', async () => {
    const a = await ownerWithShop(app, 'RefA');
    const b = await ownerWithShop(app, 'RefB');
    const ref = `DUP${randomUUID().slice(0, 8)}`;
    await sendPayment(a.agent, 201, ref);
    const res = await sendPayment(b.agent, 409, ref.toLowerCase());
    expect(res.body).toMatchObject({ code: 'duplicate_reference' });
  });

  it('approves go-live with StartTrial (system, no IP), then approve, Undo and approve a payment', async () => {
    const owner = await ownerWithShop(app, 'Approve');
    const live = AdminShopDetailSchema.parse(
      (await adminAgent.post(`/admin/shops/${owner.shopId}/approve`).send({}).expect(200)).body,
    );
    expect(live.stage).toBe('live');
    expect(live.planStatus).toBe('trial');
    const trial = (await eventsOf(owner.shopId)).find((e) => e.name === 'StartTrial');
    expect(trial).toMatchObject({
      status: 'queued',
      action_source: 'system_generated',
      caused_by: 'admin',
      client_ip: null,
      client_ua: null,
    });

    const sent = PlanSchema.parse((await sendPayment(owner.agent)).body);
    const paymentId = sent.pending?.id ?? '';
    const approved = AdminShopDetailSchema.parse(
      (
        await adminAgent
          .post(`/admin/shops/${owner.shopId}/payments/${paymentId}/review`)
          .send({ verdict: 'approve', amount: null, amountReason: null })
          .expect(200)
      ).body,
    );
    expect(approved.planStatus).toBe('active');
    expect(approved.undo?.paymentId).toBe(paymentId);
    const queued = (await eventsOf(owner.shopId)).find((e) => e.name === 'Purchase');
    expect(queued?.status).toBe('queued');
    // Held for Undo's 10 minutes.
    expect(new Date(queued?.send_after ?? 0).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);

    const undone = AdminShopDetailSchema.parse(
      (
        await adminAgent
          .post(`/admin/shops/${owner.shopId}/payments/${paymentId}/undo`)
          .send({})
          .expect(200)
      ).body,
    );
    expect(undone.pending?.id).toBe(paymentId);
    expect(undone.planStatus).toBe('trial');
    expect(undone.activity[0]?.kind).toBe('payment_undone');
    expect((await eventsOf(owner.shopId)).find((e) => e.name === 'Purchase')?.status).toBe(
      'waiting',
    );
    // A second Undo has nothing to take back.
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${paymentId}/undo`)
      .send({})
      .expect(409);
  });

  it('Messages: a chat stays unread until it is on screen, and opening the shop reads nothing (T253)', async () => {
    const owner = await ownerWithShop(app, 'Inbox');
    await owner.agent.post('/owner/plan/notes').send({ text: 'Paano po magbayad?' }).expect(201);
    await sendPayment(owner.agent);
    const row = async () => {
      const inbox = AdminInboxSchema.parse(
        (await adminAgent.get('/admin/messages').expect(200)).body,
      );
      return inbox.rows.find((r) => r.shopId === owner.shopId);
    };
    const first = await row();
    expect(first).toMatchObject({ unseen: 2, last: { from: 'owner', kind: 'payment' } });
    expect(first?.payment?.id).toBe(first?.last.paymentId);
    expect(first?.waitingSince).not.toBeNull();

    await adminAgent.get(`/admin/shops/${owner.shopId}`).expect(200);
    expect((await row())?.unseen).toBe(2);
    await adminAgent.post(`/admin/shops/${owner.shopId}/seen`).send({}).expect(200);
    expect((await row())?.unseen).toBe(0);

    await owner.agent.get('/admin/messages').expect(404);
    await owner.agent.post(`/admin/shops/${owner.shopId}/seen`).send({}).expect(404);
  });

  it('skips a payment that is not approved, and every event of a test shop', async () => {
    const owner = await ownerWithShop(app, 'Reject');
    const sent = PlanSchema.parse((await sendPayment(owner.agent)).body);
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${sent.pending?.id ?? ''}/review`)
      .send({ verdict: 'reject', reason: 'unreadable' })
      .expect(200);
    const purchase = (await eventsOf(owner.shopId)).find((e) => e.name === 'Purchase');
    expect(purchase).toMatchObject({ status: 'skipped', problem: 'not_approved', client_ip: null });

    const test = await ownerWithShop(app, 'TestShop');
    await adminAgent.put(`/admin/shops/${test.shopId}/test`).send({ isTest: true }).expect(200);
    await sendPayment(test.agent);
    for (const e of await eventsOf(test.shopId)) {
      if (e.name === 'CompleteRegistration') continue;
      expect(e).toMatchObject({ status: 'skipped', problem: 'test_shop', client_ip: null });
    }
  });

  it('runs help mode as the owner, locks money, and logs every write', async () => {
    const owner = await ownerWithShop(app, 'Helped');
    const session = SupportSessionSchema.parse(
      (
        await adminAgent
          .post('/admin/support')
          .send({ shopId: owner.shopId, reason: 'fix_problem' })
          .expect(201)
      ).body,
    );
    // The help-mode tab names the shop it shows on every call (T134, audit M3).
    adminAgent.set('x-help-shop', owner.shopId);
    const plan = await adminAgent.get('/owner/plan').expect(200);
    expect(PlanSchema.parse(plan.body).status).toBeDefined();
    const shop = await adminAgent.get('/owner/shop').expect(200);
    expect(shop.body).toMatchObject({ shop: { id: owner.shopId } });

    const proof = await upload(adminAgent, 'plan_proof');
    const locked = await adminAgent
      .post('/owner/plan/payments')
      .send({ months: 1, method: 'gcash', reference: 'HELP123456', proofPath: proof.ref })
      .expect(403);
    expect(locked.body).toMatchObject({ code: 'support_locked' });

    await adminAgent.post('/owner/plan/notes').send({ text: 'Fixed your menu.' }).expect(201);
    const logged = await asAdmin(async () => {
      const result = await db.tx.execute(sql`
        select action, target from public.audit_log
        where support_session_id = ${session.id}::uuid order by at`);
      return z
        .array(z.object({ action: z.string(), target: z.string().nullable() }))
        .parse(result.rows);
    });
    expect(logged.map((l) => l.action)).toContain('support.start');
    expect(logged.some((l) => l.action === 'help.post' && l.target === '/owner/plan/notes')).toBe(
      true,
    );

    // Set up with AI (T254): only here. The owner's own login does not have the page, and this run has no key.
    const menu = { text: 'Tapsilog 99', files: [] };
    await owner.agent.post('/owner/ai-setup/read').send(menu).expect(404);
    const unread = await adminAgent.post('/owner/ai-setup/read').send(menu).expect(503);
    expect(unread.body).toMatchObject({ code: 'ai_not_set' });

    await adminAgent.post('/admin/support/end').send({}).expect(200);
    await adminAgent.post('/owner/ai-setup/read').send(menu).expect(404);
    // The founder has no shop of their own: help ended, the owner's pages are Not found again.
    await adminAgent.get('/owner/plan').expect(404);
  });

  it('sends due events one by one, skips ones past 7 days, and drops the IP address once sent', async () => {
    const owner = await liveShop(app, 'Sender');
    // Live mode: test events never go without a test code (T134, audit S3), and this run has none.
    await asAdmin(() =>
      db.tx.execute(
        sql`update public.platform_settings set tracking_sending = true, tracking_test_mode = false`,
      ),
    );
    try {
      const paid = PlanSchema.parse((await sendPayment(owner.agent)).body);
      // AddPaymentInfo is due now; an old event from 8 days ago must never be sent.
      await asAdmin(() =>
        db.tx.execute(sql`
          insert into public.track_events (event_id, name, via, status, tenant_id, event_time, caused_by)
          values (${`contact:old-${randomUUID()}`}, 'Contact', 'server', 'queued', ${owner.shopId}::uuid,
            now() - interval '8 days', 'owner')`),
      );
      const before = graph.sent.length;
      const sender = app.get(MetaSender);
      while ((await sender.sendDue()) > 0) {
        // Other tests' events go too; keep going until the queue is empty.
      }
      const sentNow = graph.sent.slice(before).map((s) => s.event);
      const pay = sentNow.find((e) => e.event_id === `pay:${paid.pending?.id ?? ''}`);
      expect(pay?.action_source).toBe('website');
      expect(pay?.user_data['client_user_agent']).toBe('Mozilla/5.0 (Owner phone)');
      expect(pay?.user_data['em']).toHaveLength(1);
      expect(sentNow.some((e) => e.event_name === 'Contact')).toBe(false);
      const rows = await eventsOf(owner.shopId);
      expect(rows.find((e) => e.name === 'AddPaymentInfo')).toMatchObject({
        status: 'sent',
        client_ip: null,
        client_ua: null,
      });
      expect(rows.find((e) => e.name === 'Contact')).toMatchObject({
        status: 'skipped',
        problem: 'too_old',
      });
      // The Purchase still waits for the founder.
      expect(rows.find((e) => e.name === 'Purchase')?.status).toBe('waiting');
    } finally {
      await asAdmin(() =>
        db.tx.execute(
          sql`update public.platform_settings set tracking_sending = false, tracking_test_mode = true`,
        ),
      );
    }
  });

  it('sends each plan reminder once, and a paused shop takes no orders', async () => {
    const owner = await liveShop(app, 'Remind');
    // Paid until 7 days from today (Manila): the "due in 7 days" reminder.
    await asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set paid_until = (now() at time zone 'Asia/Manila')::date + 7,
          trial_ends_at = null where id = ${owner.shopId}::uuid`),
    );
    const jobs = app.get(PlanJobs);
    await jobs.reminders();
    await jobs.reminders();
    const lines = await asAdmin(async () => {
      const result = await db.tx.execute(sql`
        select count(*) as n from public.billing_messages
        where tenant_id = ${owner.shopId}::uuid and kind = 'reminder'`);
      return z.array(z.object({ n: z.coerce.number() })).parse(result.rows)[0]?.n;
    });
    expect(lines).toBe(1);

    await asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set paid_until = (now() at time zone 'Asia/Manila')::date - 20
        where id = ${owner.shopId}::uuid`),
    );
    const page = await adminAgent.get(`/s/${owner.slug}`).expect(200);
    expect(page.body).toMatchObject({ storefront: { pause: { paused: true } } });
  });

  it('marks a plan pause, holds it for a payment sent in grace, and refreshes pages at midnight (T140)', async () => {
    const owner = await liveShop(app, 'Held');
    const setPaid = (daysFromToday: number) =>
      asAdmin(() =>
        db.tx.execute(sql`
          update public.tenants set trial_ends_at = null,
            paid_until = (now() at time zone 'Asia/Manila')::date + ${daysFromToday}::int
          where id = ${owner.shopId}::uuid`),
      );
    // Grace ended 2 days ago: paused, and the owner's dashboard knows the plan did it.
    await setPaid(-9);
    const pausedPage = await adminAgent.get(`/s/${owner.slug}`).expect(200);
    expect(pausedPage.body).toMatchObject({ storefront: { pause: { paused: true, plan: true } } });
    const mine = await owner.agent.get('/owner/storefront').expect(200);
    expect(mine.body).toMatchObject({ storefront: { pause: { paused: true, plan: true } } });

    // A payment sent on the last day of grace keeps it open while the founder checks.
    await asAdmin(() =>
      db.tx.execute(sql`
        insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, created_at)
        values (${owner.shopId}::uuid, 1, 39900, 'gcash', ${`HOLD${randomUUID().slice(0, 8)}`},
          (now() at time zone 'Asia/Manila')::date + 20,
          (((now() at time zone 'Asia/Manila')::date - 2) + time '12:00') at time zone 'Asia/Manila')`),
    );
    const heldPage = await adminAgent.get(`/s/${owner.slug}`).expect(200);
    expect(heldPage.body).toMatchObject({ storefront: { pause: { paused: false } } });
    const plan = PlanSchema.parse((await owner.agent.get('/owner/plan').expect(200)).body);
    expect(plan.status).toBe('overdue');
    expect(plan.pending).not.toBeNull();

    // The midnight job reads again the pages of a shop that paused since yesterday.
    await asAdmin(() =>
      db.tx.execute(sql`delete from public.plan_payments where tenant_id = ${owner.shopId}::uuid`),
    );
    await setPaid(-8);
    expect(await app.get(PlanJobs).pausedPages()).toContain(owner.slug);
    await setPaid(-20);
    expect(await app.get(PlanJobs).pausedPages()).not.toContain(owner.slug);
  });

  it('counts a held payment from its send day, refreshes pages on reject, and names the reminder (T162)', async () => {
    const owner = await liveShop(app, 'T162');
    const today = `(now() at time zone 'Asia/Manila')::date`;
    // Paid until 9 days ago: the grace ended yesterday, but a payment sent 2 days ago (its last day) holds it.
    await asAdmin(() =>
      db.tx.execute(sql`
        update public.tenants set trial_ends_at = null, paid_until = ${sql.raw(today)} - 9
        where id = ${owner.shopId}::uuid`),
    );
    const held = await asAdmin(async () => {
      const result = await db.tx.execute(sql`
        insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, created_at)
        values (${owner.shopId}::uuid, 1, 39900, 'gcash', ${`LATE${randomUUID().slice(0, 8)}`},
          ${sql.raw(today)} + 20,
          ((${sql.raw(today)} - 2) + time '12:00') at time zone 'Asia/Manila')
        returning id, ((${sql.raw(today)} - 9) + interval '1 month')::date::text as expected`);
      return z.array(z.object({ id: z.string(), expected: z.string() })).parse(result.rows)[0];
    });
    // Approved today, 2 days after it was sent: paid from the old paid-until day, so the wait adds no free days.
    const approved = AdminShopDetailSchema.parse(
      (
        await adminAgent
          .post(`/admin/shops/${owner.shopId}/payments/${held?.id ?? ''}/review`)
          .send({ verdict: 'approve', amount: null, amountReason: null })
          .expect(200)
      ).body,
    );
    expect(approved.paidUntil).toBe(held?.expected);

    // A rejection reads the shop's pages again (the shop may pause now) and shows at the top of Plan.
    const sent = PlanSchema.parse((await sendPayment(owner.agent)).body);
    const refreshed = vi.spyOn(app.get(StorefrontCache), 'shopChanged');
    await adminAgent
      .post(`/admin/shops/${owner.shopId}/payments/${sent.pending?.id ?? ''}/review`)
      .send({ verdict: 'reject', reason: 'amount_short' })
      .expect(200);
    expect(refreshed).toHaveBeenCalled();
    refreshed.mockRestore();
    const plan = PlanSchema.parse((await owner.agent.get('/owner/plan').expect(200)).body);
    expect(planLastRejected(plan)?.rejectReason).toBe('amount_short');

    // A reminder by hand keeps its stage and day, so the chat says what the email said.
    await adminAgent.post(`/admin/shops/${owner.shopId}/reminder`).send({}).expect(200);
    const line = await asAdmin(async () => {
      const result = await db.tx.execute(sql`
        select text from public.billing_messages
        where tenant_id = ${owner.shopId}::uuid and kind = 'reminder' order by created_at desc limit 1`);
      return z.array(z.object({ text: z.string().nullable() })).parse(result.rows)[0]?.text;
    });
    expect(planReminderOf(line)).toEqual({ stage: 'due_7d', end: approved.paidUntil });
  });

  it('runs billing Test tools on a live test shop only (T140)', async () => {
    const owner = await liveShop(app, 'Tools');
    const url = `/admin/shops/${owner.shopId}/test-plan`;
    await owner.agent.post(url).send({ action: 'paused' }).expect(404);
    const refused = await adminAgent.post(url).send({ action: 'paused' }).expect(409);
    expect(refused.body).toMatchObject({ code: 'invalid_transition' });
    await adminAgent.put(`/admin/shops/${owner.shopId}/test`).send({ isTest: true }).expect(200);
    const run = async (action: string) =>
      AdminShopDetailSchema.parse((await adminAgent.post(url).send({ action }).expect(200)).body);
    const paused = await run('paused');
    expect(paused.testTools).toBe(true);
    expect(paused.planStatus).toBe('paused');
    // The last day of grace owes the "pauses tomorrow" reminder.
    expect((await run('grace_last')).planStatus).toBe('overdue');
    expect((await run('reminders')).thread.some((l) => l.kind === 'reminder')).toBe(true);
    const held = await run('held');
    expect(held.planStatus).toBe('overdue');
    expect(held.pending).not.toBeNull();
    expect((await run('paid')).planStatus).toBe('active');
  });
});
