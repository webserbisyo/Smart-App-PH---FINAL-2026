import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { addDays, AdminShopDetailSchema, manilaDate, PlanSchema, type Plan } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';
import { Db } from '../../src/db/db.service.js';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import { MetaGraph, RecordingMetaGraph } from '../../src/platform/meta-graph.js';
import { PlanJobs } from '../../src/platform/plan-jobs.js';
import { admin, liveShop, makeAccount, signedIn, uniqueEmail, upload } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;

const today = () => manilaDate(new Date());

describe('Starter and Pro (T225)', () => {
  let app: NestExpressApplication;
  let db: Db;
  let founder: Awaited<ReturnType<typeof signedIn>>;

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);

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
    const email = uniqueEmail('founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    founder = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  /** A live shop with one Starter month paid, 14 of its 31 days left; a test shop sees Pro. */
  const paidShop = async (name: string, test = true): Promise<Shop> => {
    const shop = await liveShop(app, name);
    await asAdmin(async () => {
      await db.tx.execute(sql`
        update public.tenants set is_test = ${test}, trial_ends_at = null, paid_until = ${addDays(today(), 14)}::date
        where id = ${shop.shopId}::uuid`);
      await db.tx.execute(sql`
        insert into public.plan_payments (tenant_id, months, amount, method, reference, status, decided_at,
          covers_from, covers_until, paid_until_after, created_at)
        values (${shop.shopId}::uuid, 1, 39900, 'gcash', ${`OLD${randomUUID().slice(0, 8)}`}, 'approved',
          now() - interval '17 days', ${addDays(today(), -17)}::date, ${addDays(today(), 14)}::date,
          ${addDays(today(), 14)}::date, now() - interval '17 days')`);
    });
    return shop;
  };
  const planOf = async (shop: Shop): Promise<Plan> =>
    PlanSchema.parse((await shop.agent.get('/owner/plan').expect(200)).body);
  const detailOf = async (shop: Shop) =>
    AdminShopDetailSchema.parse(
      (await founder.get(`/admin/shops/${shop.shopId}`).expect(200)).body,
    );
  const pay = async (shop: Shop, extra: Record<string, unknown> = {}, status = 201) => {
    const proof = await upload(shop.agent, 'plan_proof');
    return shop.agent
      .post('/owner/plan/payments')
      .send({
        months: 1,
        method: 'gcash',
        reference: `REF${randomUUID().slice(0, 8)}`,
        proofPath: proof.ref,
        ...extra,
      })
      .expect(status);
  };
  const approve = async (shop: Shop) => {
    const { pending } = await detailOf(shop);
    return AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/payments/${pending?.id ?? ''}/review`)
          .send({ verdict: 'approve', amount: null, amountReason: null })
          .expect(200)
      ).body,
    );
  };
  const next = (shop: Shop, tier: 'starter' | 'pro') =>
    shop.agent.put('/owner/plan/next').send({ tier });
  const month = (from: string) => {
    const [y = 0, m = 1, d = 1] = from.split('-').map(Number);
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
  };

  it('a real shop sees only Starter until Pro is sold, and cannot pay for Pro', async () => {
    const shop = await paidShop('pro-closed', false);
    expect(await planOf(shop)).toMatchObject({ name: 'starter', proOpen: false, move: null });
    const refused = await pay(shop, { moveAsOf: today() }, 409);
    expect(refused.body).toMatchObject({ code: 'plan_changed' });
    await next(shop, 'starter').expect(409);
    // Nobody but the founder reaches the plan switch (rule 12).
    await shop.agent.put(`/admin/shops/${shop.shopId}/plan`).send({ tier: 'pro' }).expect(404);
  });

  it('moves up less the unused days, keeps days given while waiting, and Undo puts everything back', async () => {
    const shop = await paidShop('pro-up');
    const before = await planOf(shop);
    expect(before.move).toMatchObject({ asOf: today(), days: 14, credit: 18_000, freeDays: 0 });
    expect(before.move?.choices[0]).toEqual({
      months: 1,
      amount: 81_900,
      coversUntil: month(today()),
    });

    const sent = PlanSchema.parse((await pay(shop, { moveAsOf: today() })).body);
    expect(sent).toMatchObject({ name: 'starter', payFor: 'starter', move: null });
    expect(sent.pending).toMatchObject({ tier: 'pro', amount: 81_900, credit: 18_000 });
    // Nothing else moves the plan while it waits.
    const waiting = await founder
      .put(`/admin/shops/${shop.shopId}/plan`)
      .send({ tier: 'pro' })
      .expect(409);
    expect(waiting.body).toMatchObject({ code: 'plan_payment_waiting' });
    await founder
      .post(`/admin/shops/${shop.shopId}/payments`)
      .send({ months: 1, method: 'cash', reference: 'CASH1', amount: 39_900, note: null })
      .expect(409);
    // 7 days for a power cut: they stay days, on top of the Pro month.
    await founder
      .post(`/admin/shops/${shop.shopId}/extra-days`)
      .send({ days: 7, reason: 'Brownout' })
      .expect(200);

    const approved = await approve(shop);
    const until = addDays(month(today()), 7);
    expect(approved).toMatchObject({ planTier: 'pro', payFor: 'pro', priceMonthly: 99_900 });
    expect(approved.paidUntil).toBe(until);
    expect(approved.activity.map((a) => a.kind)).toContain('moved_to_pro');
    expect(await planOf(shop)).toMatchObject({ name: 'pro', priceMonthly: 99_900, proOpen: true });
    const prefs = await shop.agent.get('/owner/notifications').expect(200);
    expect(prefs.body).toMatchObject({ orderEmails: true });

    // The Starter month went into this move, so it cannot be voided on its own.
    const starterMonth = approved.payments.find((p) => p.tier === 'starter');
    const blocked = await founder
      .post(`/admin/shops/${shop.shopId}/payments/${starterMonth?.id ?? ''}/void`)
      .send({ reason: 'Mistake' })
      .expect(409);
    expect(blocked.body).toMatchObject({ code: 'plan_void_newer' });

    const move = approved.payments.find((p) => p.tier === 'pro');
    const undone = AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/payments/${move?.id ?? ''}/undo`)
          .send({})
          .expect(200)
      ).body,
    );
    expect(undone).toMatchObject({ planTier: 'starter', paidUntil: addDays(today(), 21) });
    expect(undone.pending).toMatchObject({ tier: 'pro', credit: 18_000, coversUntil: until });
    expect((await approve(shop)).paidUntil).toBe(until);

    // Voided later: Starter with its days again, and a line that says so.
    const voided = AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/payments/${move?.id ?? ''}/void`)
          .send({ reason: 'Sent back' })
          .expect(200)
      ).body,
    );
    expect(voided).toMatchObject({ planTier: 'starter', paidUntil: addDays(today(), 21) });
    expect(voided.activity.slice(0, 2).map((a) => a.kind)).toContain('back_to_starter');
  });

  it("takes yesterday's bill just after midnight, never an older one", async () => {
    const shop = await paidShop('pro-midnight');
    const old = await pay(shop, { moveAsOf: addDays(today(), -2) }, 409);
    expect(old.body).toMatchObject({ code: 'plan_changed' });
    const yesterday = addDays(today(), -1);
    const sent = PlanSchema.parse((await pay(shop, { moveAsOf: yesterday })).body);
    // 15 days were left yesterday: 399 × 15 ÷ 31 = 193.06.
    expect(sent.pending).toMatchObject({ amount: 80_600, credit: 19_300, coversFrom: yesterday });
    expect((await approve(shop)).paidUntil).toBe(month(yesterday));
  });

  it('goes back to Starter after the paid days, and paying Starter early never makes Pro longer', async () => {
    const shop = await paidShop('pro-down');
    await pay(shop, { moveAsOf: today() });
    const { paidUntil } = await approve(shop);
    const until = paidUntil ?? '';
    const from = addDays(until, 1);

    const planned = PlanSchema.parse((await next(shop, 'starter').expect(200)).body);
    expect(planned).toMatchObject({ name: 'pro', payFor: 'starter', priceMonthly: 39_900 });
    expect(planned.next).toEqual({ tier: 'starter', from });
    // Changed their mind, then changed it again.
    expect(PlanSchema.parse((await next(shop, 'pro').expect(200)).body)).toMatchObject({
      next: null,
      payFor: 'pro',
      priceMonthly: 99_900,
    });
    await next(shop, 'starter').expect(200);
    // Extra days before Starter is paid are Pro days.
    const extended = AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/extra-days`)
          .send({ days: 3, reason: 'Sorry' })
          .expect(200)
      ).body,
    );
    expect(extended.planNext?.from).toBe(addDays(from, 3));

    const sent = PlanSchema.parse((await pay(shop)).body);
    expect(sent.pending).toMatchObject({ tier: 'starter', amount: 39_900, credit: 0 });
    await next(shop, 'pro').expect(409);
    const paid = await approve(shop);
    expect(paid).toMatchObject({ planTier: 'pro', paidUntil: month(addDays(until, 3)) });
    expect(paid.planNext?.from).toBe(addDays(from, 3));
    // Starter is paid for: Pro is not kept for the Starter price.
    await next(shop, 'pro').expect(409);

    // The day comes: Starter counts by itself, before the nightly job writes it down.
    await asAdmin(() =>
      db.tx.execute(
        sql`update public.tenants set next_tier_from = ${today()}::date where id = ${shop.shopId}::uuid`,
      ),
    );
    expect(await planOf(shop)).toMatchObject({ name: 'starter', next: null, payFor: 'starter' });
    await app.get(PlanJobs).nextTiers();
    const detail = await detailOf(shop);
    expect(detail.planTier).toBe('starter');
    expect(detail.activity[0]).toMatchObject({ kind: 'back_to_starter', by: 'system' });
    await app.get(PlanJobs).nextTiers();
    expect(
      (await detailOf(shop)).activity.filter((a) => a.kind === 'back_to_starter'),
    ).toHaveLength(1);
  });

  it('a payment and a change of plan in two tabs never disagree', async () => {
    const shop = await paidShop('pro-race');
    await founder.put(`/admin/shops/${shop.shopId}/plan`).send({ tier: 'pro' }).expect(200);
    const proof = await upload(shop.agent, 'plan_proof');
    const send = shop.agent.post('/owner/plan/payments').send({
      months: 1,
      method: 'gcash',
      reference: `REF${randomUUID().slice(0, 8)}`,
      proofPath: proof.ref,
    });
    await Promise.all([send, next(shop, 'starter')]);
    const plan = await planOf(shop);
    expect(plan.pending?.tier).toBe(plan.next ? 'starter' : 'pro');
    expect(plan.pending?.amount).toBe(plan.next ? 39_900 : 99_900);
  });

  it('the founder moves a pilot shop without a payment, and its paid days stay', async () => {
    const shop = await paidShop('pro-pilot', false);
    const moved = AdminShopDetailSchema.parse(
      (await founder.put(`/admin/shops/${shop.shopId}/plan`).send({ tier: 'pro' }).expect(200))
        .body,
    );
    expect(moved).toMatchObject({ planTier: 'pro', paidUntil: addDays(today(), 14), move: null });
    expect(await planOf(shop)).toMatchObject({ name: 'pro', proOpen: true });
    const back = AdminShopDetailSchema.parse(
      (await founder.put(`/admin/shops/${shop.shopId}/plan`).send({ tier: 'starter' }).expect(200))
        .body,
    );
    expect(back).toMatchObject({ planTier: 'starter', priceMonthly: 39_900 });
    expect(back.activity.slice(0, 2).map((a) => a.kind)).toEqual([
      'back_to_starter',
      'moved_to_pro',
    ]);
  });

  it('records a move paid in cash with the same bill', async () => {
    const shop = await paidShop('pro-cash');
    const detail = await detailOf(shop);
    const amount = detail.move?.choices[0]?.amount ?? 0;
    expect(amount).toBe(81_900);
    const recorded = AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/payments`)
          .send({ months: 1, method: 'cash', reference: 'CASH2', amount, note: null, move: true })
          .expect(201)
      ).body,
    );
    expect(recorded).toMatchObject({ planTier: 'pro', paidUntil: month(today()) });
    expect(recorded.payments[0]).toMatchObject({ tier: 'pro', credit: 18_000, amount });
    // Already on Pro: a second move is refused, a normal payment renews Pro.
    await founder
      .post(`/admin/shops/${shop.shopId}/payments`)
      .send({ months: 1, method: 'cash', reference: 'CASH3', amount, note: null, move: true })
      .expect(409);
    const renewed = AdminShopDetailSchema.parse(
      (
        await founder
          .post(`/admin/shops/${shop.shopId}/payments`)
          .send({ months: 1, method: 'cash', reference: 'CASH4', amount: 99_900, note: null })
          .expect(201)
      ).body,
    );
    expect(renewed.payments[0]).toMatchObject({ tier: 'pro', credit: 0 });
    expect(renewed.paidUntil).toBe(month(month(today())));
  });
});
