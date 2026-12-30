// The catering sample shop, Salu-Salo Kitchen & Catering (founder 2026-12-30), built on the DEV (staging) database
// through the API's own routes, as its owner would. The data is in salu-salo/shop.ts.
//
// Run only by the GitHub workflow "Load the demo shops (dev)" with the choice "catering". The workflow first
// downloads the founder's Drive photos (salu-salo/photos.tsv) and shrinks them into CATERING_PHOTOS.
//
// Safety:
// - Only the local Supabase or the DEV project. Anything else stops at once. Live gets the shop later through
//   "Copy the sample shops to live".
// - No sign-up page is used. Meta and email calls made here go to recorders in this process, never out, and the
//   shop is marked Demo straight away, so the API on Railway never sends anything about it either.
// - Running it again deletes the last Salu-Salo shop first, so the result is always the same. The owner login
//   (OWNER_EMAIL) is kept.
// - The log shows counts only (the repository is public).
import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createClient } from '@supabase/supabase-js';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { z } from 'zod';
import { AppModule } from '../dist/app.module.js';
import { cookieNames } from '../dist/auth/session-cookies.js';
import { configureApp } from '../dist/configure-app.js';
import { Db } from '../dist/db/db.service.js';
import { EmailSender, RecordingEmailSender } from '../dist/email/email-sender.js';
import { MetaGraph, RecordingMetaGraph } from '../dist/platform/meta-graph.js';
import { AdminService } from '../dist/platform/admin.service.js';
import {
  BANNERS,
  CARD,
  CATEGORIES,
  CATEGORY_PHOTOS,
  COD_MAX,
  COVER,
  DISTANCE,
  FREE_DELIVERY_FROM,
  GROUPS,
  HOURS,
  ITEMS,
  LARGE_SIZE,
  LOGO,
  NEWS,
  OWNER_EMAIL,
  OWNER_NAME,
  SHOP,
  SLUG,
} from './salu-salo/shop.ts';

const DEV_REF = 'kthocqljhgybgstdjhaa';
const ORIGIN = process.env.DASHBOARD_URL ?? 'http://localhost:5173';
const url = process.env.SUPABASE_URL ?? '';
const secret = process.env.SUPABASE_SECRET_KEY ?? '';
const photos = process.env.CATERING_PHOTOS ?? '';
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);

if (!local && !url.includes(DEV_REF)) {
  console.error(
    'Stopped: SUPABASE_URL is not the local stack or the DEV project. Never seed live.',
  );
  process.exit(1);
}
if (!secret || !photos) {
  console.error('Set SUPABASE_SECRET_KEY and CATERING_PHOTOS (the folder of shrunk photos).');
  process.exit(1);
}

const auth = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(EmailSender)
  .useValue(new RecordingEmailSender())
  .overrideProvider(MetaGraph)
  .useValue(new RecordingMetaGraph(true))
  .compile();
const app = moduleRef.createNestApplication<NestExpressApplication>();
configureApp(app);
await app.init();
const db = app.get(Db);
const adminService = app.get(AdminService);
const server = app.getHttpServer();
const appEnv = z
  .enum(['development', 'staging', 'production'])
  .catch('development')
  .parse(process.env.APP_ENV);
const ownerCookie = cookieNames(appEnv, 'owner').access;
let actorId: string | null = null;
const run = (query: ReturnType<typeof sql>) =>
  db.run({ userId: actorId, shopId: null, role: 'admin' }, () => db.tx.execute(query));

const Id = z.object({ id: z.string() });
const MyShop = z.object({ shop: z.object({ id: z.string() }) });
const Room = z.object({ id: z.string(), uploadUrl: z.string() });
const Ref = z.object({ ref: z.string() });
const SavedItem = z.object({
  id: z.string(),
  photos: z.array(z.string()),
  variants: z.array(z.object({ id: z.string(), values: z.array(z.string()) })),
});
const Draft = z.object({ draft: z.record(z.string(), z.unknown()), baseVersion: z.unknown() });
const Look = z.record(z.string(), z.unknown());
const Settings = z.object({
  ordering: z.object({ rules: z.record(z.string(), z.unknown()) }),
});
const Card = z.object({ reward: z.record(z.string(), z.unknown()) });

type Agent = ReturnType<typeof request.agent>;
let owner: Agent;

async function ok(res: Promise<request.Response>, what: string): Promise<request.Response> {
  const r = await res;
  if (r.status !== 200 && r.status !== 201)
    throw new Error(`${what}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r;
}

async function ownerUserId(): Promise<string> {
  for (let page = 1; page < 20; page++) {
    const { data } = await auth.auth.admin.listUsers({ page, perPage: 200 });
    const users = data?.users ?? [];
    const found = users.find((u) => u.email === OWNER_EMAIL);
    if (found) return found.id;
    if (users.length < 200) break;
  }
  const { data, error } = await auth.auth.admin.createUser({
    email: OWNER_EMAIL,
    password: randomBytes(24).toString('base64'),
    email_confirm: true,
    user_metadata: { full_name: OWNER_NAME },
  });
  if (error || !data.user) throw new Error(`owner account: ${error?.code ?? 'no user'}`);
  return data.user.id;
}

/** Signed in with a one-time admin link, as seed-scenarios does for the demo owners. */
async function signIn(): Promise<Agent> {
  const link = await auth.auth.admin.generateLink({ type: 'magiclink', email: OWNER_EMAIL });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash) throw new Error(`owner link: ${link.error?.code ?? 'missing'}`);
  const { data, error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (error || !data.session) throw new Error(`owner sign-in: ${error?.code ?? 'no session'}`);
  return request
    .agent(server)
    .set('x-forwarded-for', '10.78.0.1')
    .set('x-smartapp', '1')
    .set('origin', ORIGIN)
    .set('cookie', `${ownerCookie}=${data.session.access_token}`);
}

let uploaded = 0;
async function upload(kind: string, file: string): Promise<string> {
  const body = readFileSync(join(photos, file));
  const type = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const room = Room.parse(
    (await ok(owner.post('/owner/uploads').send({ kind, bytes: body.length }), `room ${file}`))
      .body,
  );
  const put = await fetch(room.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': type, 'cache-control': '31536000' },
    body,
  });
  if (!put.ok) throw new Error(`upload ${file}: ${put.status}`);
  const done = Ref.parse(
    (await ok(owner.post(`/owner/uploads/${room.id}/confirm`).send({}), `confirm ${file}`)).body,
  );
  uploaded++;
  return done.ref;
}

const centavos = (pesos: number) => Math.round(pesos * 100);
const largePrice = (pesos: number) => Math.round((pesos * LARGE_SIZE.markup) / 50) * 50;

async function build(): Promise<void> {
  const userId = await ownerUserId();
  actorId = userId;
  // The last run's shop, and any other shop this login made.
  await run(sql`delete from public.tenants t where (t.slug = ${SLUG} and (t.is_demo or t.is_test))
    or exists (select 1 from public.tenant_members m where m.tenant_id = t.id and m.user_id = ${userId}::uuid)`);
  owner = await signIn();
  await ok(
    owner.post('/signup/shop').send({
      leadId: null,
      // A code login must pick a password here (T135). Random: the founder signs in with an email code.
      password: `${randomBytes(18).toString('base64url')}Aa1!`,
      shop: {
        shopName: SHOP.name,
        kind: 'food',
        city: SHOP.city,
        facebookPage: '',
        brandColor: null,
      },
      eventId: `seed-${randomUUID()}`,
      fbp: null,
      fbc: null,
      pageUrl: `${ORIGIN}/signup`,
    }),
    'sign-up',
  );
  const shopId = MyShop.parse((await ok(owner.get('/owner/shop'), 'my shop')).body).shop.id;
  // Demo at once: Meta never hears of it, it never pauses, and money totals skip it.
  await run(sql`update public.tenants set slug = ${SLUG}, is_demo = true, is_test = false
    where id = ${shopId}::uuid`);

  const groupIds = new Map<string, string>();
  for (const g of GROUPS) {
    const body = {
      name: g.name,
      min: g.min,
      max: g.max,
      options: g.options.map(([name, pesos, isDefault]) => ({
        name,
        priceDelta: centavos(pesos),
        isDefault,
        soldOut: false,
      })),
    };
    const saved = Id.parse((await ok(owner.post('/owner/option-groups').send(body), g.name)).body);
    groupIds.set(g.name, saved.id);
  }

  const categoryIds: string[] = [];
  for (const [i, name] of CATEGORIES.entries()) {
    const photo = CATEGORY_PHOTOS[i];
    if (!photo) throw new Error(`no photo for ${name}`);
    const ref = await upload('category', photo);
    const saved = Id.parse(
      (await ok(owner.post('/owner/categories').send({ name, icon: { kind: 'image', ref } }), name))
        .body,
    );
    categoryIds.push(saved.id);
  }

  const items = new Map<string, z.infer<typeof SavedItem>>();
  for (const it of ITEMS) {
    const categoryId = categoryIds[it.cat - 1];
    if (!categoryId) throw new Error(`no category ${it.cat}`);
    const ref = await upload('item', it.photo);
    const base = centavos(it.price);
    const extra = centavos(largePrice(it.price));
    const sizes = it.large
      ? [
          { name: LARGE_SIZE.medium, photo: null, priceDelta: 0 },
          { name: LARGE_SIZE.large, photo: null, priceDelta: extra },
        ]
      : [];
    const variant = (values: string[], price: number) => ({
      id: randomUUID(),
      values,
      price,
      priceOverride: null,
      availability: 'available',
      soldOutUntil: null,
    });
    const body = {
      categoryId,
      name: it.name,
      description: it.text,
      photos: [ref],
      basePrice: base,
      axes: it.large ? [{ name: 'Size', values: sizes, templateId: null }] : [],
      variants: it.large
        ? [variant([LARGE_SIZE.medium], base), variant([LARGE_SIZE.large], base + extra)]
        : [variant([], base)],
      optionGroupIds: it.groups.map((g) => {
        const id = groupIds.get(g);
        if (!id) throw new Error(`no group ${g}`);
        return id;
      }),
      pairingIds: [],
      featured: it.featured ?? false,
      isNew: it.isNew ?? false,
      status: 'active',
      noticeDays: it.notice,
      dailyLimit: it.limit ?? null,
    };
    items.set(
      it.name,
      SavedItem.parse((await ok(owner.post('/owner/items').send(body), it.name)).body),
    );
  }
  const itemOf = (name: string) => {
    const found = items.get(name);
    if (!found) throw new Error(`no item ${name}`);
    return found;
  };

  // Settings, as the Settings pages save them.
  const settings = Settings.parse((await ok(owner.get('/owner/settings'), 'settings')).body);
  await ok(
    owner.put('/owner/settings/shop').send({ name: SHOP.name, contact: SHOP.contact }),
    'shop facts',
  );
  await ok(owner.put('/owner/hours').send({ hours: HOURS, closures: [] }), 'hours');
  await ok(
    owner.put('/owner/settings/delivery').send({
      distance: DISTANCE.map(([fromKm, toKm, fee]) => ({
        fromKm,
        toKm,
        fee: centavos(fee),
        etaText: 'Scheduled van delivery',
        minOrder: 0,
      })),
      zones: [],
      freeDeliveryFrom: centavos(FREE_DELIVERY_FROM),
    }),
    'delivery',
  );
  await ok(
    owner.put('/owner/settings/ordering').send({
      orderTypes: ['walk_in', 'pickup', 'delivery'],
      rules: {
        ...settings.ordering.rules,
        daysAhead: 60,
        slotMinutes: 60,
        ordersPerSlot: 3,
        prepMinutes: 120,
        takeOrdersWhileClosed: true,
      },
    }),
    'ordering',
  );
  const qr = await upload('qr', 'sample-qr.png');
  const account = (method: string, bank: string | null, number: string, withQr: boolean) => ({
    id: randomUUID(),
    method,
    bank,
    accountName: OWNER_NAME,
    accountNumber: number,
    qr: withQr ? qr : null,
    sample: true,
  });
  await ok(
    owner.put('/owner/settings/payments').send({
      payments: [
        {
          id: randomUUID(),
          method: 'cash',
          bank: null,
          accountName: null,
          accountNumber: null,
          qr: null,
          sample: false,
        },
        {
          id: randomUUID(),
          method: 'cod',
          bank: null,
          accountName: null,
          accountNumber: null,
          qr: null,
          sample: false,
        },
        account('gcash', null, '09170000000', true),
        account('maya', null, '09170000000', true),
        account('bank', 'bdo', '0000000000', false),
      ],
      codMaxTotal: centavos(COD_MAX),
      downpayment: { kind: 'percent', value: 50 },
    }),
    'payments',
  );

  // The look: logo, cover, banners and words, saved and published through the Editor's routes.
  const state = Draft.parse((await ok(owner.get('/owner/storefront/draft'), 'draft')).body);
  const look = Look.parse(state.draft['look']);
  const sections = Look.parse(look['sections'] ?? {});
  const opening = Look.parse(look['opening'] ?? {});
  const banners = [];
  for (const b of BANNERS) {
    const ref = await upload('banner', b.photo);
    const targetId = b.link.kind === 'item' ? itemOf(b.link.name).id : categoryIds[b.link.cat - 1];
    banners.push({
      ref,
      alt: b.alt,
      title: b.title,
      description: b.description,
      link: { kind: b.link.kind, targetId },
    });
  }
  const content = {
    ...state.draft,
    logo: await upload('logo', LOGO),
    tagline: SHOP.tagline,
    about: SHOP.about,
    look: {
      ...look,
      brandColor: SHOP.brandColor,
      surface: 'light',
      pageColor: SHOP.pageColor,
      fontPair: 'elegant',
      logoShape: 'circle',
      logoBackground: 'soft',
      banners,
      cover: { ref: await upload('banner', COVER), y: 50 },
      announcement: { text: SHOP.announcement, tone: 'info', endsAt: null },
      sections: Object.fromEntries(Object.keys(sections).map((k) => [k, true])),
      opening: { ...opening, appName: SHOP.appName },
    },
  };
  const saved = Draft.parse(
    (
      await ok(
        owner.put('/owner/storefront/draft').send({ content, baseVersion: state.baseVersion }),
        'look',
      )
    ).body,
  );
  await ok(
    owner.post('/owner/storefront/draft').send({ baseVersion: saved.baseVersion }),
    'publish',
  );

  // Stamp card: a free pancit tray after 5 stamps.
  const prize = itemOf(CARD.prizeItem);
  const medium = prize.variants.find((v) => v.values[0] === LARGE_SIZE.medium) ?? prize.variants[0];
  if (!medium) throw new Error('prize has no variant');
  const card = Card.parse((await ok(owner.get('/owner/stamp-card'), 'card')).body);
  await ok(
    owner.put('/owner/stamp-card').send({
      status: 'on',
      rule: {
        minOrderTotal: centavos(CARD.minOrderTotal),
        stampsNeeded: CARD.stampsNeeded,
        welcomeStamps: 1,
        maxEarned: 1,
        period: 'day',
      },
      reward: {
        ...card.reward,
        kind: 'free_item',
        amount: null,
        itemId: prize.id,
        variantId: medium.id,
        title: CARD.title,
        description: CARD.description,
        image: prize.photos[0] ?? null,
        quantityTotal: null,
        quantityLeft: null,
        onePerCustomer: false,
      },
    }),
    'stamp card',
  );

  const newsItem = itemOf(NEWS.item);
  await ok(
    owner.post('/owner/news').send({
      id: null,
      title: NEWS.title,
      body: NEWS.body,
      imageUrl: newsItem.photos[0] ?? null,
      link: { kind: 'item', itemId: newsItem.id },
      audience: 'everyone',
      mode: 'draft',
      sendAt: null,
      copiedFromId: null,
    }),
    'news draft',
  );

  await db.run({ userId: actorId, shopId: null, role: 'admin' }, () =>
    adminService.approveGoLive(shopId),
  );
  // Nothing made here may reach Meta or a mailbox from the API on Railway either.
  await run(sql`update public.track_events set status = 'skipped', problem = 'demo_shop', client_ip = null, client_ua = null
    where status in ('queued', 'waiting') and tenant_id = ${shopId}::uuid`);
  await run(
    sql`delete from public.notification_outbox where status = 'queued' and tenant_id = ${shopId}::uuid`,
  );
  console.log(
    `Done: ${SLUG} with ${CATEGORIES.length} categories, ${items.size} items, ${GROUPS.length} add-on groups, ${uploaded} photos.`,
  );
}

try {
  await build();
} catch (error) {
  console.error('Stopped:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app.close();
}
