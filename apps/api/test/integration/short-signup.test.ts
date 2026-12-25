import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AdminLeadSchema,
  AdminShopDetailSchema,
  AdminShopListSchema,
  AdminTodaySchema,
  OwnerOnboardingSchema,
  OwnerProfileSchema,
  OwnerSettingsSchema,
  PlanSchema,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import {
  admin,
  integrationApp,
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
} from './support.js';

const PAGE = 'http://localhost:5173/signup';
type Phone = ReturnType<typeof phone>;

describe('short sign up (T215)', () => {
  let app: NestExpressApplication;
  let db: Db;
  let founder: Awaited<ReturnType<typeof signedIn>>;

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);

  /** What the new page sends at step 2: no name, but the shop. */
  const lead = (email: string, over: Record<string, unknown> = {}) => ({
    email,
    phone: '+639171234567',
    shopName: 'Aling Nena',
    shopKind: 'food',
    termsVersion: '2026-11',
    source: { channel: 'direct', campaign: null },
    eventId: `lead-${randomUUID()}`,
    fbp: null,
    fbc: null,
    pageUrl: PAGE,
    ...over,
  });

  /** Steps 2 and 3: the code is asked for and typed; answers the signed-in phone. */
  async function codeLogin(email: string, agent: Phone = phone(app)): Promise<Phone> {
    await agent.post('/auth/sign-up').send({ email }).expect(200);
    const code = await latestCode(email, /code/i);
    const who = await agent.post('/auth/sign-up/verify').send({ email, code }).expect(200);
    expect(who.body.needsPassword).toBe(true);
    return agent;
  }

  /** What the new page sends for the shop: only its name and type. */
  const shortShop = (shopName: string, leadId: string | null = null, kind = 'food') => ({
    leadId,
    shop: { shopName, kind, brandColor: null },
    eventId: `reg-${randomUUID()}`,
    fbp: null,
    fbc: null,
    pageUrl: PAGE,
  });

  async function shortOwner(name: string) {
    const email = uniqueEmail('short');
    const saved = await phone(app).post('/signup/leads').send(lead(email)).expect(201);
    const agent = await codeLogin(email);
    const made = await agent
      .post('/signup/shop')
      .send(shortShop(`${name} ${randomUUID().slice(0, 4)}`, saved.body.leadId))
      .expect(201);
    const { shop } = z
      .object({ shop: z.object({ id: z.string(), slug: z.string() }) })
      .parse((await agent.get('/owner/shop').expect(200)).body);
    return { email, agent, onboarding: OwnerOnboardingSchema.parse(made.body), ...shop };
  }

  const undone = (o: z.infer<typeof OwnerOnboardingSchema>) =>
    o.ownerSteps.filter((s) => !s.done).map((s) => s.step);

  const onboardingOf = async (agent: Phone) =>
    OwnerOnboardingSchema.parse((await agent.get('/owner/onboarding').expect(200)).body);

  const passwordDate = async (email: string) => {
    const rows = await asAdmin(() =>
      db.tx.execute(sql`select p.password_set_at::text as at from public.profiles p
        where p.id = ${userIds.get(email) ?? ''}::uuid`),
    );
    return z.array(z.object({ at: z.string().nullable() })).parse(rows.rows)[0]?.at ?? null;
  };
  const userIds = new Map<string, string>();

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
    const email = uniqueEmail('founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    founder = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('makes the shop from its name and type alone, and keeps the rest on the checklist', async () => {
    const owner = await shortOwner('Short Shop');
    expect(owner.onboarding.steps).toHaveLength(4);
    expect(undone(owner.onboarding)).toEqual(['name', 'city', 'password']);
    expect(owner.onboarding.facebook).toBe(false);

    // Everything the dashboard reads first loads with no city and no name.
    const settings = OwnerSettingsSchema.parse(
      (await owner.agent.get('/owner/settings').expect(200)).body,
    );
    expect(settings.shop.city).toBe('');
    const profile = OwnerProfileSchema.parse(
      (await owner.agent.get('/owner/profile').expect(200)).body,
    );
    expect(profile.unnamed).toBe(true);
    PlanSchema.parse((await owner.agent.get('/owner/plan').expect(200)).body);
  });

  it('Ask to go live waits for the name, the city and the password too', async () => {
    const { agent, id } = await shortOwner('Ask Later');
    const ask = () => agent.post('/owner/onboarding/ask').send({});

    // The shop's four are done by hand here; the owner's three are what is left.
    await asAdmin(async () => {
      await db.tx.execute(sql`
        insert into public.opening_hours (tenant_id, weekday, opens, closes) values (${id}::uuid, 1, '08:00', '17:00')`);
      await db.tx.execute(sql`
        insert into public.payment_accounts (tenant_id, method, sort) values (${id}::uuid, 'cash', 0)`);
      await db.tx.execute(sql`
        update public.storefront_content set published = jsonb_set(published, '{logo}', '"media/logo.webp"')
        where tenant_id = ${id}::uuid`);
      await db.tx.execute(sql`
        with c as (insert into public.categories (tenant_id, name, icon)
            values (${id}::uuid, 'Mains', '{"kind":"fluent","name":"burger"}') returning id)
        insert into public.items (tenant_id, category_id, name, base_price, status)
        select ${id}::uuid, c.id, 'Item ' || n, 10000, 'active' from c, generate_series(1, 5) n`);
    });
    const before = await onboardingOf(agent);
    expect(before.steps.every((s) => s.done)).toBe(true);
    expect((await ask().expect(409)).body.code).toBe('setup_incomplete');

    // The name, in Settings › Account.
    const profile = OwnerProfileSchema.parse((await agent.get('/owner/profile')).body);
    // Only the picture: the name guessed from the email is not saved as theirs.
    const picture = await agent.put('/owner/profile').send({ avatar: profile.avatar }).expect(200);
    expect(picture.body.unnamed).toBe(true);
    expect(undone(await onboardingOf(agent))).toEqual(['name', 'city', 'password']);
    await agent
      .put('/owner/profile')
      .send({ name: 'Nena Cruz', avatar: profile.avatar })
      .expect(200);
    expect(undone(await onboardingOf(agent))).toEqual(['city', 'password']);

    // The city, in Settings › Shop. The link stays as it was made.
    const link = (await agent.get('/owner/shop')).body.shop.slug;
    const { shop } = OwnerSettingsSchema.parse((await agent.get('/owner/settings')).body);
    await agent
      .put('/owner/settings/shop')
      .send({ ...shop, city: 'Marikina' })
      .expect(200);
    expect((await agent.get('/owner/shop')).body.shop.slug).toBe(link);
    // A page from before the city field leaves it out: the saved one stays.
    const older = { name: shop.name, contact: shop.contact };
    await agent.put('/owner/settings/shop').send(older).expect(200);
    expect(undone(await onboardingOf(agent))).toEqual(['password']);
    expect((await ask().expect(409)).body.code).toBe('setup_incomplete');

    await agent.post('/auth/first-password').send({ newPassword: 'My-first-pass-1' }).expect(200);
    expect(undone(await onboardingOf(agent))).toEqual([]);
    expect(OwnerOnboardingSchema.parse((await ask().expect(200)).body).stage).toBe('asked');

    // Meta hears the name and city the owner gave, as hashes, on this event.
    const event = await asAdmin(() =>
      db.tx
        .execute(sql`select user_data ? 'fn' as fn, user_data ? 'ct' as ct from public.track_events
        where tenant_id = ${id}::uuid and name = 'SubmitApplication'`),
    );
    expect(event.rows[0]).toEqual({ fn: true, ct: true });
  });

  it('the first password needs no second code, once; then it logs in and a change needs a code', async () => {
    const { agent, email } = await shortOwner('First Pass');
    await agent.post('/auth/first-password').send({ newPassword: 'short' }).expect(400);
    await agent.post('/auth/first-password').send({ newPassword: 'My-first-pass-1' }).expect(200);
    const again = await agent.post('/auth/first-password').send({ newPassword: 'My-other-pass-2' });
    expect(again.status).toBe(403);
    await phone(app).post('/auth/sign-in').send({ email, password: 'My-first-pass-1' }).expect(200);
    await phone(app)
      .post('/auth/first-password')
      .send({ newPassword: 'My-other-pass-2' })
      .expect(401);
  });

  it('a password date is written only on proof: a password login, never a code login', async () => {
    // Like a shop the founder made for a client: an account with no password.
    const email = uniqueEmail('client');
    const made = await founder
      .post('/admin/shops')
      .send({
        fullName: 'Client Owner',
        email,
        phone: '+639171234567',
        shopName: `Client ${randomUUID().slice(0, 4)}`,
        kind: 'food',
        city: 'Pasig',
      })
      .expect(201);
    const detail = AdminShopDetailSchema.parse(made.body);
    const step = (d: typeof detail) => d.ownerSteps.find((s) => s.step === 'password')?.done;
    expect(step(detail)).toBe(false);
    const read = async () =>
      AdminShopDetailSchema.parse(
        (await founder.get(`/admin/shops/${detail.id}`).expect(200)).body,
      );

    // Making the shop just sent this address an email; the next one waits a second.
    await new Promise((done) => setTimeout(done, 1100));
    await codeLogin(email);
    expect(step(await read())).toBe(false);

    // Forgot password sets one, and that is proof.
    const agent = phone(app);
    await new Promise((done) => setTimeout(done, 1100));
    await agent.post('/auth/forgot/code').send({ email }).expect(200);
    const code = await latestCode(email, /password/i);
    await agent
      .post('/auth/forgot/reset')
      .send({ email, code, newPassword: 'Client-pass-123' })
      .expect(200);
    expect(step(await read())).toBe(true);

    // An older owner with an empty date gets one at their next password login; the first date is kept.
    const old = uniqueEmail('older');
    userIds.set(old, await makeAccount(old));
    expect(await passwordDate(old)).toBeNull();
    await phone(app).post('/auth/sign-in').send({ email: old, password: 'wrong-pass' }).expect(401);
    expect(await passwordDate(old)).toBeNull();
    await signedIn(app, old);
    const first = await passwordDate(old);
    expect(first).not.toBeNull();
    await signedIn(app, old);
    expect(await passwordDate(old)).toBe(first);
  });

  it('a shop customer who signs up as an owner still owes a name, and stays the same member', async () => {
    const shop = await liveShop(app, 'SukiShop');
    const email = uniqueEmail('mila.santos');
    const customer = phone(app);
    await customer.post('/auth/member/code').send({ email }).expect(200);
    await customer
      .post('/auth/member/verify')
      .send({ email, code: await latestCode(email, /code/i) })
      .expect(200);
    await customer
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Mila Santos', phone: nextPhone() })
      .expect(200);
    const memberName = async () => {
      const rows = await asAdmin(() =>
        db.tx.execute(sql`select name from public.members where tenant_id = ${shop.shopId}::uuid`),
      );
      return rows.rows;
    };
    const before = await memberName();
    expect(before).toHaveLength(1);

    // The same email opens a shop. Her account name was never typed, so the step is not done.
    await new Promise((done) => setTimeout(done, 1100));
    const agent = await codeLogin(email);
    const made = await agent
      .post('/signup/shop')
      .send(shortShop(`Mila ${randomUUID().slice(0, 4)}`))
      .expect(201);
    expect(undone(OwnerOnboardingSchema.parse(made.body))).toContain('name');

    // She is still signed in as a customer, under the name she gave that shop.
    await customer.get(`/s/${shop.slug}/me`).expect(200);
    expect(await memberName()).toEqual(before);
  });

  it('a page opened before the change still signs up, with its name, city and password', async () => {
    const email = uniqueEmail('older-page');
    const saved = await phone(app)
      .post('/signup/leads')
      .send(lead(email, { fullName: 'Ana Cruz', shopName: undefined, shopKind: undefined }))
      .expect(201);
    const agent = phone(app);
    await agent.post('/auth/sign-up').send({ fullName: 'Ana Cruz', email }).expect(200);
    const code = await latestCode(email, /code/i);
    await agent.post('/auth/sign-up/verify').send({ email, code }).expect(200);
    const made = await agent
      .post('/signup/shop')
      .send(shopInput(`Older ${randomUUID().slice(0, 4)}`, 'food', saved.body.leadId, PASSWORD))
      .expect(201);
    expect(undone(OwnerOnboardingSchema.parse(made.body))).toEqual([]);
  });

  it('one Lead for one sign up, even when a wrong email is corrected', async () => {
    const wrong = uniqueEmail('worng');
    const right = uniqueEmail('right');
    const agent = phone(app);
    const first = await agent.post('/signup/leads').send(lead(wrong)).expect(201);
    expect(first.body.isNew).toBe(true);
    const second = await agent
      .post('/signup/leads')
      .send(lead(right, { leadSent: true }))
      .expect(201);
    expect(second.body.isNew).toBe(false);
    const events = await asAdmin(() =>
      db.tx.execute(sql`select count(*)::int as n from public.track_events where name = 'Lead'
        and lead_id in (${first.body.leadId}::uuid, ${second.body.leadId}::uuid)`),
    );
    expect(events.rows[0]).toEqual({ n: 1 });
  });

  it('Super Admin Leads show the shop when there is no owner name yet', async () => {
    const email = uniqueEmail('nameless');
    await phone(app)
      .post('/signup/leads')
      .send(lead(email, { shopName: 'Ukay ni Nena', shopKind: 'retail' }))
      .expect(201);
    const leads = z
      .array(AdminLeadSchema)
      .parse((await founder.get('/admin/leads').expect(200)).body);
    expect(leads.find((l) => l.email === email)).toMatchObject({
      named: false,
      fullName: 'No name yet',
      shopName: 'Ukay ni Nena',
      shopKind: 'retail',
    });
  });

  it('a shop with no city loads everywhere in Super Admin, live or not', async () => {
    const owner = await shortOwner('No City');
    const row = async () =>
      AdminShopListSchema.parse(
        (await founder.get('/admin/shops?filter=all').expect(200)).body,
      ).rows.find((r) => r.id === owner.id);
    expect(await row()).toMatchObject({ city: '', ownerSetupDone: 0, setupDone: 0 });
    const detail = AdminShopDetailSchema.parse(
      (await founder.get(`/admin/shops/${owner.id}`).expect(200)).body,
    );
    expect(detail.ownerSteps.map((s) => s.done)).toEqual([false, false, false]);
    expect(detail.ownerName).toBe('No name yet');

    // The founder may still open a shop early; its plan pages load on both sides.
    await founder.post(`/admin/shops/${owner.id}/approve`).send({}).expect(200);
    expect(await row()).toMatchObject({ city: '', stage: 'live' });
    PlanSchema.parse((await owner.agent.get('/owner/plan').expect(200)).body);
    await founder
      .post(`/admin/shops/${owner.id}/payments`)
      .send({
        months: 1,
        method: 'cash',
        reference: `CASH${randomUUID().slice(0, 4)}`,
        amount: 39_900,
        note: null,
      })
      .expect(201);
    AdminTodaySchema.parse((await founder.get('/admin/today').expect(200)).body);
    await founder.get('/admin/payments?view=all').expect(200);
    await phone(app).get(`/s/${owner.slug}`).expect(200);
  });

  it('two shops with one name get two links with no city to add', async () => {
    const name = `Twin ${randomUUID().slice(0, 4)}`;
    const slugs: string[] = [];
    for (const who of ['twin-a', 'twin-b']) {
      const agent = await codeLogin(uniqueEmail(who));
      await agent.post('/signup/shop').send(shortShop(name)).expect(201);
      slugs.push((await agent.get('/owner/shop')).body.shop.slug);
    }
    expect(slugs[1]).toBe(`${slugs[0]}-2`);
  });

  it('help mode sees the owner’s steps, not the founder’s', async () => {
    const owner = await ownerWithShop(app, 'Helped');
    const own = await onboardingOf(owner.agent);
    await founder
      .post('/admin/support')
      .send({ shopId: owner.shopId, reason: 'set_up' })
      .expect(201);
    // The help-mode tab names the shop it shows on every call (T134, audit M3).
    founder.set('x-help-shop', owner.shopId);
    const seen = await onboardingOf(founder);
    expect(seen.ownerSteps).toEqual(own.ownerSteps);
    await founder.post('/auth/first-password').send({ newPassword: 'Not-mine-123' }).expect(403);
    await founder.post('/admin/support/end').send({}).expect(200);
  });
});
