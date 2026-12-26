import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { StarterPinSchema } from '@smartapp/core';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import {
  admin,
  integrationApp,
  latestCode,
  liveShop,
  nextPhone,
  phone,
  uniqueEmail,
} from './support.js';

const CODE_MAIL = /./;

describe('a member changes their own card (T217)', () => {
  let app: NestExpressApplication;
  type Shop = Awaited<ReturnType<typeof liveShop>>;
  type Phone = ReturnType<typeof phone>;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  /** A member the shop added, logged in on a phone with their own PIN 7294. */
  async function nena(shop: Shop, mobile = nextPhone()) {
    const res = await shop.agent
      .post('/owner/members')
      .send({
        name: 'Aling Nena',
        phone: mobile,
        email: null,
        stamps: 0,
        agreed: true,
        sharedPhoneOk: true,
      })
      .expect(200);
    const made = StarterPinSchema.parse(res.body);
    const agent = phone(app);
    await agent
      .post(`/s/${shop.slug}/pin/login`)
      .send({ who: made.member.memberCode, pin: made.pin })
      .expect(200);
    await agent
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: 'Aling Nena', phone: mobile, pin: '7294', agreed: true })
      .expect(200);
    return { id: made.member.id, code: made.member.memberCode ?? '', mobile, agent };
  }

  async function emailCode(email: string): Promise<string> {
    await phone(app).post('/auth/member/code').send({ email }).expect(200);
    return latestCode(email, CODE_MAIL);
  }

  /** Joined by themselves with an email code. */
  async function joined(shop: Shop, email: string, agent = phone(app)): Promise<Phone> {
    const code = await emailCode(email);
    await agent.post('/auth/member/verify').send({ email, code }).expect(200);
    await agent
      .post(`/s/${shop.slug}/members`)
      .send({ name: 'Ana Cruz', phone: nextPhone() })
      .expect(200);
    return agent;
  }

  const put = (agent: Phone, shop: Shop, what: string, body: object) =>
    agent.put(`/s/${shop.slug}/me/${what}`).send(body);

  it('saves a name as it is, and a new mobile only with the right PIN', async () => {
    const shop = await liveShop(app, 'mydetails');
    const { id, agent, mobile } = await nena(shop);
    expect((await agent.get(`/s/${shop.slug}/me/login`).expect(200)).body).toEqual({
      hasPin: true,
      pinLength: 4,
      confirmed: false,
    });

    const named = await put(agent, shop, 'details', {
      name: 'Nena Reyes',
      phone: mobile,
      proof: null,
    }).expect(200);
    expect(named.body).toMatchObject({ name: 'Nena Reyes' });

    const next = nextPhone();
    const change = (proof: object | null) =>
      put(agent, shop, 'details', { name: 'Nena Reyes', phone: next, proof });
    expect((await change(null).expect(409)).body.code).toBe('confirm_needed');
    expect((await change({ pin: '1111' }).expect(422)).body.code).toBe('pin_wrong');
    // A code cannot stand in for a card with no email on it.
    expect((await change({ code: '123456' }).expect(422)).body.code).toBe('invalid_code');
    const moved = await change({ pin: '7294' }).expect(200);
    expect(moved.body.phone).not.toBe(named.body.phone);

    const panel = await shop.agent.get(`/owner/members/${id}`).expect(200);
    expect(panel.body.changes.slice(0, 2)).toEqual([
      expect.objectContaining({ what: 'phone', by: 'member' }),
      expect.objectContaining({ what: 'name', by: 'member' }),
    ]);
  });

  it('wrong PINs here count with the ones on Log in, even sent all at once', async () => {
    const shop = await liveShop(app, 'mypintries');
    const { agent, code } = await nena(shop);
    const next = nextPhone();
    const tries = await Promise.all(
      Array.from({ length: 8 }, (_, n) =>
        put(agent, shop, 'details', { name: 'Nena', phone: next, proof: { pin: `31${n}7` } }),
      ),
    );
    expect(new Set(tries.map((r) => r.status))).toEqual(new Set([422]));
    // Five wrong: the right PIN waits too, here and on Log in.
    await put(agent, shop, 'details', { name: 'Nena', phone: next, proof: { pin: '7294' } }).expect(
      422,
    );
    await phone(app).post(`/s/${shop.slug}/pin/login`).send({ who: code, pin: '7294' }).expect(401);
  });

  it('a new PIN signs out other phones and keeps this one', async () => {
    const shop = await liveShop(app, 'mynewpin');
    const { agent, code } = await nena(shop);
    const login = (pin: string, on = phone(app)) =>
      on.post(`/s/${shop.slug}/pin/login`).send({ who: code, pin });
    const other = phone(app);
    await login('7294', other).expect(200);

    const save = (pin: string, proof: object | null) => put(agent, shop, 'pin', { pin, proof });
    await save('8305', null).expect(409);
    expect((await save('1234', { pin: '7294' }).expect(422)).body.code).toBe('pin_too_easy');
    await save('830516', { pin: '7294' }).expect(422);
    await save('8305', { pin: '7294' }).expect(200);

    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body).not.toBeNull();
    expect((await other.get(`/s/${shop.slug}/me`).expect(200)).body).toBeNull();
    await login('7294').expect(401);
    await login('8305').expect(200);
  });

  it('adds an email with its code; the code then logs in to the same card', async () => {
    const shop = await liveShop(app, 'myemail');
    const { id, agent } = await nena(shop);
    const email = uniqueEmail('nena');
    const code = await emailCode(email);
    const wrong = code === '111111' ? '222222' : '111111';
    await put(agent, shop, 'email', { email, code: wrong }).expect((r) =>
      expect(r.body.code).toBe('invalid_code'),
    );
    const saved = await put(agent, shop, 'email', { email, code }).expect(200);
    expect(saved.body.email).toBe(email);
    // The shop can no longer change it for them.
    const panel = await shop.agent.get(`/owner/members/${id}`).expect(200);
    expect(panel.body).toMatchObject({ email, emailLinked: true });
    expect(panel.body.changes[0]).toMatchObject({ what: 'email', by: 'member' });
  });

  it('changing an email moves the card here only, tells the old one, and never takes another member’s', async () => {
    const [shop, second] = await Promise.all([liveShop(app, 'mymove'), liveShop(app, 'mymovetwo')]);
    const old = uniqueEmail('ana');
    const agent = await joined(shop, old);
    await agent
      .post(`/s/${second.slug}/members`)
      .send({ name: 'Ana Cruz', phone: nextPhone() })
      .expect(200);
    const taken = uniqueEmail('ben');
    await joined(shop, taken);

    const next = uniqueEmail('ananew');
    const sender = app.get(EmailSender);
    if (!(sender instanceof RecordingEmailSender)) throw new Error('Tests never send real email.');
    await put(agent, shop, 'email', { email: next, code: await emailCode(next) }).expect(200);
    await expect.poll(() => sender.sent.filter((m) => m.to === old).length).toBe(1);

    // Still logged in at both; the other shop keeps the old email.
    expect((await agent.get(`/s/${shop.slug}/me`).expect(200)).body.email).toBe(next);
    expect((await agent.get(`/s/${second.slug}/me`).expect(200)).body.email).toBe(old);

    // Ben's email has a card here: refused, even with a right code.
    const { agent: nenaPhone } = await nena(shop);
    const code = await freshCodeFor(taken);
    const refused = await put(nenaPhone, shop, 'email', { email: taken, code }).expect(409);
    expect(refused.body.code).toBe('member_email_taken');
  });

  it('right after an email login a first PIN needs no second code', async () => {
    const shop = await liveShop(app, 'myfirstpin');
    const agent = await joined(shop, uniqueEmail('ana'));
    expect((await agent.get(`/s/${shop.slug}/me/login`).expect(200)).body).toMatchObject({
      hasPin: false,
      confirmed: true,
    });
    await put(agent, shop, 'pin', { pin: '8305', proof: null }).expect(200);
    expect((await agent.get(`/s/${shop.slug}/me/login`).expect(200)).body.hasPin).toBe(true);
  });

  it('nothing answers without a login, or at another shop', async () => {
    const [shop, second] = await Promise.all([liveShop(app, 'mywall'), liveShop(app, 'mywalltwo')]);
    const { agent, mobile } = await nena(shop);
    const body = { name: 'Nena', phone: mobile, proof: { pin: '7294' } };
    await put(agent, second, 'details', body).expect(401);
    await put(phone(app), shop, 'details', body).expect(401);
    await put(phone(app), shop, 'pin', { pin: '8305', proof: { pin: '7294' } }).expect(401);
    await phone(app).get(`/s/${shop.slug}/me/login`).expect(401);
  });

  it('keeps one default address', async () => {
    const shop = await liveShop(app, 'mydefault');
    const { agent } = await nena(shop);
    const place = (addressLine: string, isDefault: boolean) => ({
      id: 'new',
      label: 'Home',
      addressLine,
      houseNo: null,
      floor: null,
      landmark: null,
      spot: null,
      zoneId: null,
      isDefault,
    });
    await put(agent, shop, 'addresses', place('12 Mabini St', true)).expect(200);
    const two = await put(agent, shop, 'addresses', place('88 Rizal Ave', true)).expect(200);
    expect(two.body).toEqual([
      expect.objectContaining({ addressLine: '12 Mabini St', isDefault: false }),
      expect.objectContaining({ addressLine: '88 Rizal Ave', isDefault: true }),
    ]);
  });

  // Supabase waits between two codes to one email, so the second one is made by its admin API.
  async function freshCodeFor(email: string): Promise<string> {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error) throw error;
    return data.properties.email_otp;
  }
});
