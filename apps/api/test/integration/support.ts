import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { createClient } from '@supabase/supabase-js';
import request from 'supertest';
import {
  CategorySchema,
  ConfirmUploadResultSchema,
  OwnerItemSchema,
  UploadResultSchema,
  type Permission,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { expect } from 'vitest';
import { z } from 'zod';
import { AppModule } from '../../src/app.module.js';
import { Can, NEEDS_PRO_KEY } from '../../src/auth/decorators.js';
import { configureApp } from '../../src/configure-app.js';
import { Db } from '../../src/db/db.service.js';

// The local Supabase's own keys (`supabase status`); CI passes them the same way. Local keys only.
const SUPABASE_URL = process.env['SUPABASE_URL'] ?? 'http://127.0.0.1:54321';
const SECRET_KEY = process.env['SUPABASE_SECRET_KEY'] ?? '';
const MAILPIT_URL = process.env['MAILPIT_URL'] ?? 'http://127.0.0.1:54324';
export const DASHBOARD = 'http://localhost:5173';
export const PASSWORD = 'Test-password-123';

if (!SECRET_KEY) {
  throw new Error(
    'Set SUPABASE_SECRET_KEY from `supabase status -o env` (SECRET_KEY) to run these tests.',
  );
}

export const admin = createClient(SUPABASE_URL, SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function integrationApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

/** A made-up phone address: rate limits count per address, as they do behind Railway. */
export function phoneIp(): string {
  const n = () => Math.floor(Math.random() * 250) + 1;
  return `10.${n()}.${n()}.${n()}`;
}

/** A cookie-keeping client that is one phone (its own address) and carries our write header. */
export function phone(app: NestExpressApplication) {
  return request
    .agent(app.getHttpServer())
    .set('x-forwarded-for', phoneIp())
    .set('x-smartapp', '1')
    .set('origin', DASHBOARD);
}

/** A fresh address per test run, so runs never collide. */
export function uniqueEmail(name: string): string {
  return `${name}.${randomUUID().slice(0, 8)}@example.com`;
}

/** A confirmed owner account made straight in Supabase (for tests that are not about sign-up). */
export async function makeAccount(email: string, fullName = 'Test Owner'): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.code ?? 'no user'}`);
  return data.user.id;
}

/** A supertest agent that keeps cookies, signed in through our own /auth/sign-in. */
export async function signedIn(app: NestExpressApplication, email: string) {
  const agent = phone(app);
  await agent.post('/auth/sign-in').send({ email, password: PASSWORD }).expect(200);
  return agent;
}

export function shopInput(
  shopName: string,
  kind: 'food' | 'retail' = 'food',
  leadId: string | null = null,
  password: string | null = null,
) {
  return {
    leadId,
    shop: { shopName, kind, city: 'Quezon City', facebookPage: '', brandColor: '#ff6600' },
    password,
    eventId: `test-${randomUUID()}`,
    fbp: null,
    fbc: null,
    pageUrl: 'http://localhost:5173/signup',
  };
}

/** An owner with a shop, signed in. */
export async function ownerWithShop(
  app: NestExpressApplication,
  name: string,
  kind: 'food' | 'retail' = 'food',
) {
  const email = uniqueEmail(name);
  const userId = await makeAccount(email);
  const agent = await signedIn(app, email);
  await agent
    .post('/signup/shop')
    .set('x-smartapp', '1')
    .send(shopInput(`${name} ${randomUUID().slice(0, 4)}`, kind))
    .expect(201);
  const shop = await agent.get('/owner/shop').expect(200);
  const parsed = z
    .object({ shop: z.object({ id: z.string(), slug: z.string() }) })
    .parse(shop.body);
  return { email, userId, agent, shopId: parsed.shop.id, slug: parsed.shop.slug };
}

const MailListSchema = z.object({
  messages: z.array(
    z.object({
      ID: z.string(),
      To: z.array(z.object({ Address: z.string() })),
      Subject: z.string(),
    }),
  ),
});
const MailSchema = z.object({ Text: z.string() });

/** The newest 6-digit code Mailpit caught for this address. */
export async function latestCode(email: string, subject: RegExp): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    const list = MailListSchema.parse(await res.json());
    const hit = list.messages.find((m) => subject.test(m.Subject));
    if (hit) {
      const mail = MailSchema.parse(
        await (await fetch(`${MAILPIT_URL}/api/v1/message/${hit.ID}`)).json(),
      );
      const code = /\b(\d{6})\b/.exec(mail.Text)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`No code email for ${email}`);
}

// A tiny real WebP (1 x 1), so Storage keeps a real picture.
export const WEBP = Buffer.from(
  'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA',
  'base64',
);

type Agent = Awaited<ReturnType<typeof ownerWithShop>>['agent'];

/** The three upload steps a phone takes: room, the file to the signed link, confirm. */
export async function upload(
  agent: Agent,
  kind: string,
  body: Buffer = WEBP,
  type = 'image/webp',
): Promise<{ id: string; ref: string; bytes: number }> {
  const created = UploadResultSchema.parse(
    (await agent.post('/owner/uploads').send({ kind, bytes: body.length }).expect(201)).body,
  );
  const sent = await fetch(created.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': type },
    body,
  });
  expect(sent.ok).toBe(true);
  const done = ConfirmUploadResultSchema.parse(
    (await agent.post(`/owner/uploads/${created.id}/confirm`).send({}).expect(200)).body,
  );
  return { id: created.id, ...done };
}

/**
 * A live shop open all day every day, with one ₱150 item (and its first variant). `gcash` adds cash and GCash
 * accounts; `dailyLimit` caps the item per day.
 */
export async function liveShop(
  app: NestExpressApplication,
  name: string,
  options: { dailyLimit?: number | null; gcash?: boolean; kind?: 'food' | 'retail' } = {},
) {
  const owner = await ownerWithShop(app, name, options.kind);
  const cat = CategorySchema.parse(
    (
      await owner.agent
        .post('/owner/categories')
        .send({ name: 'Mains', icon: 'burger' })
        .expect(201)
    ).body,
  );
  const item = OwnerItemSchema.parse(
    (
      await owner.agent
        .post('/owner/items')
        .send({
          categoryId: cat.id,
          name: 'Smash burger',
          description: null,
          photos: [],
          basePrice: 15000,
          axes: [],
          variants: [
            {
              id: 'new',
              values: [],
              price: 15000,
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
          dailyLimit: options.dailyLimit ?? null,
        })
        .expect(201)
    ).body,
  );
  const db = app.get(Db);
  await db.run({ userId: null, shopId: null, role: 'admin' }, async () => {
    const id = owner.shopId;
    await db.tx.execute(
      // Live on its free trial, as the founder's approval leaves it (a live shop with no plan is paused, T118).
      sql`update public.tenants set stage = 'live', asked_at = now(), live_at = now(), trial_ends_at = now() + interval '14 days' where id = ${id}::uuid`,
    );
    await db.tx.execute(sql`delete from public.opening_hours where tenant_id = ${id}::uuid`);
    await db.tx.execute(sql`
      insert into public.opening_hours (tenant_id, weekday, opens, closes)
      select ${id}::uuid, d, '00:00', '23:59' from generate_series(0, 6) d`);
    if (options.gcash) {
      await db.tx.execute(sql`
        insert into public.payment_accounts (tenant_id, method, account_name, account_number, sort)
        values (${id}::uuid, 'cash', null, null, 0), (${id}::uuid, 'gcash', 'Ana Cruz', '09171234567', 1)`);
    }
  });
  return { ...owner, itemId: item.id, variantId: item.variants[0]?.id ?? '' };
}

/** Puts a shop on Pro, as a paid Pro month does (T225). */
export async function putOnPro(app: NestExpressApplication, shopId: string): Promise<void> {
  const db = app.get(Db);
  await db.run({ userId: null, shopId: null, role: 'admin' }, async () => {
    await db.tx.execute(
      sql`update public.tenants set plan_tier = 'pro', pro_price_monthly = 99900 where id = ${shopId}::uuid`,
    );
  });
}

let phoneSeq = Math.floor(Math.random() * 9_000_000);

/** A different mobile number each time, so the per-phone limit stays out of the way. */
export function nextPhone(): string {
  phoneSeq = (phoneSeq + 1) % 10_000_000;
  return `0919${String(phoneSeq).padStart(7, '0')}`;
}

/** A phone's push subscription on a real push service's address (the test sender only records it). */
export function pushSubscription(endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`) {
  return {
    endpoint,
    expirationTime: null,
    keys: { p256dh: `B${'a'.repeat(86)}`, auth: 'abcdefghijklmnopqrstuv' },
  };
}

/** The member turns on notifications and ticks shop news on their phone: the welcome stamp lands (T141, T145). */
export async function welcomeOn(
  agent: ReturnType<typeof phone>,
  slug: string,
  subscription = pushSubscription(),
): Promise<void> {
  await agent.post(`/s/${slug}/me/welcome`).send({ subscription, news: true }).expect(200);
}

export interface ApiRoute {
  method: string;
  path: string;
  permission: Permission | null;
  needsPro: boolean;
}

/** Every route of the API, found by Nest itself so a new one is never missed by a sweep. */
export function apiRoutes(app: NestExpressApplication): ApiRoute[] {
  const discovery = app.get(DiscoveryService);
  const scanner = app.get(MetadataScanner);
  const reflector = app.get(Reflector);
  const found: ApiRoute[] = [];
  for (const wrapper of discovery.getControllers()) {
    const instance: unknown = wrapper.instance;
    if (typeof instance !== 'object' || instance === null) continue;
    const base: unknown = Reflect.getMetadata(PATH_METADATA, instance.constructor);
    const proto: object = Object.getPrototypeOf(instance);
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler: unknown = Reflect.get(proto, name);
      if (typeof handler !== 'function') continue;
      const sub: unknown = Reflect.getMetadata(PATH_METADATA, handler);
      const verb: unknown = Reflect.getMetadata(METHOD_METADATA, handler);
      if (typeof sub !== 'string' || typeof verb !== 'number') continue;
      const method = RequestMethod[verb];
      if (!method) continue;
      const targets = [handler, instance.constructor];
      found.push({
        method,
        path: `/${[base, sub].filter((p) => typeof p === 'string' && p !== '' && p !== '/').join('/')}`,
        permission: reflector.getAllAndOverride(Can, targets) ?? null,
        needsPro: reflector.getAllAndOverride<boolean>(NEEDS_PRO_KEY, targets) === true,
      });
    }
  }
  return found;
}

/** Calls one route the way its method needs. */
export function callRoute(
  agent: Pick<Agent, 'get' | 'delete' | 'put' | 'patch' | 'post'>,
  method: string,
  url: string,
  body: object = {},
) {
  if (method === 'GET') return agent.get(url);
  if (method === 'DELETE') return agent.delete(url);
  if (method === 'PUT') return agent.put(url).send(body);
  if (method === 'PATCH') return agent.patch(url).send(body);
  return agent.post(url).send(body);
}
