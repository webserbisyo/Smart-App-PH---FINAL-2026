import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  actorKey,
  ActivityPageSchema,
  ActivityTodaySchema,
  DeviceLinkSchema,
  FirstPinSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  pinRole,
  roleAllows,
  StaffDoorSchema,
  TeamPersonSchema,
  TeamSchema,
  type FirstPin,
  type PauseMode,
  type PersonInput,
  type StaffDoor,
  type StaffRole,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import { TeamJobs } from '../../src/team/team-jobs.js';
import {
  admin,
  apiRoutes,
  callRoute,
  integrationApp,
  liveShop,
  makeAccount,
  nextPhone,
  phone,
  putOnPro,
  signedIn,
  uniqueEmail,
} from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;

const JEN: PersonInput = {
  name: 'Jen Flores',
  role: 'cashier',
  avatar: { kind: 'face', style: 'soft', face: 3, theme: 'sky' },
};
const NICO: PersonInput = {
  name: 'Nico Santos',
  role: 'kitchen',
  avatar: { kind: 'initials', theme: 'mint' },
};
const MARCO: PersonInput = {
  name: 'Marco Diaz',
  role: 'manager',
  avatar: { kind: 'initials', theme: 'sky' },
};

describe('staff logins (T227)', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });

  afterAll(async () => {
    await app.close();
  });

  const asAdmin = <T>(fn: () => Promise<T>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, fn);
  const change = (query: ReturnType<typeof sql>) => asAdmin(() => db.tx.execute(query));

  const proShop = async (name: string, options: Parameters<typeof liveShop>[2] = {}) => {
    const shop = await liveShop(app, name, options);
    await putOnPro(app, shop.shopId);
    return shop;
  };
  const team = async (shop: Shop) =>
    TeamSchema.parse((await shop.agent.get('/owner/team').expect(200)).body);
  const add = async (shop: Shop, person: PersonInput): Promise<FirstPin> =>
    FirstPinSchema.parse((await shop.agent.post('/owner/team').send(person).expect(201)).body);

  /** The tablet at the counter: the owner logs in on it once and gives it to the team. */
  const tablet = async (shop: Shop, name = 'Counter tablet'): Promise<Agent> => {
    const agent = await signedIn(app, shop.email);
    await agent.post('/owner/team/devices').send({ name }).expect(201);
    return agent;
  };
  const doorOf = async (agent: Agent): Promise<StaffDoor> =>
    StaffDoorSchema.parse((await agent.get('/staff/door').expect(200)).body);
  const type = (agent: Agent, staffId: string, pin: string) =>
    agent.post('/staff/login').send({ staffId, pin });

  /** Taps the face, types the first PIN, picks an own one. */
  const firstLogin = async (agent: Agent, first: FirstPin, own = '4821') => {
    await type(agent, first.person.id, first.pin).expect(200);
    await agent.post('/staff/pin').send({ pin: own }).expect(200);
  };
  const logIn = (agent: Agent, staffId: string, pin = '4821') =>
    type(agent, staffId, pin).expect(200);

  const newOrder = (agent: Agent, shop: Shop, qty: number, key?: string) => {
    const call = agent.post('/owner/orders');
    if (key) call.set('Idempotency-Key', key);
    return call.send({
      payload: {
        type: 'pickup',
        scheduledAt: null,
        lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty, note: '' }],
        customer: { kind: 'guest', name: 'Ana', phone: nextPhone() },
        delivery: null,
        deliveryFee: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: false,
        override: false,
      },
      pay: { kind: 'paid', amount: null },
      handedOver: false,
      clientKey: randomUUID(),
    });
  };
  const orderIdOf = (body: unknown) => OwnerOrderCreatedSchema.parse(body).orderId;

  it('a first login: the owner sets up a tablet, Jen taps her face, picks her own PIN and is in', async () => {
    const shop = await proShop('staff-first');
    const before = await team(shop);
    expect(before.people.map((p) => p.role)).toEqual(['owner']);
    expect(before).toMatchObject({ devices: [], limit: 'small', pinsReady: true });

    const jen = await add(shop, JEN);
    expect(jen.person).toMatchObject({ name: 'Jen Flores', role: 'cashier', pin: 'starter' });

    // The owner's own login on the tablet ends when the tablet is given to the team.
    const device = await tablet(shop);
    await device.get('/owner/home').expect(401);
    const locked = await doorOf(device);
    if (locked.state !== 'locked') throw new Error(locked.state);
    expect(locked.device).toEqual({ kind: 'shared', name: 'Counter tablet' });
    expect(locked.people.map((p) => p.name)).toEqual(['Jen Flores']);

    const wrong = jen.pin === '9999' ? '9998' : '9999';
    const no = await type(device, jen.person.id, wrong).expect(401);
    expect(no.body.code).toBe('staff_pin_wrong');
    expect((await doorOf(device)).state).toBe('locked');

    // The first PIN opens only "pick your own PIN".
    const setup = await type(device, jen.person.id, jen.pin).expect(200);
    expect(StaffDoorSchema.parse(setup.body).state).toBe('setup');
    await device.get('/owner/orders?open=true').expect(401);
    for (const easy of ['1234', '1111', jen.pin]) {
      const refused = await device.post('/staff/pin').send({ pin: easy }).expect(422);
      expect(refused.body.code).toBe('pin_too_easy');
    }
    const inside = StaffDoorSchema.parse(
      (await device.post('/staff/pin').send({ pin: '4821' }).expect(200)).body,
    );
    expect(inside).toMatchObject({ state: 'in', person: { name: 'Jen Flores' }, limit: 'small' });
    await device.get('/owner/orders?open=true').expect(200);
    // Nobody's PIN is in an answer or in a table.
    expect(JSON.stringify(inside)).not.toContain('4821');

    const now = await team(shop);
    expect(now.people[1]).toMatchObject({ pin: 'own', onNow: true, where: 'Counter tablet' });
    expect(now.devices).toEqual([
      expect.objectContaining({ name: 'Counter tablet', usedBy: jen.person.id }),
    ]);

    // Lock: the same cookie opens nothing after it, and the first PIN is used up.
    await device.post('/staff/lock').expect(200);
    await device.get('/owner/orders?open=true').expect(401);
    await type(device, jen.person.id, jen.pin).expect(401);
    await logIn(device, jen.person.id);
    await device.get('/owner/orders?open=true').expect(200);
  });

  it('every route of every job: only what the job may do opens, also by typing the address', async () => {
    const shop = await proShop('staff-routes');
    const people = {
      cashier: await add(shop, JEN),
      kitchen: await add(shop, NICO),
      manager: await add(shop, MARCO),
    };
    await shop.agent.put('/owner/team/my-pin').send({ pin: '7305' }).expect(200);
    const owner = (await team(shop)).people[0];
    if (!owner) throw new Error('no owner');
    const routes = apiRoutes(app).filter((r) => r.permission !== null);
    expect(routes.length).toBeGreaterThan(100);

    const enter = async (role: StaffRole): Promise<Agent> => {
      const device = await tablet(shop, role);
      if (role === 'owner') await logIn(device, owner.id, '7305');
      else await firstLogin(device, people[role]);
      return device;
    };
    for (const role of ['cashier', 'kitchen', 'manager', 'owner'] as const) {
      let device = await enter(role);
      const wrong: string[] = [];
      let calls = 0;
      for (const { method, path, permission } of routes) {
        if (!permission) continue;
        // The rate limit counts per address; a new address keeps it out of this test.
        if (++calls % 60 === 0) device = await againFrom(device);
        const may = roleAllows(pinRole(role), permission);
        const res = await callRoute(device, method, path.replace(/:[A-Za-z]+/g, randomUUID()));
        const code = String(res.body?.code);
        const refused = ['not_allowed', 'email_login_needed'].includes(code);
        const expected =
          role === 'owner' && roleAllows('owner', permission)
            ? 'email_login_needed'
            : 'not_allowed';
        const right = may
          ? !refused && res.status !== 401 && res.status < 500
          : (res.status === 403 && code === expected) ||
            // An email login's own routes ask for one first, and the founder's do not exist for anyone else.
            (permission === 'account' && res.status === 401) ||
            (permission === 'platform:admin' && [401, 404].includes(res.status));
        if (!right) wrong.push(`${role} ${method} ${path} (${permission}): ${res.status} ${code}`);
      }
      expect(wrong).toEqual([]);
    }
  });

  /** The same browser seen from another address: its cookies move to a new agent. */
  const againFrom = async (agent: Agent): Promise<Agent> => {
    const next = phone(app);
    for (const name of ['sa_device', 'sa_staff']) {
      const cookie = agent.jar.getCookie(name, {
        domain: '127.0.0.1',
        path: '/',
        secure: false,
        script: false,
      });
      if (cookie) next.jar.setCookie(`${name}=${cookie.value}; Path=/`, '127.0.0.1');
    }
    return next;
  };
  const cookieOf = (agent: Agent, name: string): string =>
    agent.jar.getCookie(name, { domain: '127.0.0.1', path: '/', secure: false, script: false })
      ?.value ?? '';

  it("one shop's tablet opens nothing of another shop, whatever its cookies say", async () => {
    const a = await proShop('staff-wall-a');
    const b = await proShop('staff-wall-b');
    const jen = await add(a, JEN);
    const bea = await add(b, { ...JEN, name: 'Bea Santos' });
    const device = await tablet(a);
    await firstLogin(device, jen);
    const theirs = orderIdOf((await newOrder(b.agent, b, 1).expect(200)).body);
    expect((await device.get(`/owner/orders/${theirs}`).expect(404)).body.code).toBe('not_found');
    expect((await type(device, bea.person.id, bea.pin).expect(401)).body.code).toBe(
      'staff_pin_wrong',
    );

    // Shop B's id with shop A's tokens: the token has no row there.
    const forged = phone(app);
    for (const name of ['sa_device', 'sa_staff']) {
      const token = cookieOf(device, name).split('.')[1] ?? '';
      expect(token).toHaveLength(43);
      forged.jar.setCookie(`${name}=${b.shopId}.${token}; Path=/`, '127.0.0.1');
    }
    await forged.get('/owner/orders?open=true').expect(401);
    expect(await doorOf(forged)).toEqual({ state: 'none', unlinked: true });

    // A browser nobody let in sees no names at all.
    expect(await doorOf(phone(app))).toEqual({ state: 'none', unlinked: false });
    expect((await type(phone(app), jen.person.id, '4821').expect(401)).body.code).toBe(
      'device_unlinked',
    );
  });

  it('wrong tries: five and the person waits, also when they come together; ten and the PIN is off', async () => {
    const shop = await proShop('staff-tries');
    const jen = await add(shop, JEN);
    const device = await tablet(shop);
    await firstLogin(device, jen);
    await device.post('/staff/lock').expect(200);

    const burst = await Promise.all(
      Array.from({ length: 9 }, () => type(device, jen.person.id, '9035')),
    );
    const codes = burst.map((r) => String(r.body.code)).toSorted();
    expect(codes.filter((c) => c === 'staff_pin_wrong')).toHaveLength(5);
    expect(codes.filter((c) => c === 'staff_waiting')).toHaveLength(4);
    // The right PIN waits too, and the tablet says until when.
    expect((await type(device, jen.person.id, '4821').expect(429)).body.code).toBe('staff_waiting');
    const door = await doorOf(device);
    if (door.state !== 'locked') throw new Error(door.state);
    expect(door.people[0]).toMatchObject({ blocked: false });
    expect(Date.parse(door.people[0]?.waitUntil ?? '')).toBeGreaterThan(Date.now());

    await change(
      sql`update public.staff_pins set locked_until = now() - interval '1 second' where staff_id = ${jen.person.id}::uuid`,
    );
    for (let i = 0; i < 5; i++) await type(device, jen.person.id, '9035').expect(401);
    expect((await type(device, jen.person.id, '4821').expect(429)).body.code).toBe(
      'staff_pin_blocked',
    );
    expect((await team(shop)).people[1]?.pin).toBe('blocked');
    const fresh = FirstPinSchema.parse(
      (await shop.agent.post(`/owner/team/${jen.person.id}/pin`).expect(201)).body,
    );
    await firstLogin(device, fresh, '5093');
    await device.get('/owner/orders?open=true').expect(200);
  });

  it('five people, never six, also when two are added at once; the same name only once', async () => {
    const shop = await proShop('staff-five');
    const people: FirstPin[] = [];
    for (const name of ['Ana', 'Ben', 'Carla', 'Dan'])
      people.push(await add(shop, { ...JEN, name }));
    const twin = await shop.agent
      .post('/owner/team')
      .send({ ...JEN, name: 'ana' })
      .expect(409);
    expect(twin.body.code).toBe('person_name_taken');
    const both = await Promise.all(
      ['Ella', 'Finn'].map((name) => shop.agent.post('/owner/team').send({ ...JEN, name })),
    );
    expect(both.map((r) => r.status).toSorted()).toEqual([201, 409]);
    expect(both.find((r) => r.status === 409)?.body.code).toBe('staff_limit');

    // Turning one off makes room; turning them on again needs it.
    const dan = people[3]?.person.id ?? '';
    const off = TeamPersonSchema.parse(
      (await shop.agent.post(`/owner/team/${dan}/off`).expect(200)).body,
    );
    expect(off.offAt).not.toBeNull();
    await add(shop, { ...JEN, name: 'Gil' });
    expect((await shop.agent.post(`/owner/team/${dan}/on`).expect(409)).body.code).toBe(
      'staff_limit',
    );
    const list = await team(shop);
    expect(list.people.map((p) => p.name).slice(-1)).toEqual(['Dan']);
    // The owner's own row is not a person to change.
    const owner = list.people[0]?.id ?? '';
    await shop.agent.post(`/owner/team/${owner}/off`).expect(404);
    await shop.agent.patch(`/owner/team/${owner}`).send(JEN).expect(404);
  });

  it('turned off, moved to another job, or the device logged out: it counts from the next tap', async () => {
    const shop = await proShop('staff-off');
    const [jen, marco] = [await add(shop, JEN), await add(shop, MARCO)];
    const device = await tablet(shop);
    await firstLogin(device, marco);
    await device.get('/owner/home').expect(200);
    await shop.agent
      .patch(`/owner/team/${marco.person.id}`)
      .send({ ...MARCO, role: 'cashier' })
      .expect(200);
    await device.get('/owner/home').expect(403);
    await shop.agent.post(`/owner/team/${marco.person.id}/off`).expect(200);
    await device.get('/owner/orders?open=true').expect(401);
    expect((await type(device, marco.person.id, '4821').expect(401)).body.code).toBe(
      'staff_pin_wrong',
    );

    await firstLogin(device, jen);
    const [here] = (await team(shop)).devices;
    await shop.agent.post(`/owner/team/devices/${here?.id ?? ''}/unlink`).expect(200);
    await device.get('/owner/orders?open=true').expect(401);
    expect(await doorOf(device)).toEqual({ state: 'none', unlinked: true });
    await shop.agent.post(`/owner/team/devices/${here?.id ?? ''}/unlink`).expect(404);

    const said = ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity').query({ group: 'team' }).expect(200)).body,
    );
    expect(said.lines.map((l) => l.kind)).toEqual([
      'device_off',
      'person_off',
      'job_changed',
      'device_added',
      'person_added',
      'person_added',
    ]);
  });

  it('a link lets one phone in until its person logs in, and opens only for them (T242)', async () => {
    const shop = await proShop('staff-link');
    const [jen, marco] = [await add(shop, JEN), await add(shop, MARCO)];
    const make = async (staffId: string) =>
      DeviceLinkSchema.parse(
        (
          await shop.agent
            .post('/owner/team/devices/link')
            .send({ kind: 'own', staffId })
            .expect(201)
        ).body,
      );
    const old = await make(jen.person.id);
    const link = await make(jen.person.id);
    expect(link.device).toMatchObject({ name: 'Jen’s phone', staffId: jen.person.id });
    expect((await team(shop)).devices.map((d) => d.id)).toEqual([link.device.id]);

    // Both links work and Team shows one phone. Opened again (Messenger first, then Chrome), the last browser has it.
    const open = (agent: Agent, code: string) => agent.post('/staff/link').send({ code });
    await open(phone(app), old.code).expect(200);
    const [chat, mine] = [phone(app), phone(app)];
    await open(chat, link.code).expect(200);
    await open(mine, link.code).expect(200);
    expect(await doorOf(chat)).toEqual({ state: 'none', unlinked: true });
    const door = await doorOf(mine);
    if (door.state !== 'locked') throw new Error(door.state);
    expect(door.device).toEqual({ kind: 'own', name: 'Jen’s phone' });
    expect(door.people.map((p) => p.name)).toEqual(['Jen Flores']);
    await type(mine, marco.person.id, marco.pin).expect(401);
    await firstLogin(mine, jen);
    await mine.get('/owner/orders?open=true').expect(200);
    // Jen is in: neither link opens anything any more, and Jen's phone stays.
    for (const { code } of [old, link])
      expect((await open(phone(app), code).expect(410)).body.code).toBe('link_ended');
    expect((await team(shop)).devices.map((d) => d.id)).toEqual([link.device.id]);
    await mine.get('/owner/orders?open=true').expect(200);

    // Stopped by the owner, a person's links all stop.
    const [first, second] = [await make(marco.person.id), await make(marco.person.id)];
    await shop.agent.post(`/owner/team/devices/${second.device.id}/unlink`).expect(200);
    await open(phone(app), first.code).expect(410);

    const late = await make(marco.person.id);
    await change(
      sql`update public.shop_devices set link_expires_at = now() - interval '1 minute' where id = ${late.device.id}::uuid`,
    );
    await open(phone(app), late.code).expect(410);
    expect((await team(shop)).devices.map((d) => d.name)).toEqual(['Jen’s phone']);
    await open(phone(app), 'not-a-link-that-we-ever-made').expect(410);
  });

  it('the short team code opens the same phone as its link, in any case or with a dash, never another shop (T255)', async () => {
    const shop = await proShop('staff-code');
    const other = await proShop('staff-code-other');
    const jen = await add(shop, JEN);
    const made = DeviceLinkSchema.parse(
      (
        await shop.agent
          .post('/owner/team/devices/link')
          .send({ kind: 'own', staffId: jen.person.id })
          .expect(201)
      ).body,
    );
    expect(made.teamCode).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
    const open = (agent: Agent, code: string) => agent.post('/staff/link').send({ code });
    const typed = `${made.teamCode.slice(0, 4).toLowerCase()}-${made.teamCode.slice(4)}`;
    const mine = phone(app);
    await open(mine, typed).expect(200);
    const door = await doorOf(mine);
    if (door.state !== 'locked') throw new Error(door.state);
    expect(door.device).toEqual({ kind: 'own', name: 'Jen’s phone' });
    expect(door.people.map((p) => p.name)).toEqual(['Jen Flores']);
    // The other shop's owner never sees Jen's phone.
    expect((await team(other)).devices).toEqual([]);
    await firstLogin(mine, jen);
    // Jen is in: the code is over too, and so is a code nobody made.
    expect((await open(phone(app), made.teamCode).expect(410)).body.code).toBe('link_ended');
    await open(phone(app), 'ABCD-EFGH').expect(410);
    const kept = await change(
      sql`select code_hash from public.shop_devices where id = ${made.device.id}::uuid`,
    );
    expect(kept.rows).toEqual([{ code_hash: null }]);
  });

  it('a cashier gives back only up to the limit, one by one and for the day; a manager can', async () => {
    const shop = await proShop('staff-limit');
    const [jen, marco] = [await add(shop, JEN), await add(shop, MARCO)];
    const device = await tablet(shop);
    await firstLogin(device, marco);
    await firstLogin(device, jen);
    const sell = async (qty: number) =>
      orderIdOf((await newOrder(device, shop, qty).expect(200)).body);
    const cancel = (id: string) =>
      device.post(`/owner/orders/${id}/cancel`).send({ reason: 'No stock' });
    // ₱150 each: one is under ₱200, two are over it, and the fourth passes ₱500 on this day.
    const big = await sell(2);
    expect((await cancel(big).expect(403)).body.code).toBe('over_limit');
    const small = await Promise.all([1, 2, 3, 4].map(() => sell(1)));
    const answers = await Promise.all(small.map((id) => cancel(id)));
    expect(answers.map((r) => r.status).toSorted()).toEqual([200, 200, 200, 403]);

    await logIn(device, marco.person.id);
    await cancel(big).expect(200);
    const order = OwnerOrderSchema.parse((await device.get(`/owner/orders/${big}`)).body);
    expect(order.payments.map((p) => [p.kind, p.by])).toEqual([
      ['payment', expect.objectContaining({ kind: 'staff' })],
      ['give_back', expect.objectContaining({ kind: 'staff' })],
    ]);
    expect(
      order.payments.map((p) => (p.by?.kind === 'staff' ? p.by.person.name : p.by?.kind)),
    ).toEqual(['Jen Flores', 'Marco Diaz']);

    // The owner picks another rule: nothing alone. Only the owner's email login can.
    await device.put('/owner/team/limit').send({ limit: 'open' }).expect(403);
    await shop.agent.put('/owner/team/limit').send({ limit: 'ask' }).expect(200);
    await logIn(device, jen.person.id);
    const one = await sell(1);
    expect((await cancel(one).expect(403)).body.code).toBe('over_limit');
    await shop.agent.post(`/owner/orders/${one}/cancel`).send({ reason: 'No stock' }).expect(200);

    // Activity says it for each person (T227), and shows one person's lines when asked.
    const today = ActivityTodaySchema.parse(
      (await shop.agent.get('/owner/activity/today').expect(200)).body,
    );
    expect(today.people.map((p) => [actorKey(p.by), p.out, p.outTimes])).toEqual([
      ['owner', 15000, 1],
      [jen.person.id, 45000, 3],
      [marco.person.id, 30000, 1],
    ]);
    const linesOf = async (who: string) =>
      ActivityPageSchema.parse(
        (await shop.agent.get('/owner/activity').query({ group: 'money', who }).expect(200)).body,
      ).lines.map((l) => actorKey(l.by));
    expect(await linesOf(jen.person.id)).toEqual(Array(3).fill(jen.person.id));
    expect(await linesOf('owner')).toEqual(['owner']);
    expect(await linesOf('support')).toEqual([]);
    expect(await linesOf(randomUUID())).toEqual([]);
    await shop.agent.get('/owner/activity').query({ who: 'x' }).expect(400);
  });

  it('a manager slows or stops the orders in a rush, a cashier can not, and Activity says who', async () => {
    const shop = await proShop('staff-pause');
    const [jen, marco] = [await add(shop, JEN), await add(shop, MARCO)];
    const device = await tablet(shop);
    await firstLogin(device, marco);
    const press = (agent: Agent, mode: PauseMode) => agent.post('/owner/pause').send({ mode });
    // Opened while open and paused twice change nothing, so they write nothing.
    for (const mode of ['resume', 'busy_15', 'pause', 'pause'] as const)
      await press(device, mode).expect(200);
    // The shop as customers see it is what New order, the shop's name and "Closed" read.
    await device.get('/owner/storefront').expect(200);
    await device.get('/owner/storefront/draft').expect(403);
    await press(shop.agent, 'resume').expect(200);
    await firstLogin(device, jen);
    await press(device, 'pause').expect(403);
    await device.get('/owner/storefront').expect(200);
    const { lines } = ActivityPageSchema.parse(
      (await shop.agent.get('/owner/activity').query({ group: 'orders' }).expect(200)).body,
    );
    expect(lines.map((l) => [l.kind, actorKey(l.by)])).toEqual([
      ['shop_opened', 'owner'],
      ['shop_paused', marco.person.id],
      ['shop_busy', marco.person.id],
    ]);
  });

  it('one tap sent twice by a person counts once', async () => {
    const shop = await proShop('staff-twice');
    const jen = await add(shop, JEN);
    const device = await tablet(shop);
    await firstLogin(device, jen);
    const key = randomUUID();
    const first = (await newOrder(device, shop, 1, key).expect(200)).body;
    const again = (await newOrder(device, shop, 1, key).expect(200)).body;
    expect(again).toEqual(first);
  });

  it('Starter pauses the team, and Pro opens it again with nothing lost', async () => {
    const shop = await proShop('staff-starter');
    const jen = await add(shop, JEN);
    const device = await tablet(shop);
    await firstLogin(device, jen);
    await change(
      sql`update public.tenants set plan_tier = 'starter', pro_price_monthly = null where id = ${shop.shopId}::uuid`,
    );
    expect((await device.get('/owner/orders?open=true').expect(403)).body.code).toBe('plan_needed');
    expect((await doorOf(device)).state).toBe('paused');
    expect((await type(device, jen.person.id, '4821').expect(403)).body.code).toBe('plan_needed');
    await shop.agent.get('/owner/team').expect(403);
    await shop.agent.get('/owner/orders?open=true').expect(200);

    await putOnPro(app, shop.shopId);
    expect((await doorOf(device)).state).toBe('locked');
    await logIn(device, jen.person.id);
    await device.get('/owner/orders?open=true').expect(200);
  });

  it('a login nobody uses ends by itself, and a month later the night cleans up', async () => {
    const shop = await proShop('staff-idle');
    const jen = await add(shop, JEN);
    const device = await tablet(shop);
    await firstLogin(device, jen);
    await change(
      sql`update public.staff_sessions set used_at = now() - interval '16 minutes' where staff_id = ${jen.person.id}::uuid`,
    );
    await device.get('/owner/orders?open=true').expect(401);
    expect((await doorOf(device)).state).toBe('locked');
    expect((await team(shop)).people[1]).toMatchObject({ onNow: false, where: 'Counter tablet' });

    await logIn(device, jen.person.id);
    await device.post('/staff/lock').expect(200);
    await change(
      sql`update public.staff_sessions set used_at = now() - interval '40 days' where staff_id = ${jen.person.id}::uuid`,
    );
    await app.get(TeamJobs).removeOld();
    const left = await asAdmin(async () => {
      const rows = await db.tx.execute(
        sql`select count(*)::integer as n from public.staff_sessions where staff_id = ${jen.person.id}::uuid`,
      );
      return z.array(z.object({ n: z.number() })).parse(rows.rows)[0]?.n;
    });
    expect(left).toBe(1);
    expect((await team(shop)).people[1]?.lastSeenAt).not.toBeNull();
    await logIn(device, jen.person.id);
  });

  it("our support can look at a shop's team, never change it or see a PIN", async () => {
    const shop = await proShop('staff-help');
    const jen = await add(shop, JEN);
    const email = uniqueEmail('founder');
    const id = await makeAccount(email);
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    const founder = await signedIn(app, email);
    await founder
      .post('/admin/support')
      .send({ shopId: shop.shopId, reason: 'fix_problem' })
      .expect(201);
    const help = { 'x-help-shop': shop.shopId };
    const seen = await founder.get('/owner/team').set(help).expect(200);
    expect(JSON.stringify(seen.body)).not.toContain(jen.pin);
    for (const [method, path] of [
      ['POST', '/owner/team'],
      ['POST', `/owner/team/${jen.person.id}/pin`],
      ['PUT', '/owner/team/limit'],
      ['POST', '/owner/team/devices'],
    ] as const) {
      const res = await callRoute(founder, method, path, {}).set(help);
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'support_locked']);
    }
  });
});
