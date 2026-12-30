import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AskSchema,
  ArmedDeviceSchema,
  DeviceLinkSchema,
  DrawersPageSchema,
  FirstPinSchema,
  OfflineDevicesSchema,
  DeletedSetSchema,
  OwnerOptionGroupSchema,
  MyDrawerSchema,
  OwnerVouchersSchema,
  OwnerClaimSchema,
  PaymentSchema,
  SaveVariantTemplateResultSchema,
  TeamSchema,
  UploadResultSchema,
  type OrderPayload,
  type PersonInput,
  type StampCardSettings,
  type VoucherInput,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../../src/db/db.service.js';
import {
  admin,
  apiRoutes,
  callRoute,
  integrationApp,
  latestCode,
  liveShop,
  makeAccount,
  nextPhone,
  ownerWithShop,
  phone,
  PASSWORD,
  putOnPro,
  signedIn,
  uniqueEmail,
  WEBP,
  welcomeOn,
} from './support.js';

// The four checks added before launch (T136): one shop can never reach another's data on any owner route,
// a demo shop's login never lands on sign-up, login and code routes stop repeated tries, and a payment photo
// that is not a picture or is too big never reaches the owner.

type Shop = Awaited<ReturnType<typeof liveShop>>;

const PlacedSchema = z.object({ orderId: z.string(), orderNo: z.number(), token: z.string() });
const RoomSchema = z.object({ uploadUrl: z.string(), path: z.string() });
const IdSchema = z.object({ id: z.string() });

const JEN: PersonInput = {
  name: 'Jen Flores',
  role: 'cashier',
  avatar: { kind: 'initials', theme: 'sky' },
};

const FIFTY: VoucherInput = {
  code: 'KANTO50',
  gives: { kind: 'pesos', amount: 5000 },
  minOrder: 30000,
  who: 'all',
  eachMax: 1,
  totalMax: null,
  lastDay: null,
};

const CARD: StampCardSettings = {
  status: 'on',
  rule: { minOrderTotal: 0, stampsNeeded: 4, welcomeStamps: 1, maxEarned: 1, period: 'day' },
  reward: {
    kind: 'custom',
    amount: null,
    itemId: null,
    variantId: null,
    title: 'Tote bag',
    description: null,
    image: null,
    quantityTotal: null,
    quantityLeft: null,
    onePerCustomer: false,
  },
};

describe('launch guards (T136)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  function orderPayload(shop: Shop, paymentMethod: OrderPayload['paymentMethod']): OrderPayload {
    return {
      type: 'pickup',
      scheduledAt: null,
      lines: [{ itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' }],
      customer: { name: 'Ana', phone: nextPhone(), email: null },
      delivery: null,
      paymentMethod,
      paymentAccountId: null,
      note: null,
      useReward: false,
    };
  }

  async function place(shop: Shop, method: OrderPayload['paymentMethod']) {
    return PlacedSchema.parse(
      (
        await phone(app)
          .post(`/s/${shop.slug}/orders`)
          .send({ ...orderPayload(shop, method), clientKey: randomUUID() })
          .expect(200)
      ).body,
    );
  }

  /** Room for a payment photo, then the file to the signed link with the type the phone claims. */
  async function sendProof(shop: Shop, token: string, body: Buffer, type: string) {
    const room = RoomSchema.parse(
      (await phone(app).post(`/s/${shop.slug}/o/${token}/proof-upload`).send({}).expect(200)).body,
    );
    const sent = await fetch(room.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': type },
      body: new Uint8Array(body),
    });
    return { path: room.path, stored: sent.ok };
  }

  describe('1. every owner route with an id answers Not found for another shop', () => {
    /** Shop B with one of everything an owner route can name by id. */
    async function fullShop() {
      const b = await liveShop(app, 'wall-b', { gcash: true, kind: 'retail' });
      const ids: Record<string, string> = {};

      ids['categories'] =
        z.array(IdSchema).parse((await b.agent.get('/owner/categories').expect(200)).body)[0]?.id ??
        '';
      ids['items'] = b.itemId;
      ids['variants'] = b.variantId;
      ids['option-groups'] = OwnerOptionGroupSchema.parse(
        (
          await b.agent
            .post('/owner/option-groups')
            .send({
              name: 'Extras',
              min: 0,
              max: 1,
              options: [{ name: 'Gift wrap', priceDelta: 2000, isDefault: false, soldOut: false }],
            })
            .expect(201)
        ).body,
      ).id;
      ids['variant-templates'] = SaveVariantTemplateResultSchema.parse(
        (
          await b.agent
            .post('/owner/variant-templates')
            .send({
              draft: { name: 'Size', options: [{ name: 'S' }, { name: 'M' }] },
              applyToItems: false,
            })
            .expect(200)
        ).body,
      ).template.id;
      // An add-on in B's Recently deleted (T245).
      ids['deleted-sets'] = OwnerOptionGroupSchema.parse(
        (
          await b.agent
            .post('/owner/option-groups')
            .send({
              name: 'Old extras',
              min: 0,
              max: 1,
              options: [{ name: 'Ribbon', priceDelta: 1000, isDefault: false, soldOut: false }],
            })
            .expect(201)
        ).body,
      ).id;
      await b.agent.delete(`/owner/option-groups/${ids['deleted-sets']}`).expect(200);

      // A GCash order with a payment photo waiting for B's check.
      const order = await place(b, 'gcash');
      const proof = await sendProof(b, order.token, WEBP, 'image/webp');
      const paid = PaymentSchema.parse(
        (
          await phone(app)
            .post(`/s/${b.slug}/o/${order.token}/proof`)
            .send({
              method: 'gcash',
              referenceNo: `REF${randomUUID().slice(0, 8)}`,
              path: proof.path,
            })
            .expect(200)
        ).body,
      );
      ids['orders'] = order.orderId;
      ids['chats'] = order.orderId;
      ids['payments'] = paid.proofs[0]?.id ?? '';
      // The kitchen board (T228) names an order, its lines and an item.
      ids['board-orders'] = order.orderId;
      ids['board-items'] = b.itemId;
      const db = app.get(Db);
      const lines = await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
        db.tx.execute(
          sql`select id from public.order_lines where order_id = ${order.orderId}::uuid`,
        ),
      );
      ids['board-lines'] = z.array(IdSchema).parse(lines.rows)[0]?.id ?? '';
      ids['proofPath'] = proof.path;

      // A member with a full card and a prize claim.
      await b.agent.put('/owner/stamp-card').send(CARD).expect(200);
      const email = uniqueEmail('wall-member');
      const member = phone(app);
      await member.post('/auth/member/code').send({ email }).expect(200);
      const code = await latestCode(email, /code/i);
      await member.post('/auth/member/verify').send({ email, code }).expect(200);
      const joined = await member
        .post(`/s/${b.slug}/members`)
        .send({ name: 'Ben', phone: nextPhone() })
        .expect(200);
      await welcomeOn(member, b.slug);
      const memberCode = z.string().parse(joined.body.memberCode);
      const found = await b.agent.get(`/owner/members/find?code=${memberCode}`).expect(200);
      ids['members'] = z.string().parse(found.body.customerId);
      for (let i = 0; i < 3; i++) {
        await b.agent
          .post(`/owner/members/${ids['members']}/adjust`)
          .send({ delta: 1, reason: 'correction', note: null })
          .expect(200);
      }
      await member.post(`/s/${b.slug}/me/claims`).send({}).expect(200);
      ids['claims'] =
        z.array(OwnerClaimSchema).parse((await b.agent.get('/owner/claims').expect(200)).body)[0]
          ?.id ?? '';

      ids['news'] = IdSchema.parse(
        (
          await b.agent
            .post('/owner/news')
            .send({
              id: null,
              title: 'New tees are in',
              body: 'Come see the new colours.',
              imageUrl: null,
              link: { kind: 'item', itemId: b.itemId },
              audience: 'everyone',
              mode: 'draft',
              sendAt: null,
              copiedFromId: null,
            })
            .expect(200)
        ).body,
      ).id;
      ids['exports'] = IdSchema.parse(
        (
          await b.agent
            .post('/owner/exports')
            .send({ range: 'this_month', parts: { orders: true, payments: false, proofs: false } })
            .expect(200)
        ).body,
      ).id;
      ids['uploads'] = UploadResultSchema.parse(
        (
          await b.agent
            .post('/owner/uploads')
            .send({ kind: 'logo', bytes: WEBP.length })
            .expect(201)
        ).body,
      ).id;

      // A phone turned on for offline sales (T177): B is a test shop with the switch on.
      await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
        db.tx.execute(sql`
          update public.tenants set is_test = true, offline_sales = true where id = ${b.shopId}::uuid`),
      );
      ids['offline'] = ArmedDeviceSchema.parse(
        (
          await b.agent
            .post('/owner/offline/devices')
            .send({ deviceId: randomUUID(), name: 'B phone', installed: true, persisted: true })
            .expect(200)
        ).body,
      ).deviceId;

      await putOnPro(app, b.shopId);
      ids['team'] = FirstPinSchema.parse(
        (await b.agent.post('/owner/team').send(JEN).expect(201)).body,
      ).person.id;
      ids['teamDevices'] = DeviceLinkSchema.parse(
        (
          await b.agent
            .post('/owner/team/devices/link')
            .send({ kind: 'own', staffId: ids['team'] })
            .expect(201)
        ).body,
      ).device.id;

      // A question of B's cashier that waits (T230).
      const asked = await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
        db.tx.execute(sql`
          insert into public.asks (tenant_id, order_id, cause, amount, asked_by)
          values (${b.shopId}::uuid, ${order.orderId}::uuid, 'smaller_order', 5000, ${ids['team']}::uuid)
          returning id`),
      );
      ids['asks'] = z.array(IdSchema).parse(asked.rows)[0]?.id ?? '';

      // B's open cash drawer (T232).
      ids['drawers'] =
        MyDrawerSchema.parse(
          (await b.agent.post('/owner/drawer').send({ opening: 100_000 }).expect(200)).body,
        ).open?.id ?? '';

      // B's voucher (T241).
      ids['vouchers'] =
        OwnerVouchersSchema.parse(
          (await b.agent.post('/owner/vouchers').send(FIFTY).expect(200)).body,
        ).vouchers[0]?.id ?? '';

      for (const [kind, id] of Object.entries(ids)) expect(id, kind).not.toBe('');
      return { shop: b, ids };
    }

    // A body each route accepts, so the answer is about the shop, never about a bad body (rule 12).
    function bodyFor(route: string, b: Shop): object {
      const later = new Date(Date.now() + 3 * 86_400_000).toISOString();
      const bodies: Record<string, object> = {
        'PUT /owner/categories/:id': { name: 'Mine now', icon: 'burger' },
        'PUT /owner/items/:id': {
          categoryId: randomUUID(),
          name: 'Mine now',
          description: null,
          photos: [],
          basePrice: 100,
          axes: [],
          variants: [
            {
              id: 'new',
              values: [],
              price: 100,
              priceOverride: null,
              availability: 'available',
              soldOutUntil: null,
            },
          ],
          optionGroupIds: [],
          pairingIds: [],
          featured: false,
          isNew: false,
          status: 'active',
          noticeDays: 0,
          dailyLimit: null,
        },
        'PATCH /owner/items/:id/status': { status: 'hidden' },
        'PATCH /owner/variants/:id': { availability: 'sold_out' },
        'PUT /owner/option-groups/:id': {
          name: 'Mine now',
          min: 0,
          max: 1,
          options: [{ name: 'X', priceDelta: 0, isDefault: false, soldOut: false }],
        },
        'PUT /owner/variant-templates/:id': {
          draft: { name: 'Mine now', options: [{ name: 'One' }] },
          applyToItems: false,
        },
        'POST /owner/board/lines/:id': { made: true },
        'POST /owner/board/orders/:id/step': { to: 'preparing' },
        'PUT /owner/board/items/:id/sold-out': { soldOut: true },
        'PUT /owner/orders/:id': {
          version: 1,
          payload: {
            type: 'walk_in',
            scheduledAt: null,
            lines: [{ itemId: b.itemId, variantId: b.variantId, optionIds: [], qty: 1, note: '' }],
            customer: { kind: 'guest', name: '', phone: null },
            delivery: null,
            deliveryFee: null,
            paymentMethod: 'cash',
            paymentAccountId: null,
            note: null,
            useReward: false,
            override: false,
          },
        },
        'POST /owner/orders/:id/returns': {
          picks: [{ lineId: randomUUID(), qty: 1 }],
          why: 'wrong',
          method: 'cash',
          amount: 100,
        },
        'PUT /owner/orders/:id/discount': {
          version: 1,
          discount: { kind: 'pesos', amount: 1000, why: 'suki', askId: null },
        },
        'POST /owner/drawers/:id/count': { counted: 1000, takeOver: false },
        'POST /owner/drawers/:id/moves': { kind: 'in', why: 'float', amount: 1000, note: null },
        'POST /owner/asks/:id/answer': { yes: true, reply: null },
        'POST /owner/asks/:id/later': { sendTo: '09171234567' },
        'POST /owner/asks/:id/sent': { method: 'cash' },
        'POST /owner/payments/:id/review': { approve: true },
        'POST /owner/orders/:id/payments': { method: 'cash' },
        'POST /owner/orders/:id/advance': { toStatus: 'preparing' },
        'POST /owner/orders/:id/reschedule': { scheduledAt: later },
        'PATCH /owner/orders/:id/note': { note: 'Mine now' },
        'POST /owner/orders/:id/cancel': { reason: 'Mine now' },
        'PATCH /owner/orders/:id/delivery': { riderName: 'Mine now' },
        'POST /owner/members/:id/stamp': { clientKey: randomUUID(), confirmRecent: false },
        'POST /owner/members/:id/undo': { entryId: randomUUID() },
        'POST /owner/members/:id/adjust': { delta: -1, reason: 'correction', note: null },
        'POST /owner/members/:id/use-reward': { clientKey: randomUUID() },
        'PUT /owner/members/:id/note': { note: 'Mine now' },
        'PUT /owner/members/:id/details': { name: 'Mine now', phone: '09171234567', email: null },
        'POST /owner/claims/:id/cancel': { reason: 'no_show' },
        'PATCH /owner/team/:id': JEN,
        'POST /owner/team/devices/:id/email': { code: 'a'.repeat(40), email: 'me@example.com' },
        'PUT /owner/vouchers/:id': { ...FIFTY, code: 'MINE' },
        'POST /owner/vouchers/:id/turn': { on: false },
        'PATCH /owner/news/:id': {
          id: null,
          title: 'Mine now',
          body: 'Mine now.',
          imageUrl: null,
          link: { kind: 'home', itemId: null },
          audience: 'everyone',
          mode: 'draft',
          sendAt: null,
          copiedFromId: null,
        },
      };
      return bodies[route] ?? {};
    }

    it("owner A gets Not found on every one of shop B's ids, and B's data stays as it was", async () => {
      const a = await liveShop(app, 'wall-a', { gcash: true });
      await putOnPro(app, a.shopId);
      const { shop: b, ids } = await fullShop();
      const before = await b.agent.get(`/owner/orders/${ids['orders']}`).expect(200);

      const routes = apiRoutes(app).filter(
        ({ path }) => path.startsWith('/owner/') && path.includes(':'),
      );
      expect(routes.length).toBeGreaterThan(30);
      const leaks: string[] = [];
      for (const { method, path } of routes) {
        const [, , area = '', second = ''] = path.split('/');
        // Two areas name more than one kind of thing: a team's devices, and what the kitchen board shows.
        const kind =
          area === 'team' && second === 'devices'
            ? 'teamDevices'
            : area === 'board'
              ? `board-${second}`
              : area;
        const id = ids[kind];
        expect(id, `no shop B id for ${path}: add one to fullShop()`).toBeDefined();
        const url = path.replace(/:[A-Za-z]+/g, id ?? '');
        const route = `${method} ${path}`;
        const res = await callRoute(a.agent, method, url, bodyFor(route, b));
        if (res.status !== 404 || res.body.code !== 'not_found') {
          leaks.push(`${route} answered ${res.status} ${String(res.body.code)}`);
        }
      }
      // A payment photo is read by its path: another shop's path is Not found too.
      const proof = await a.agent.get('/owner/proofs').query({ path: ids['proofPath'] });
      if (proof.status !== 404) leaks.push(`GET /owner/proofs answered ${proof.status}`);
      expect(leaks).toEqual([]);

      // Nothing of B's moved.
      expect((await b.agent.get(`/owner/orders/${ids['orders']}`).expect(200)).body).toEqual(
        before.body,
      );
      const items = z
        .array(z.object({ id: z.string(), name: z.string(), status: z.string() }))
        .parse((await b.agent.get('/owner/items').expect(200)).body);
      expect(items.find((i) => i.id === b.itemId)).toMatchObject({
        name: 'Smash burger',
        status: 'active',
      });
      const claims = z
        .array(OwnerClaimSchema)
        .parse((await b.agent.get('/owner/claims').expect(200)).body);
      expect(claims[0]?.status).toBe('pending');
      await b.agent.get(`/owner/news/${ids['news']}`).expect(200);
      await b.agent.get(`/owner/members/${ids['members']}`).expect(200);
      const phones = OfflineDevicesSchema.parse(
        (await b.agent.get('/owner/offline/devices').expect(200)).body,
      );
      expect(phones.devices.map((d) => [d.id, d.revokedAt])).toEqual([[ids['offline'], null]]);
      const team = TeamSchema.parse((await b.agent.get('/owner/team').expect(200)).body);
      expect(team.people[1]).toMatchObject({ id: ids['team'], pin: 'starter', offAt: null });
      expect(team.devices.map((d) => d.id)).toEqual([ids['teamDevices']]);
      const drawer = DrawersPageSchema.parse(
        (await b.agent.get('/owner/drawers').expect(200)).body,
      ).open;
      expect(drawer).toMatchObject({ shouldBe: 100_000, closedAt: null });
      const waits = z.array(AskSchema).parse((await b.agent.get('/owner/asks').expect(200)).body);
      expect(waits.map((w) => [w.id, w.status])).toEqual([[ids['asks'], 'waiting']]);
      const { vouchers } = OwnerVouchersSchema.parse(
        (await b.agent.get('/owner/vouchers').expect(200)).body,
      );
      expect(vouchers).toMatchObject([{ id: ids['vouchers'], code: 'KANTO50', on: true }]);
      const deleted = z
        .array(DeletedSetSchema)
        .parse((await b.agent.get('/owner/deleted-sets').expect(200)).body);
      expect(deleted.map((d) => d.id)).toEqual([ids['deleted-sets']]);
    });
  });

  describe('2. a demo shop login', () => {
    async function demoLogin(slug: string): Promise<{ email: string; userId: string }> {
      const email = uniqueEmail('demo-owner');
      const userId = await makeAccount(email);
      const { error } = await admin.auth.admin.updateUserById(userId, {
        app_metadata: { demo_shop: slug },
      });
      if (error) throw new Error(`updateUserById failed: ${error.code ?? 'unknown'}`);
      return { email, userId };
    }

    it('signs in as a demo owner and lands on its own shop, never on sign-up', async () => {
      const shop = await ownerWithShop(app, 'demo-shop');
      // The demo login owns the shop, as seed:scenarios sets it up.
      const { error } = await admin.auth.admin.updateUserById(shop.userId, {
        app_metadata: { demo_shop: shop.slug },
      });
      if (error) throw new Error(`updateUserById failed: ${error.code ?? 'unknown'}`);

      const agent = phone(app);
      const session = await agent
        .post('/auth/sign-in')
        .send({ email: shop.email, password: PASSWORD })
        .expect(200);
      expect(session.body).toMatchObject({ demoOwner: true, needsPassword: false });
      const mine = await agent.get('/owner/shop').expect(200);
      expect(mine.body.shop.id).toBe(shop.shopId);
      const again = await agent.get('/auth/session').expect(200);
      expect(again.body.session.demoOwner).toBe(true);
    });

    it('a demo login whose shop is not loaded is still a demo owner (the dashboard says so, no sign-up)', async () => {
      const { email } = await demoLogin('lola-remy');
      const agent = await signedIn(app, email);
      const session = await agent.get('/auth/session').expect(200);
      expect(session.body.session.demoOwner).toBe(true);
      // No shop here, which the dashboard shows as "not loaded here yet" for a demo owner.
      const shop = await agent.get('/owner/shop').expect(200);
      expect(shop.body.shop).toBeNull();
    });

    it('a demo mark the person set on themselves (user data) does not count', async () => {
      const email = uniqueEmail('fake-demo');
      const userId = await makeAccount(email);
      await admin.auth.admin.updateUserById(userId, {
        user_metadata: { demo_shop: 'kanto-smash' },
      });
      const agent = await signedIn(app, email);
      const session = await agent.get('/auth/session').expect(200);
      expect(session.body.session.demoOwner).toBe(false);
    });
  });

  describe('3. rate limits stop repeated tries', () => {
    it('login: 5 tries a minute from one phone, the 6th is refused with rate_limited', async () => {
      const email = uniqueEmail('limit-login');
      await makeAccount(email);
      const api = phone(app);
      for (let i = 0; i < 5; i++) {
        await api.post('/auth/sign-in').send({ email, password: 'wrong-password-1' }).expect(401);
      }
      const blocked = await api.post('/auth/sign-in').send({ email, password: PASSWORD });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('rate_limited');
      // Another phone is not held up.
      await phone(app).post('/auth/sign-in').send({ email, password: PASSWORD }).expect(200);
    });

    it('Forgot password: 10 codes a minute from one phone, then rate_limited', async () => {
      const api = phone(app);
      for (let i = 0; i < 10; i++) {
        const res = await api
          .post('/auth/forgot/code')
          .send({ email: uniqueEmail('limit-forgot') });
        expect(res.status).not.toBe(429);
      }
      const blocked = await api
        .post('/auth/forgot/code')
        .send({ email: uniqueEmail('limit-forgot') });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('rate_limited');
    });

    it('a member email code: 10 a minute from one phone, then rate_limited', async () => {
      const api = phone(app);
      for (let i = 0; i < 10; i++) {
        const res = await api
          .post('/auth/member/code')
          .send({ email: uniqueEmail('limit-member') });
        expect(res.status).not.toBe(429);
      }
      const blocked = await api
        .post('/auth/member/code')
        .send({ email: uniqueEmail('limit-member') });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('rate_limited');
    });

    it('a wrong sign-up code: 10 tries a minute, then rate_limited', async () => {
      const api = phone(app);
      const email = uniqueEmail('limit-code');
      for (let i = 0; i < 10; i++) {
        const res = await api.post('/auth/sign-up/verify').send({ email, code: '000000' });
        expect(res.status).not.toBe(429);
      }
      const blocked = await api.post('/auth/sign-up/verify').send({ email, code: '000000' });
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('rate_limited');
    });
  });

  describe("4. a customer's payment photo", () => {
    it('refuses a file that is not a picture, and the order stays unpaid', async () => {
      const shop = await liveShop(app, 'proof-type', { gcash: true });
      const order = await place(shop, 'gcash');
      const pdf = Buffer.from('%PDF-1.7\nnot a picture\n');
      const sent = await sendProof(shop, order.token, pdf, 'application/pdf');
      expect(sent.stored).toBe(false);
      await phone(app)
        .post(`/s/${shop.slug}/o/${order.token}/proof`)
        .send({ method: 'gcash', referenceNo: 'REF-NOT-PIC', path: sent.path })
        .expect(404);
      const receipt = await phone(app).get(`/s/${shop.slug}/o/${order.token}`).expect(200);
      expect(receipt.body.paymentStatus).not.toBe('pending');
    });

    it('refuses a picture over 5 MB', async () => {
      const shop = await liveShop(app, 'proof-size', { gcash: true });
      const order = await place(shop, 'gcash');
      const big = Buffer.concat([WEBP, Buffer.alloc(5 * 1024 * 1024 + 10, 1)]);
      const sent = await sendProof(shop, order.token, big, 'image/webp');
      expect(sent.stored).toBe(false);
      await phone(app)
        .post(`/s/${shop.slug}/o/${order.token}/proof`)
        .send({ method: 'gcash', referenceNo: 'REF-TOO-BIG', path: sent.path })
        .expect(404);
    });

    it('a real picture still reaches the owner', async () => {
      const shop = await liveShop(app, 'proof-ok', { gcash: true });
      const order = await place(shop, 'gcash');
      const sent = await sendProof(shop, order.token, WEBP, 'image/webp');
      expect(sent.stored).toBe(true);
      const paid = PaymentSchema.parse(
        (
          await phone(app)
            .post(`/s/${shop.slug}/o/${order.token}/proof`)
            .send({
              method: 'gcash',
              referenceNo: `OK${randomUUID().slice(0, 8)}`,
              path: sent.path,
            })
            .expect(200)
        ).body,
      );
      expect(paid.status).toBe('pending');
    });
  });
});
