// Scenario data for testing (pre-launch audit, 2026-11-30). Builds QA shops through the API's own routes and
// services, so every row is made exactly as a real owner, customer and Super Admin would make it.
//
// Run on a laptop, never on Railway:
//   pnpm --filter @smartapp/api build
//   SEED_PASSWORD=<a long password you pick> pnpm --filter @smartapp/api seed:scenarios
//
// Safety:
// - Only the local Supabase or the DEV project (kthocqljhgybgstdjhaa). Anything else stops at once.
// - Every QA shop's link starts with `qa-`, every account is delivered+qa-…@resend.dev (Resend's test inbox:
//   nothing reaches a real person). Shops are marked Test, so Meta never hears of them and money totals skip them.
// - Emails and Meta calls made while seeding go to recorders in this process, never out.
// - Running it again deletes the previous QA shops and accounts first, so the result is always the same.
//
// The 5 demo shops (2026-11-30, founder yes): `SEED_SET=demo` builds Kanto Smash, AquaLinis, Tala Apparel,
// Kape Juan and Lola Remy at their real links (`is_demo`), owned by the demo owner logins `seed:demo` keeps.
// Their password stays DEMO_PASSWORD: the script signs them in with a one-time admin link and never changes
// it. Customers are delivered+demo-…@resend.dev. Run it after `seed:demo`; the GitHub workflow "Load the
// demo shops (dev)" runs it against the dev database with the repository's secrets.
//   SEED_SET=demo SEED_PASSWORD=<a long password> pnpm --filter @smartapp/api seed:scenarios
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DEMO_OWNER_EMAILS } from '@smartapp/core/demo/owners.js';
import { DEMO_SHOPS } from '@smartapp/core/demo/shops.js';
import { isDemoShopSlug, SHOP_PACKS, StorefrontDraftStateSchema } from '@smartapp/core';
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

const DEV_REF = 'kthocqljhgybgstdjhaa';
const ORIGIN = process.env.DASHBOARD_URL ?? 'http://localhost:5173';
const url = process.env.SUPABASE_URL ?? '';
const secret = process.env.SUPABASE_SECRET_KEY ?? '';
const password = process.env.SEED_PASSWORD ?? '';
const SET = z.enum(['qa', 'demo']).catch('qa').parse(process.env.SEED_SET);
const DEMO_SLUGS = DEMO_SHOPS.map((s) => s.slug);
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url);

if (!local && !url.includes(DEV_REF)) {
  console.error(
    'Stopped: SUPABASE_URL is not the local stack or the DEV project. Never seed the live database.',
  );
  process.exit(1);
}
if (!secret || password.length < 12) {
  console.error(
    'Set SUPABASE_SECRET_KEY (apps/api/.env.local) and SEED_PASSWORD (12+ characters).',
  );
  process.exit(1);
}

const auth = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;
const emailOf = (tag: string) => `delivered+${SET}-${tag}@resend.dev`;
const report: { slug: string; scenario: string; email: string }[] = [];
const checks: { what: string; ok: boolean; detail: string }[] = [];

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
const memberCookie = cookieNames(appEnv, 'member').access;
const ownerCookie = cookieNames(appEnv, 'owner').access;

// Super Admin's steps run in this process as app_admin. The actor is a plain QA account (no admin flag, so it can
// open nothing): it only fills "decided by" and the audit rows.
let actorId: string | null = null;
const asAdmin = <T>(fn: () => Promise<T>): Promise<T> => db.run({ ...ADMIN, userId: actorId }, fn);
const run = (query: ReturnType<typeof sql>) => asAdmin(() => db.tx.execute(query));
const manilaToday = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
let ipSeed = 1;
const nextIp = () => `10.77.${Math.floor(ipSeed / 250)}.${(ipSeed++ % 250) + 1}`;
let phoneSeed = 1000;
const nextPhone = () => `0917555${String(phoneSeed++).padStart(4, '0')}`;

function agent() {
  return request
    .agent(server)
    .set('x-forwarded-for', nextIp())
    .set('x-smartapp', '1')
    .set('origin', ORIGIN);
}
type Agent = ReturnType<typeof agent>;

async function ok(
  res: Promise<request.Response>,
  what: string,
  expect = [200, 201],
): Promise<request.Response> {
  const r = await res;
  if (!expect.includes(r.status))
    throw new Error(`${what}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r;
}

// ---------- clean the last run ----------

async function cleanPrevious(): Promise<void> {
  if (SET === 'demo') {
    // The demo shops, and any shop a demo owner login made by mistake (sign-up step 2 before 2026-11-30).
    const owners = new Set(Object.values(DEMO_OWNER_EMAILS));
    const ids: string[] = [];
    for (let page = 1; page < 20; page++) {
      const { data } = await auth.auth.admin.listUsers({ page, perPage: 200 });
      const users = data?.users ?? [];
      for (const u of users) if (u.email && owners.has(u.email)) ids.push(u.id);
      if (users.length < 200) break;
    }
    const list = (values: string[]) =>
      sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      );
    await run(sql`delete from public.tenants t where (t.is_demo and t.slug in (${list(DEMO_SLUGS)}))
      or exists (select 1 from public.tenant_members m
        where m.tenant_id = t.id and m.user_id::text in (${ids.length ? list(ids) : sql`''`}))`);
  } else {
    await run(sql`delete from public.tenants where slug like 'qa-%'`);
  }
  await run(
    sql`delete from public.signup_leads where email like ${`delivered+${SET}-%@resend.dev`}`,
  ).catch(() => undefined);
  for (let page = 1; page < 20; page++) {
    const { data } = await auth.auth.admin.listUsers({ page, perPage: 200 });
    const users = data?.users ?? [];
    for (const u of users)
      if (u.email?.startsWith(`delivered+${SET}-`) && u.email.endsWith('@resend.dev'))
        await auth.auth.admin.deleteUser(u.id);
    if (users.length < 200) break;
  }
}

// ---------- people ----------

async function account(tag: string, fullName: string): Promise<{ id: string; email: string }> {
  const email = emailOf(tag);
  const { data, error } = await auth.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw new Error(`account ${tag}: ${error?.code ?? 'no user'}`);
  return { id: data.user.id, email };
}

async function owner(
  tag: string,
  fullName: string,
): Promise<{ agent: Agent; email: string; userId: string }> {
  const { id, email } = await account(tag, fullName);
  const a = agent();
  await ok(a.post('/auth/sign-in').send({ email, password }), `sign in ${tag}`);
  return { agent: a, email, userId: id };
}

/**
 * A demo shop's owner login, made by `seed:demo` (never here). Signed in with a one-time admin link, so the
 * script needs no password and DEMO_PASSWORD stays as it is.
 */
async function demoOwner(slug: string): Promise<{ agent: Agent; email: string; userId: string }> {
  const email = DEMO_OWNER_EMAILS[slug];
  if (!email) throw new Error(`no demo owner for ${slug}`);
  const link = await auth.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data.properties?.hashed_token;
  if (link.error || !tokenHash || !link.data.user)
    throw new Error(`demo owner ${slug}: ${link.error?.code ?? 'missing'}. Run seed:demo first.`);
  const { data, error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (error || !data.session) throw new Error(`demo owner ${slug}: ${error?.code ?? 'no session'}`);
  const a = agent().set('cookie', `${ownerCookie}=${data.session.access_token}`);
  return { agent: a, email, userId: link.data.user.id };
}

/** A storefront customer signed in as a member (the cookie their phone gets after the emailed code). */
async function customer(tag: string, fullName: string): Promise<{ agent: Agent; email: string }> {
  const { email } = await account(tag, fullName);
  const { data, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`member ${tag}: ${error?.code ?? 'no session'}`);
  const a = agent().set('cookie', `${memberCookie}=${data.session.access_token}`);
  return { agent: a, email };
}

// ---------- shops ----------

interface Shop {
  id: string;
  slug: string;
  owner: Awaited<ReturnType<typeof owner>>;
}

async function shop(
  name: string,
  kind: 'food' | 'retail',
  city: string,
  tag: string,
  ownerName: string,
  who?: Awaited<ReturnType<typeof owner>>,
): Promise<Shop> {
  const o = who ?? (await owner(tag, ownerName));
  await ok(
    o.agent.post('/signup/shop').send({
      leadId: null,
      shop: { shopName: name, kind, city, facebookPage: '', brandColor: null },
      eventId: `seed-${randomUUID()}`,
      fbp: null,
      fbc: null,
      pageUrl: `${ORIGIN}/signup`,
    }),
    `sign-up ${name}`,
  );
  const mine = MyShopSchema.parse((await ok(o.agent.get('/owner/shop'), 'my shop')).body);
  // Test shop at once: Meta never hears of it and money totals skip it.
  await run(sql`update public.tenants set is_test = true where id = ${mine.shop.id}::uuid`);
  return { id: mine.shop.id, slug: mine.shop.slug, owner: o };
}

/** The pack's menu, look and card, then made the shop's own (a real shop's customers never see sample items). */
async function menu(s: Shop, packSlug: string): Promise<void> {
  await ok(s.owner.agent.post('/owner/samples').send({ packSlug }), `samples ${packSlug}`);
  await run(sql`update public.items set is_sample = false where tenant_id = ${s.id}::uuid`);
  await run(
    sql`update public.item_variants set is_sample = false where tenant_id = ${s.id}::uuid`,
  ).catch(() => undefined);
}

async function hours(
  s: Shop,
  intervals: [string, string][],
  days = [0, 1, 2, 3, 4, 5, 6],
): Promise<void> {
  await run(sql`delete from public.opening_hours where tenant_id = ${s.id}::uuid`);
  for (const d of days)
    for (const [opens, closes] of intervals)
      await run(sql`insert into public.opening_hours (tenant_id, weekday, opens, closes)
        values (${s.id}::uuid, ${d}, ${opens}, ${closes})`);
}

async function payments(s: Shop, accountName = 'QA Owner'): Promise<void> {
  await run(sql`delete from public.payment_accounts where tenant_id = ${s.id}::uuid`);
  await run(sql`insert into public.payment_accounts (tenant_id, method, account_name, account_number, sort)
    values (${s.id}::uuid, 'cash', null, null, 0), (${s.id}::uuid, 'gcash', ${accountName}, '09170000000', 1)`);
}

async function goLive(s: Shop): Promise<void> {
  await asAdmin(() => adminService.approveGoLive(s.id));
}

// Only the fields this script reads; zod drops the rest.
const CatalogSchema = z.object({
  catalog: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        status: z.string(),
        variants: z.array(
          z.object({ id: z.string(), availability: z.string(), price: z.number() }),
        ),
        optionGroupIds: z.array(z.string()).default([]),
      }),
    ),
  }),
});
const GroupsSchema = z.object({
  catalog: z.object({
    optionGroups: z
      .array(
        z.object({
          id: z.string(),
          min: z.number(),
          options: z.array(z.object({ id: z.string(), soldOut: z.boolean() })),
        }),
      )
      .default([]),
  }),
});
const MyShopSchema = z.object({ shop: z.object({ id: z.string(), slug: z.string() }) });
const PlacedSchema = z.object({ orderId: z.string(), token: z.string() });
const RoomSchema = z.object({ id: z.string(), uploadUrl: z.string() });
const RefSchema = z.object({ ref: z.string() });
const PlanPendingSchema = z.object({ pending: z.object({ id: z.string() }).nullable() });
const ProofRoomSchema = z.object({ uploadUrl: z.string(), path: z.string() });
const ScheduleSchema = z.object({
  days: z.array(
    z.object({ date: z.string(), slots: z.array(z.object({ at: z.string(), state: z.string() })) }),
  ),
});
const CodeSchema = z.object({ code: z.string().optional() });

type Line = { itemId: string; variantId: string; price: number; optionIds: string[] };

async function items(s: Shop): Promise<Line[]> {
  const body: unknown = (await ok(agent().get(`/s/${s.slug}`), `storefront ${s.slug}`)).body;
  const shopPage = CatalogSchema.parse(body);
  const groups = GroupsSchema.parse(body).catalog.optionGroups;
  return shopPage.catalog.items.flatMap((i) =>
    i.status === 'active'
      ? i.variants
          .filter((v) => v.availability === 'available')
          .map((v) => ({
            itemId: i.id,
            variantId: v.id,
            price: v.price,
            // A required choice (a coffee's size) gets its first options that are not sold out.
            optionIds: groups
              .filter((g) => i.optionGroupIds.includes(g.id))
              .flatMap((g) =>
                g.options
                  .filter((o) => !o.soldOut)
                  .slice(0, g.min)
                  .map((o) => o.id),
              ),
          }))
      : [],
  );
}

function orderBody(
  lines: { itemId: string; variantId: string; qty: number; optionIds?: string[] }[],
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    type: 'pickup',
    scheduledAt: null,
    lines: lines.map((l) => ({
      itemId: l.itemId,
      variantId: l.variantId,
      qty: l.qty,
      optionIds: l.optionIds ?? [],
      note: '',
    })),
    customer: { name: 'Juan Dela Cruz', phone: nextPhone(), email: null },
    delivery: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    clientKey: randomUUID(),
    ...over,
  };
}

async function place(s: Shop, by: Agent, body: Record<string, unknown>, what: string) {
  return PlacedSchema.parse((await ok(by.post(`/s/${s.slug}/orders`).send(body), what)).body);
}

async function steps(s: Shop, orderId: string, to: string[]): Promise<void> {
  for (const toStatus of to)
    await ok(
      s.owner.agent.post(`/owner/orders/${orderId}/advance`).send({ toStatus }),
      `advance ${toStatus}`,
    );
}

async function cash(s: Shop, orderId: string): Promise<void> {
  await ok(
    s.owner.agent.post(`/owner/orders/${orderId}/payments`).send({ method: 'cash' }),
    'record cash',
  );
}

async function card(s: Shop, needed = 8): Promise<void> {
  // The pack's own prize stays; only the switch and the count are set, so "one away" is exact.
  await run(sql`insert into public.stamp_cards (tenant_id, status, stamps_needed, welcome_stamps, max_earned, period,
      reward_kind, reward_amount, reward_title)
    values (${s.id}::uuid, 'on', ${needed}, 1, 1, 'day', 'discount', 10000, '₱100 off')
    on conflict (tenant_id) do update set status = 'on', stamps_needed = ${needed}`);
}

async function join(
  s: Shop,
  c: Awaited<ReturnType<typeof customer>>,
  name: string,
  phone: string,
): Promise<void> {
  await ok(c.agent.post(`/s/${s.slug}/members`).send({ name, phone }), `join ${name}`);
}

async function giveStamps(s: Shop, email: string, n: number): Promise<void> {
  if (n <= 0) return;
  await run(sql`insert into public.stamp_entries (tenant_id, member_id, kind, delta, reason_category)
    select tenant_id, id, 'given', ${n}, 'goodwill' from public.members
    where tenant_id = ${s.id}::uuid and email = ${email}`);
}

const PROOF = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');

async function ownerPayment(
  s: Shop,
  months: 1 | 3 | 6,
  reference: string,
): Promise<request.Response> {
  const room = RoomSchema.parse(
    (
      await ok(
        s.owner.agent.post('/owner/uploads').send({ kind: 'plan_proof', bytes: PROOF.length }),
        'proof room',
      )
    ).body,
  );
  await fetch(room.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/webp' },
    body: PROOF,
  });
  const done = RefSchema.parse(
    (await ok(s.owner.agent.post(`/owner/uploads/${room.id}/confirm`).send({}), 'proof confirm'))
      .body,
  );
  return s.owner.agent
    .post('/owner/plan/payments')
    .send({ months, method: 'gcash', reference, proofPath: done.ref });
}

async function pendingId(s: Shop): Promise<string> {
  const plan = PlanPendingSchema.parse((await ok(s.owner.agent.get('/owner/plan'), 'plan')).body);
  if (!plan.pending) throw new Error(`no pending payment for ${s.slug}`);
  return plan.pending.id;
}

// ---------- the scenarios ----------

async function mainFood(): Promise<void> {
  const s = await shop('QA Kanto Smash', 'food', 'Marikina', 'kanto', 'Paolo Reyes');
  await menu(s, 'kanto-smash');
  await hours(s, [['00:00', '23:59']]);
  await payments(s);
  await card(s, 8);
  await goLive(s);
  const list = await items(s);
  const [a, b] = list;
  if (!a || !b) throw new Error('kanto menu empty');

  // Members: new (1 welcome stamp), one away, reward ready, two on one family phone.
  const family = nextPhone();
  const people = [
    { tag: 'kanto-new', name: 'Ana Santos', give: 0, phone: nextPhone() },
    { tag: 'kanto-oneaway', name: 'Ben Cruz', give: 6, phone: nextPhone() },
    { tag: 'kanto-ready', name: 'Carla Lim', give: 7, phone: nextPhone() },
    { tag: 'kanto-used', name: 'Dino Reyes', give: 7, phone: nextPhone() },
    { tag: 'kanto-mom', name: 'Ellen Garcia', give: 2, phone: family },
    { tag: 'kanto-kid', name: 'Franco Garcia', give: 0, phone: family },
  ];
  const members: Record<string, Awaited<ReturnType<typeof customer>>> = {};
  for (const p of people) {
    const c = await customer(p.tag, p.name);
    await join(s, c, p.name, p.phone);
    await giveStamps(s, c.email, p.give);
    members[p.tag] = c;
  }
  const used = members['kanto-used'];
  if (used)
    await place(
      s,
      used.agent,
      orderBody([{ ...a, qty: 2 }], {
        customer: { name: 'Dino Reyes', phone: nextPhone(), email: used.email },
        useReward: true,
      }),
      'reward used',
    );

  // Orders in every status.
  const placed = await place(s, agent(), orderBody([{ ...a, qty: 1 }]), 'placed cash');
  void placed;
  const prep = await place(s, agent(), orderBody([{ ...b, qty: 2 }]), 'preparing');
  await steps(s, prep.orderId, ['preparing']);
  const ready = await place(
    s,
    agent(),
    orderBody([{ ...a, qty: 3 }], { type: 'walk_in' }),
    'ready',
  );
  await steps(s, ready.orderId, ['preparing', 'ready']);
  const done = await place(
    s,
    members['kanto-oneaway']?.agent ?? agent(),
    orderBody([{ ...a, qty: 1 }]),
    'completed (member)',
  );
  await cash(s, done.orderId);
  await steps(s, done.orderId, ['preparing', 'ready', 'completed']);
  const cancelled = await place(s, agent(), orderBody([{ ...b, qty: 1 }]), 'cancelled');
  await ok(
    s.owner.agent
      .post(`/owner/orders/${cancelled.orderId}/cancel`)
      .send({ reason: 'Customer asked to cancel' }),
    'cancel',
  );
  // GCash waiting for the owner to check the photo.
  const gcash = await place(
    s,
    agent(),
    orderBody([{ ...a, qty: 1 }], { paymentMethod: 'gcash' }),
    'gcash',
  );
  const room = ProofRoomSchema.parse(
    (
      await ok(
        agent().post(`/s/${s.slug}/o/${gcash.token}/proof-upload`).send({}),
        'order proof room',
      )
    ).body,
  );
  await fetch(room.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/webp' },
    body: PROOF,
  });
  await ok(
    agent()
      .post(`/s/${s.slug}/o/${gcash.token}/proof`)
      .send({ method: 'gcash', referenceNo: '1234567890123', path: room.path }),
    'order proof',
  );
  // GCash never paid: its pay-by time already over (the every-minute job expires it).
  const late = await place(
    s,
    agent(),
    orderBody([{ ...b, qty: 1 }], { paymentMethod: 'gcash' }),
    'gcash late',
  );
  await run(
    sql`update public.orders set pay_by = now() - interval '5 minutes' where id = ${late.orderId}::uuid`,
  );
  // Booked for tomorrow.
  const schedule = ScheduleSchema.parse(
    (
      await ok(
        agent()
          .post(`/s/${s.slug}/schedule`)
          .send({ type: 'pickup', lines: [{ itemId: a.itemId, qty: 1 }] }),
        'schedule',
      )
    ).body,
  );
  const slot = schedule.days
    .find((d) => d.date > manilaToday())
    ?.slots.find((x) => x.state === 'open');
  if (slot)
    await place(s, agent(), orderBody([{ ...a, qty: 1 }], { scheduledAt: slot.at }), 'scheduled');
  // Long text and a big amount: an 80-letter name, the longest note, 99 each of two items.
  await place(
    s,
    agent(),
    orderBody(
      [
        { ...a, qty: 99 },
        { ...b, qty: 99 },
      ],
      {
        customer: {
          name: 'Maria Concepcion Josefina Dela Cruz-Villanueva y Bautista de los Santos Ramos',
          phone: nextPhone(),
          email: null,
        },
        note: 'Pakiusap: walang sibuyas sa lahat, hiwalay ang sauce, at pakitawagan ako pagdating ng rider sa may gate. '
          .repeat(3)
          .slice(0, 240),
      },
    ),
    'big order',
  );
  // One item sold out today and one long item name.
  await run(sql`update public.item_variants set availability = 'sold_out_today', sold_out_until = now() + interval '12 hours'
    where id = ${b.variantId}::uuid`);
  await run(sql`update public.items set name = 'Triple Smash Burger with Extra Cheese, Bacon and Our Secret Kanto Sauce'
    where id = ${a.itemId}::uuid`);
  report.push({
    slug: s.slug,
    scenario:
      'Food main: open all day, card on, 6 members, orders in every status, sold out, long text, big total',
    email: s.owner.email,
  });
}

async function mainRetail(): Promise<void> {
  const s = await shop('QA Tala Apparel', 'retail', 'Cebu City', 'tala', 'Bea Villanueva');
  await menu(s, 'tala-apparel');
  // Lunch break, and closed the next two days.
  await hours(s, [
    ['10:00', '12:00'],
    ['13:00', '20:00'],
  ]);
  await payments(s);
  await card(s, 5);
  await goLive(s);
  const t = new Date(Date.now() + 8 * 3_600_000 + 86_400_000);
  for (const offset of [0, 1]) {
    const day = new Date(t.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    await run(
      sql`insert into public.closures (tenant_id, date, reason) values (${s.id}::uuid, ${day}::date, 'Inventory')`,
    );
  }
  const list = await items(s);
  const [a] = list;
  if (a) {
    const c = await customer('tala-member', 'Gina Tan');
    await join(s, c, 'Gina Tan', nextPhone());
    const sched = ScheduleSchema.parse(
      (
        await ok(
          agent()
            .post(`/s/${s.slug}/schedule`)
            .send({ type: 'pickup', lines: [{ itemId: a.itemId, qty: 1 }] }),
          'tala schedule',
        )
      ).body,
    );
    const slot = sched.days.flatMap((d) => d.slots).find((x) => x.state === 'open');
    if (slot)
      await place(
        s,
        c.agent,
        orderBody([{ ...a, qty: 2 }], {
          scheduledAt: slot.at,
          customer: { name: 'Gina Tan', phone: nextPhone(), email: c.email },
        }),
        'tala scheduled',
      );
  }
  report.push({
    slug: s.slug,
    scenario:
      'Retail main: colour x size variants, lunch break 12-1, closed tomorrow and the day after',
    email: s.owner.email,
  });
}

async function otherDemoShops(): Promise<void> {
  const aqua = await shop('QA AquaLinis', 'retail', 'Las Pinas', 'aqua', 'Ramon Dizon');
  await menu(aqua, 'aqualinis');
  await hours(aqua, [['06:00', '21:00']]);
  await payments(aqua);
  await goLive(aqua);
  // Delivery shop that is Busy for the next hour.
  await run(
    sql`update public.shop_settings set busy_until = now() + interval '1 hour' where tenant_id = ${aqua.id}::uuid`,
  );
  report.push({ slug: aqua.slug, scenario: 'Retail: Busy for an hour', email: aqua.owner.email });

  const kape = await shop('QA Kape Juan', 'food', 'Quezon City', 'kape', 'Juan Santos');
  await menu(kape, 'kape-juan');
  await hours(kape, [['07:00', '22:00']]);
  await payments(kape);
  await goLive(kape);
  await run(sql`update public.shop_settings set paused = true where tenant_id = ${kape.id}::uuid`);
  report.push({ slug: kape.slug, scenario: 'Food: owner paused orders', email: kape.owner.email });

  const lola = await shop('QA Lola Remy', 'food', 'Malolos', 'lola', 'Carla Bautista');
  await menu(lola, 'lola-remy');
  await hours(lola, [['05:00', '20:00']]);
  await payments(lola);
  await goLive(lola);
  await run(
    sql`insert into public.closures (tenant_id, date, reason) values (${lola.id}::uuid, ${manilaToday()}::date, 'Day off')`,
  );
  report.push({
    slug: lola.slug,
    scenario: 'Food: closed today (orders for tomorrow only), cake needs days of notice',
    email: lola.owner.email,
  });

  const empty = await shop('QA Empty Menu', 'food', 'Pasig', 'empty', 'Emma Uy');
  await hours(empty, [['09:00', '18:00']]);
  await goLive(empty);
  report.push({ slug: empty.slug, scenario: 'Live with an empty menu', email: empty.owner.email });
}

// ---------- the 5 demo shops (SEED_SET=demo) ----------

const DEMO_EXTRA: Record<
  string,
  { tag: string; hours: [string, string]; people: [string, string, string, string] }
> = {
  'kanto-smash': {
    tag: 'kanto',
    hours: ['08:00', '23:00'],
    people: ['Ana Santos', 'Ben Cruz', 'Carla Lim', 'Dino Reyes'],
  },
  aqualinis: {
    tag: 'aqua',
    hours: ['06:00', '21:00'],
    people: ['Liza Mendoza', 'Mark Villanueva', 'Nena Aquino', 'Oscar Tan'],
  },
  'tala-apparel': {
    tag: 'tala',
    hours: ['09:00', '21:00'],
    people: ['Gina Tan', 'Hannah Uy', 'Ivy Ramos', 'Jessa Lopez'],
  },
  'kape-juan': {
    tag: 'kape',
    hours: ['06:00', '22:00'],
    people: ['Rico Dela Paz', 'Sofia Lim', 'Tomas Cruz', 'Uma Reyes'],
  },
  'lola-remy': {
    tag: 'lola',
    hours: ['05:00', '20:00'],
    people: ['Vicky Santos', 'Wally Bautista', 'Xyza Cruz', 'Yolly Ramos'],
  },
};

/** An order now, with the first item and order type the shop takes (a cake may need days of notice). */
async function placeAny(
  s: Shop,
  by: Agent,
  list: Line[],
  over: Record<string, unknown>,
  what: string,
): Promise<{ orderId: string; token: string } | null> {
  let last = '';
  for (const type of ['pickup', 'walk_in']) {
    for (const line of list.slice(0, 6)) {
      const r = await by
        .post(`/s/${s.slug}/orders`)
        .send(orderBody([{ ...line, qty: 1 }], { type, ...over }));
      if (r.status === 200 || r.status === 201) return PlacedSchema.parse(r.body);
      last = `${r.status} ${String(CodeSchema.safeParse(r.body).data?.code)}`;
    }
  }
  checks.push({
    what: `${s.slug} ${what}`,
    ok: false,
    detail: `no item or order type took it (${last})`,
  });
  return null;
}

/**
 * A demo shop's own logo, words and brand colour (2026-12-05): sign-up starts every shop on the default blue
 * with no logo, and the sample pack keeps the shop's own colour, so without this all 5 demo shops showed
 * initials on blue. Saved and published through the Editor's routes, as the owner would.
 */
async function brand(s: Shop, slug: string): Promise<void> {
  if (!isDemoShopSlug(slug)) throw new Error(`no demo pack for ${slug}`);
  const pack = SHOP_PACKS[slug].storefront;
  const state = StorefrontDraftStateSchema.parse(
    (await ok(s.owner.agent.get('/owner/storefront/draft'), `${slug} draft`)).body,
  );
  const content = {
    ...state.draft,
    logo: pack.info.logo,
    tagline: pack.info.tagline,
    about: pack.info.about,
    look: { ...state.draft.look, brandColor: pack.look.brandColor },
  };
  const saved = StorefrontDraftStateSchema.parse(
    (
      await ok(
        s.owner.agent
          .put('/owner/storefront/draft')
          .send({ content, baseVersion: state.baseVersion }),
        `${slug} look`,
      )
    ).body,
  );
  await ok(
    s.owner.agent.post('/owner/storefront/draft').send({ baseVersion: saved.baseVersion }),
    `${slug} publish`,
  );
}

async function demoShops(): Promise<void> {
  for (const d of DEMO_SHOPS) {
    const extra = DEMO_EXTRA[d.slug];
    if (!extra) throw new Error(`no demo details for ${d.slug}`);
    const o = await demoOwner(d.slug);
    const s = await shop(d.name, d.kind, d.city, extra.tag, d.ownerName, o);
    // The real link (sign-up skips reserved names) and the demo flag instead of Test.
    await run(sql`update public.tenants set slug = ${d.slug}, is_demo = true, is_test = false
      where id = ${s.id}::uuid`);
    s.slug = d.slug;
    await menu(s, d.slug);
    await brand(s, d.slug);
    // Open all day while orders are placed, then the shop's own hours.
    await hours(s, [['00:00', '23:59']]);
    await payments(s, d.ownerName);
    await card(s, 8);
    await goLive(s);

    const list = await items(s);
    const people: Awaited<ReturnType<typeof customer>>[] = [];
    // New (welcome stamp only), halfway, one away, prize ready.
    const give = [0, 3, 6, 7];
    for (const [i, name] of extra.people.entries()) {
      const c = await customer(`${extra.tag}-${i + 1}`, name);
      await join(s, c, name, nextPhone());
      await giveStamps(s, c.email, give[i] ?? 0);
      people.push(c);
    }
    const as = (i: number) => {
      const c = people[i];
      return c
        ? {
            by: c.agent,
            over: { customer: { name: extra.people[i], phone: nextPhone(), email: c.email } },
          }
        : { by: agent(), over: {} };
    };
    // Orders on the board: New, Preparing, Ready, and two done (cash, by members).
    await placeAny(s, agent(), list, {}, 'new order');
    const prep = await placeAny(s, as(0).by, list, as(0).over, 'preparing');
    if (prep) await steps(s, prep.orderId, ['preparing']);
    const ready = await placeAny(s, agent(), list, {}, 'ready');
    if (ready) await steps(s, ready.orderId, ['preparing', 'ready']);
    for (const i of [1, 2]) {
      const done = await placeAny(s, as(i).by, list, as(i).over, 'completed');
      if (done) {
        await cash(s, done.orderId);
        await steps(s, done.orderId, ['preparing', 'ready', 'completed']);
      }
    }
    await hours(s, [extra.hours]);

    const mine = MyShopSchema.parse((await ok(o.agent.get('/owner/shop'), 'my shop')).body);
    checks.push({
      what: `${d.slug}: the demo login opens its shop`,
      ok: mine.shop.slug === d.slug,
      detail: mine.shop.slug,
    });
    report.push({
      slug: d.slug,
      scenario: `Demo ${d.kind} shop: live, sample menu, card on, 4 members, 5 orders`,
      email: '(its demo owner login)',
    });
  }
}

async function planStates(): Promise<void> {
  const make = async (tag: string, name: string) => {
    const s = await shop(name, 'food', 'Manila', tag, `Owner ${tag}`);
    await hours(s, [['08:00', '20:00']]);
    await payments(s);
    return s;
  };
  const shift = (s: Shop, set: ReturnType<typeof sql>) =>
    run(sql`update public.tenants set ${set} where id = ${s.id}::uuid`);

  const trial = await make('plan-trial', 'QA Plan Trial');
  await goLive(trial);
  report.push({
    slug: trial.slug,
    scenario: 'Plan: on the 14-day trial',
    email: trial.owner.email,
  });

  const ending = await make('plan-trial-ending', 'QA Plan Trial Ending');
  await goLive(ending);
  await shift(ending, sql`trial_ends_at = now() + interval '1 day'`);
  report.push({
    slug: ending.slug,
    scenario: 'Plan: trial ends tomorrow',
    email: ending.owner.email,
  });

  const expired = await make('plan-expired', 'QA Plan Expired');
  await goLive(expired);
  await shift(expired, sql`trial_ends_at = now() - interval '10 days'`);
  report.push({
    slug: expired.slug,
    scenario: 'Plan: trial ended 10 days ago (paused, page takes no orders)',
    email: expired.owner.email,
  });

  const monthly = await make('plan-monthly', 'QA Plan Monthly');
  await goLive(monthly);
  const ref = `QA${randomUUID().slice(0, 8).toUpperCase()}`;
  await ok(ownerPayment(monthly, 1, ref), 'monthly payment');
  const mId = await pendingId(monthly);
  await asAdmin(() =>
    adminService.reviewPayment({
      shopId: monthly.id,
      paymentId: mId,
      verdict: 'approve',
      amount: null,
      amountReason: null,
    }),
  );
  report.push({
    slug: monthly.slug,
    scenario: 'Plan: paid 1 month (approved)',
    email: monthly.owner.email,
  });

  const six = await make('plan-six', 'QA Plan Six Months');
  await goLive(six);
  await ok(
    ownerPayment(six, 6, `QA${randomUUID().slice(0, 8).toUpperCase()}`),
    'six months payment',
  );
  const sId = await pendingId(six);
  await asAdmin(() =>
    adminService.reviewPayment({
      shopId: six.id,
      paymentId: sId,
      verdict: 'approve',
      amount: null,
      amountReason: null,
    }),
  );
  report.push({
    slug: six.slug,
    scenario: 'Plan: paid 6 months (5 + 1 free)',
    email: six.owner.email,
  });

  const pending = await make('plan-pending', 'QA Plan Pending');
  await goLive(pending);
  // The same reference another shop already used is refused (duplicate_reference).
  const dup = await ownerPayment(pending, 1, ref.toLowerCase());
  checks.push({
    what: 'Duplicate reference refused',
    ok: dup.status === 409,
    detail: `${dup.status} ${String(CodeSchema.safeParse(dup.body).data?.code)}`,
  });
  await ok(
    ownerPayment(pending, 1, `QA${randomUUID().slice(0, 8).toUpperCase()}`),
    'pending payment',
  );
  report.push({
    slug: pending.slug,
    scenario: 'Plan: payment waiting for Super Admin',
    email: pending.owner.email,
  });

  const rejected = await make('plan-rejected', 'QA Plan Rejected');
  await goLive(rejected);
  await ok(
    ownerPayment(rejected, 1, `QA${randomUUID().slice(0, 8).toUpperCase()}`),
    'rejected payment',
  );
  const rId = await pendingId(rejected);
  await asAdmin(() =>
    adminService.reviewPayment({
      shopId: rejected.id,
      paymentId: rId,
      verdict: 'reject',
      reason: 'unreadable',
    }),
  );
  report.push({
    slug: rejected.slug,
    scenario: 'Plan: payment not approved (unreadable)',
    email: rejected.owner.email,
  });

  const recorded = await make('plan-recorded', 'QA Plan Cash Recorded');
  await goLive(recorded);
  await asAdmin(() =>
    adminService.recordPayment({
      shopId: recorded.id,
      months: 3,
      amount: 119700,
      method: 'cash',
      reference: `QACASH${randomUUID().slice(0, 6)}`,
      note: 'Paid at the meetup',
    }),
  );
  report.push({
    slug: recorded.slug,
    scenario: 'Plan: 3 months cash recorded by Super Admin',
    email: recorded.owner.email,
  });

  const due = await make('plan-due', 'QA Plan Due Soon');
  await goLive(due);
  await shift(
    due,
    sql`trial_ends_at = null, paid_until = (now() at time zone 'Asia/Manila')::date + 5`,
  );
  report.push({
    slug: due.slug,
    scenario: 'Plan: paid until 5 days from now (due)',
    email: due.owner.email,
  });

  const overdue = await make('plan-overdue', 'QA Plan Overdue');
  await goLive(overdue);
  await shift(
    overdue,
    sql`trial_ends_at = null, paid_until = (now() at time zone 'Asia/Manila')::date - 3`,
  );
  report.push({
    slug: overdue.slug,
    scenario: 'Plan: 3 days past due (in grace)',
    email: overdue.owner.email,
  });

  const closing = await make('plan-closing', 'QA Plan Closing');
  await goLive(closing);
  await shift(
    closing,
    sql`trial_ends_at = null, paid_until = (now() at time zone 'Asia/Manila')::date + 10`,
  );
  await asAdmin(() =>
    adminService.close({
      shopId: closing.id,
      reason: 'owner_asked',
      when: 'period_end',
      note: 'Moving abroad',
    }),
  );
  report.push({
    slug: closing.slug,
    scenario: 'Closing at the end of its paid time (10 days)',
    email: closing.owner.email,
  });

  const closed = await make('closed', 'QA Closed Shop');
  await goLive(closed);
  await asAdmin(() =>
    adminService.close({ shopId: closed.id, reason: 'not_paying', when: 'now', note: null }),
  );
  report.push({
    slug: closed.slug,
    scenario: 'Closed now (page is Not found)',
    email: closed.owner.email,
  });

  const stuck = await make('stuck', 'QA Stuck In Setup');
  await shift(stuck, sql`created_at = now() - interval '5 days'`);
  report.push({
    slug: stuck.slug,
    scenario: 'Setting up for 5 days (stuck flag)',
    email: stuck.owner.email,
  });

  const asked = await make('asked', 'QA Asked To Go Live');
  await shift(asked, sql`stage = 'asked', asked_at = now() - interval '2 hours'`);
  report.push({
    slug: asked.slug,
    scenario: 'Asked to go live, waiting for approval',
    email: asked.owner.email,
  });
}

async function leads(): Promise<void> {
  const add = (tag: string, days: number, contacted: boolean) =>
    db
      .run({ userId: null, shopId: null, role: 'api' }, () =>
        db.tx
          .execute(sql`insert into public.signup_leads (full_name, email, phone, channel, campaign, terms_version,
          created_at)
        values (${`Lead ${tag}`}, ${emailOf(`lead-${tag}`)}, '+639175550000', 'facebook_ad', 'qa-dec-ad', '2026-11',
          now() - make_interval(days => ${days}))`),
      )
      .then(() =>
        contacted
          ? run(
              sql`update public.signup_leads set contacted_at = now() where email = ${emailOf(`lead-${tag}`)}`,
            )
          : undefined,
      );
  await add('fresh', 0, false);
  await add('contacted', 2, true);
  await add('stale', 200, false);
  report.push({
    slug: '(leads)',
    scenario: 'Sign-up leads: new, contacted, and one 200 days old (the 3 AM job deletes it)',
    email: emailOf('lead-*'),
  });
}

// ---------- go ----------

try {
  await cleanPrevious();
  actorId = (await account('founder-actor', 'Seed Super Admin steps')).id;
  if (SET === 'demo') {
    await demoShops();
  } else {
    await mainFood();
    await mainRetail();
    await otherDemoShops();
    await planStates();
    await leads();
  }
  const seeded =
    SET === 'demo'
      ? sql`select id from public.tenants where is_demo and slug in (${sql.join(
          DEMO_SLUGS.map((x) => sql`${x}`),
          sql`, `,
        )})`
      : sql`select id from public.tenants where slug like 'qa-%'`;
  // Nothing seeded may reach Meta or a mailbox from the API on Railway either.
  const problem = SET === 'demo' ? 'demo_shop' : 'test_shop';
  await run(sql`update public.track_events set status = 'skipped', problem = ${problem}, client_ip = null, client_ua = null
    where status in ('queued', 'waiting') and tenant_id in (${seeded})`);
  await run(sql`delete from public.notification_outbox where status = 'queued'
    and tenant_id in (${seeded})`);
  console.table(report);
  if (checks.length) console.table(checks);
  if (checks.some((c) => !c.ok)) process.exitCode = 1;
  console.log(
    SET === 'demo'
      ? `Done: ${report.length} demo shops. Log in to each with its demo owner email and DEMO_PASSWORD.`
      : `Done: ${report.length} scenarios. Sign in to any QA owner with SEED_PASSWORD.`,
  );
} catch (error) {
  console.error('Seeding stopped:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app.close();
}
