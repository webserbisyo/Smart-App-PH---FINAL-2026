import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { MemberAccountSchema, StarterPinSchema } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { Db } from '../../src/db/db.service.js';
import { PlanJobs } from '../../src/platform/plan-jobs.js';
import { integrationApp, latestCode, liveShop, nextPhone, phone, uniqueEmail } from './support.js';

const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;

describe('members the shop adds and PIN login (T216)', () => {
  let app: NestExpressApplication;
  let db: Db;
  type Shop = Awaited<ReturnType<typeof liveShop>>;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  const typed = (over: Record<string, unknown> = {}) => ({
    name: 'Aling Nena',
    phone: nextPhone(),
    email: null,
    stamps: 0,
    agreed: true,
    sharedPhoneOk: false,
    ...over,
  });

  async function add(shop: Shop, over: Record<string, unknown> = {}) {
    const res = await shop.agent.post('/owner/members').send(typed(over)).expect(200);
    return StarterPinSchema.parse(res.body);
  }

  function login(shop: Shop, who: string, pin: string, agent = phone(app)) {
    return agent.post(`/s/${shop.slug}/pin/login`).send({ who, pin });
  }

  /** Logs in with the starter PIN and sets their own. */
  async function settled(shop: Shop, over: Record<string, unknown> = {}, own = '7294') {
    const made = await add(shop, over);
    const agent = phone(app);
    const first = await login(shop, made.member.memberCode, made.pin, agent).expect(200);
    expect(first.body).toMatchObject({ step: 'setup', name: made.member.name, pinLength: 4 });
    const done = await agent
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: made.member.name, phone: made.member.phone, pin: own, agreed: true })
      .expect(200);
    return { made, agent, account: MemberAccountSchema.parse(done.body) };
  }

  it('adds a member with old stamps, then the first login sets their own PIN', async () => {
    const shop = await liveShop(app, 'pinadd');
    const { made, agent, account } = await settled(shop, { stamps: 3 });
    expect(made.pin).toMatch(/^\d{4}$/);
    expect(made.member).toMatchObject({
      name: 'Aling Nena',
      email: null,
      emailLinked: false,
      pin: { state: 'starter' },
      changes: [{ what: 'added', by: 'shop' }],
    });
    expect(account).toMatchObject({ name: 'Aling Nena', email: null, balance: 3 });

    // This phone is logged in here, and the starter PIN no longer opens anything.
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toMatchObject({
      name: 'Aling Nena',
    });
    await login(shop, made.member.phone ?? '', made.pin).expect(401);
    const again = await login(shop, made.member.phone ?? '', '7294').expect(200);
    expect(again.body).toEqual({ step: 'in' });

    const panel = await shop.agent.get(`/owner/members/${made.member.id}`).expect(200);
    expect(panel.body.pin).toEqual({ state: 'own', until: null });
    expect(panel.body.changes[0]).toMatchObject({ what: 'own_pin', by: 'member' });
    // No PIN and no hash ever leaves the server.
    expect(JSON.stringify(panel.body)).not.toMatch(/7294|pinHash|v1\./);

    // Sign out closes the card on this phone.
    await agent.post('/auth/member/sign-out').send({}).expect(200);
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
  });

  it('a starter PIN alone opens nothing but the first-login step', async () => {
    const shop = await liveShop(app, 'pinstart');
    const made = await add(shop);
    const agent = phone(app);
    await login(shop, made.member.memberCode, made.pin, agent).expect(200);
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
    const setup = (pin: string) =>
      agent
        .post(`/s/${shop.slug}/pin/setup`)
        .send({ name: 'Nena', phone: made.member.phone, pin, agreed: true });
    for (const easy of ['1234', '1111', made.pin]) {
      const res = await setup(easy).expect(422);
      expect(res.body.code).toBe('pin_too_easy');
    }
    await setup('729').expect(400);
    await phone(app)
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: 'Nena', phone: made.member.phone, pin: '7294', agreed: true })
      .expect(401);
  });

  it('answers every failed login the same, and stops after 5 wrong tries', async () => {
    const shop = await liveShop(app, 'pinlock');
    const { made } = await settled(shop);
    const who = made.member.phone ?? '';
    const unknown = await login(shop, nextPhone(), '7294').expect(401);
    const wrong = await login(shop, who, '8305').expect(401);
    const plain = (body: Record<string, unknown>) => ({ code: body.code, message: body.message });
    expect(plain(wrong.body)).toEqual(plain(unknown.body));
    expect(wrong.body.code).toBe('pin_login_failed');
    for (let i = 0; i < 4; i += 1) await login(shop, who, '8305').expect(401);
    // Now waiting: the right PIN gets the same answer.
    const locked = await login(shop, who, '7294').expect(401);
    expect(plain(locked.body)).toEqual(plain(unknown.body));

    // After the wait it opens again; ten wrong in a day turn it off until the shop makes a new one.
    const waitOver = () =>
      db.run(ADMIN, () =>
        db.tx.execute(
          sql`update public.member_pins set locked_until = now() - interval '1 second' where member_id = ${made.member.id}::uuid`,
        ),
      );
    await waitOver();
    for (let i = 0; i < 5; i += 1) await login(shop, who, '8305').expect(401);
    await waitOver();
    await login(shop, who, '7294').expect(401);
    const panel = await shop.agent.get(`/owner/members/${made.member.id}`).expect(200);
    expect(panel.body.pin.state).toBe('off');
    const fresh = StarterPinSchema.parse(
      (await shop.agent.post(`/owner/members/${made.member.id}/starter-pin`).send({}).expect(200))
        .body,
    );
    await login(shop, who, fresh.pin).expect(200);
  });

  it('never lets many tries at once past the limit', async () => {
    const shop = await liveShop(app, 'pinrace');
    const { made } = await settled(shop);
    const who = made.member.memberCode;
    await Promise.all(Array.from({ length: 12 }, () => login(shop, who, '8305').expect(401)));
    const { rows } = await db.run(ADMIN, () =>
      db.tx.execute(
        sql`select fails, day_fails from public.member_pins where member_id = ${made.member.id}::uuid`,
      ),
    );
    expect(rows[0]).toEqual({ fails: 5, day_fails: 5 });
  });

  it('a new starter PIN signs the phones out, and an ended one opens nothing', async () => {
    const shop = await liveShop(app, 'pinreset');
    const { made, agent } = await settled(shop);
    const fresh = StarterPinSchema.parse(
      (await shop.agent.post(`/owner/members/${made.member.id}/starter-pin`).send({}).expect(200))
        .body,
    );
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
    await db.run(ADMIN, () =>
      db.tx.execute(
        sql`update public.member_pins set expires_at = now() - interval '1 minute' where member_id = ${made.member.id}::uuid`,
      ),
    );
    await login(shop, made.member.memberCode, fresh.pin).expect(401);
    const panel = await shop.agent.get(`/owner/members/${made.member.id}`).expect(200);
    expect(panel.body.pin.state).toBe('expired');
  });

  it('asks before a family shares a number, then asks them for the code only when needed', async () => {
    const shop = await liveShop(app, 'pinfamily');
    const mobile = nextPhone();
    const a = await settled(shop, { phone: mobile, name: 'Nena' }, '7294');
    const refused = await shop.agent
      .post('/owner/members')
      .send(typed({ phone: mobile }))
      .expect(409);
    expect(refused.body.code).toBe('member_phone_shared');
    const b = await settled(shop, { phone: mobile, name: 'Tito', sharedPhoneOk: true }, '7295');

    const agent = phone(app);
    await login(shop, mobile, '7295', agent).expect(200);
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body.name).toBe('Tito');

    // Same PIN on both: the number is not enough any more.
    await db.run(ADMIN, () =>
      db.tx.execute(
        sql`delete from public.member_pins where member_id = ${b.made.member.id}::uuid`,
      ),
    );
    const starter = StarterPinSchema.parse(
      (await shop.agent.post(`/owner/members/${b.made.member.id}/starter-pin`).send({}).expect(200))
        .body,
    );
    const step = phone(app);
    await login(shop, b.made.member.memberCode, starter.pin, step).expect(200);
    await step
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: 'Tito', phone: mobile, pin: '7294', agreed: true })
      .expect(200);
    const both = await login(shop, mobile, '7294').expect(409);
    expect(both.body.code).toBe('pin_needs_code');
    await login(shop, a.made.member.memberCode, '7294').expect(200);
  });

  it('keeps each PIN and login at its own shop', async () => {
    const one = await liveShop(app, 'pinone');
    const two = await liveShop(app, 'pintwo');
    const { made, agent } = await settled(one);
    await login(two, made.member.phone ?? '', '7294').expect(401);
    await login(two, made.member.memberCode, '7294').expect(401);
    expect((await agent.get(`/s/${two.slug}/me`).expect(200)).body).toBeNull();
    // The other owner finds no such member.
    const body = { name: 'X', phone: nextPhone(), email: null };
    await two.agent.put(`/owner/members/${made.member.id}/details`).send(body).expect(404);
    await two.agent.post(`/owner/members/${made.member.id}/starter-pin`).send({}).expect(404);
    await phone(app).post('/owner/members').send(typed()).expect(401);

    // One phone may hold a card at both shops.
    const other = await add(two);
    await login(two, other.member.memberCode, other.pin, agent).expect(200);
    await agent
      .post(`/s/${two.slug}/pin/setup`)
      .send({ name: 'Nena Two', phone: other.member.phone, pin: '9153', agreed: true })
      .expect(200);
    expect((await agent.get(`/s/${one.slug}/me`).expect(200)).body.name).toBe('Aling Nena');
    expect((await agent.get(`/s/${two.slug}/me`).expect(200)).body.name).toBe('Nena Two');
  });

  it('uses the shop settings: 6 digits, one shared starter PIN', async () => {
    const shop = await liveShop(app, 'pinsix');
    expect((await shop.agent.get('/owner/pin-settings').expect(200)).body).toEqual({
      length: 4,
      sharedPin: null,
    });
    await shop.agent.put('/owner/pin-settings').send({ length: 6, sharedPin: '4071' }).expect(400);
    await shop.agent
      .put('/owner/pin-settings')
      .send({ length: 6, sharedPin: '407193' })
      .expect(200);
    const made = await add(shop);
    expect(made.pin).toBe('407193');
    const first = await login(shop, made.member.memberCode, '407193').expect(200);
    expect(first.body.pinLength).toBe(6);
  });

  it('the shop fixes details; an email login is only the member’s to change', async () => {
    const shop = await liveShop(app, 'pinedit');
    const made = await add(shop);
    const email = uniqueEmail('nena');
    const next = { name: 'Nena Cruz', phone: nextPhone(), email };
    const saved = await shop.agent
      .put(`/owner/members/${made.member.id}/details`)
      .send(next)
      .expect(200);
    expect(saved.body).toMatchObject({ name: 'Nena Cruz', email });
    expect(saved.body.changes.map((c: { what: string }) => c.what).sort()).toEqual([
      'added',
      'email',
      'name',
      'phone',
    ]);
    const taken = await shop.agent.post('/owner/members').send(typed({ email })).expect(409);
    expect(taken.body.code).toBe('member_email_taken');

    // The same email's code login takes over the card the shop made, then the email is locked.
    const agent = phone(app);
    await agent.post('/auth/member/code').send({ email }).expect(200);
    const code = await latestCode(email, /code/i);
    await agent.post('/auth/member/verify').send({ email, code }).expect(200);
    const joined = await agent
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Nena Cruz', phone: next.phone, avatar: { kind: 'initials', theme: 'sky' } })
      .expect(200);
    expect(joined.body.memberCode).toBe(made.member.memberCode);
    const locked = await shop.agent
      .put(`/owner/members/${made.member.id}/details`)
      .send({ ...next, email: uniqueEmail('other') })
      .expect(409);
    expect(locked.body.code).toBe('member_email_linked');
  });

  it('Remove member leaves no PIN and no logged-in phone', async () => {
    const shop = await liveShop(app, 'pinremove');
    const { made, agent } = await settled(shop);
    await shop.agent.post(`/owner/members/${made.member.id}/remove`).send({}).expect(200);
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
    await login(shop, made.member.memberCode, '7294').expect(401);
    const { rows } = await db.run(ADMIN, () =>
      db.tx.execute(sql`
        select (select count(*)::int from public.member_pins where tenant_id = ${shop.shopId}::uuid) as pins,
               (select count(*)::int from public.member_sessions where tenant_id = ${shop.shopId}::uuid) as phones`),
    );
    expect(rows[0]).toEqual({ pins: 0, phones: 0 });
  });

  it('a member logged in with a PIN orders and earns like any other', async () => {
    const shop = await liveShop(app, 'pinorder');
    const { made, agent } = await settled(shop);
    const placed = await agent
      .post(`/s/${shop.slug}/orders`)
      .send({
        type: 'pickup',
        scheduledAt: null,
        lines: [
          { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' },
        ],
        customer: { name: 'Aling Nena', phone: nextPhone(), email: null },
        delivery: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: false,
        clientKey: randomUUID(),
      })
      .expect(200);
    const { rows } = await db.run(ADMIN, () =>
      db.tx.execute(
        sql`select member_id from public.orders where id = ${placed.body.orderId}::uuid`,
      ),
    );
    expect(rows[0]?.member_id).toBe(made.member.id);
  });

  it('ended logins are cleared at night', async () => {
    const shop = await liveShop(app, 'pinnight');
    const { agent } = await settled(shop);
    await db.run(ADMIN, () =>
      db.tx.execute(
        sql`with gone as (delete from public.member_sessions where tenant_id = ${shop.shopId}::uuid returning *)
            insert into public.member_sessions (tenant_id, member_id, kind, token_hash, expires_at)
            select tenant_id, member_id, kind, token_hash, now() - interval '1 minute' from gone`,
      ),
    );
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
    await app.get(PlanJobs).oldMemberSessions();
    const { rows } = await db.run(ADMIN, () =>
      db.tx.execute(
        sql`select count(*)::int as n from public.member_sessions where tenant_id = ${shop.shopId}::uuid`,
      ),
    );
    expect(rows[0]).toEqual({ n: 0 });
  });
});
