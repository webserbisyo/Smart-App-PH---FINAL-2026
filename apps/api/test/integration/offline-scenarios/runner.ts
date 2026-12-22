// The offline scenario runner (T181, blueprint 10.6.1). Each simulated phone is the real offline engine from
// @smartapp/data/offline with its own fake-indexeddb database, its own login (own cookies and own address), its
// own clock and a fault injector in front of the real API. Owner changes go through the real owner API or, for
// what the founder or time does (a lapsed plan, a removed member), straight in the local test database.
import 'fake-indexeddb/auto';
import { createHash, randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ApiErrorSchema,
  ArmedDeviceSchema,
  CategorySchema,
  OfflinePackSchema,
  OfflineUploadAnswerSchema,
  OwnerItemSchema,
  type OfflinePack,
  type OfflineSale,
  type OwnerOrderPayload,
} from '@smartapp/core';
import {
  OfflineStorageError,
  createOfflineEngine,
  openOfflineStores,
  saveOfflineSale,
  toUpload,
  type Clock,
  type OfflineDbHandle,
  type OfflineEngine,
  type OutboxStore,
  type SaveResult,
  type SenderLock,
  type TimerHandle,
  type Timers,
  type UploadOutcome,
  type Uploader,
} from '@smartapp/data/offline';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../../../src/db/db.service.js';
import { PackSigner } from '../../../src/offline/pack-signer.js';
import {
  admin,
  integrationApp,
  liveShop,
  makeAccount,
  phoneIp,
  signedIn,
  uniqueEmail,
} from '../support.js';

export const DAY = 24 * 60 * 60 * 1000;
export const HOUR = 60 * 60 * 1000;

/** How a phone's requests fare (10.6.1 fault injector). Modes can change at any step. */
export type FaultMode =
  'online' | 'offline' | 'timeout' | 'drop_after_save' | 'error_5xx' | 'rate_limited';

type Agent = Awaited<ReturnType<typeof signedIn>>;

export const RowSchema = z.object({
  id: z.string(),
  client_key: z.string().nullable(),
  order_no: z.number(),
  business_date: z.string(),
  subtotal: z.number(),
  discount: z.number(),
  total: z.number(),
  member_id: z.string().nullable(),
  origin: z.string(),
  offline_flags: z.array(z.string()),
  offline_label: z.string().nullable(),
  device_id: z.string().nullable(),
});
export type OrderRow = z.infer<typeof RowSchema>;

/**
 * The numbers these orders must have, oldest first: 1, 2, 3… with none skipped or used twice, starting
 * again at 1 on each Manila day. Sales backdated by a few hours cross midnight when the run is early.
 */
export function numbersPerDay(rows: readonly OrderRow[]): number[] {
  const last = new Map<string, number>();
  return rows.map((row) => {
    const next = (last.get(row.business_date) ?? 0) + 1;
    last.set(row.business_date, next);
    return next;
  });
}

/** Timers that never fire by themselves: each step drives the sender with runOnce, so runs are repeatable. */
const heldTimers: Timers = {
  setTimeout: (): TimerHandle => setTimeout(() => undefined, 0),
  clearTimeout: (h) => clearTimeout(h),
};
/** No Web Locks: two tabs on one phone can send at once, as on an old browser (10.2 timeline 4). */
const noLock: SenderLock = { runExclusive: (_name, fn) => fn() };

export function phoneClock(start: Date): Clock & { set(d: Date): void; advance(ms: number): void } {
  let now = start;
  return {
    now: () => now,
    offsetMs: () => null,
    set(d) {
      now = d;
    },
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

const nodeHash = async (text: string) => createHash('sha256').update(text).digest('hex');

function retryAfterMs(value: string | undefined): number | null {
  if (!value) return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.max(0, seconds * 1000) : null;
}

/** The same mapping as webUploader, over a supertest agent, with the fault injector in front. */
function faultyUploader(device: () => SimPhone): Uploader {
  return async (sale, signal): Promise<UploadOutcome> => {
    const d = device();
    d.requests += 1;
    switch (d.fault) {
      case 'offline':
        return { kind: 'network' };
      case 'timeout':
        return { kind: 'timeout' };
      case 'error_5xx':
        return { kind: 'server_error' };
      case 'rate_limited':
        return { kind: 'rate_limited', retryAfterMs: 1_000 };
      default:
        break;
    }
    const started = performance.now();
    const res = await d.agent.post('/owner/orders/offline').send(toUpload(sale));
    d.timings.push(performance.now() - started);
    if (signal.aborted) return { kind: 'timeout' };
    // The server saved it; the answer was lost on the way back.
    if (d.fault === 'drop_after_save') return { kind: 'network' };
    if (res.status >= 200 && res.status < 300) {
      const parsed = OfflineUploadAnswerSchema.safeParse(res.body);
      return parsed.success ? { kind: 'ok', answer: parsed.data } : { kind: 'server_error' };
    }
    if (res.status === 401) return { kind: 'signed_out' };
    if (res.status === 429) {
      d.rateLimited += 1;
      return { kind: 'rate_limited', retryAfterMs: retryAfterMs(res.headers['retry-after']) };
    }
    if (res.status >= 500 || res.status === 408) return { kind: 'server_error' };
    const error = ApiErrorSchema.safeParse(res.body);
    return { kind: 'refused', code: error.success ? error.data.code : 'unknown' };
  };
}

export interface ScenarioShop {
  shopId: string;
  userId: string;
  email: string;
  slug: string;
  owner: Agent;
  itemId: string;
  variantId: string;
}

export class SimPhone {
  fault: FaultMode = 'online';
  requests = 0;
  rateLimited = 0;
  readonly timings: number[] = [];
  engine: OfflineEngine;
  label = '';
  /** The next save fails the way a full or lost phone storage does (10.6.2 CrashMidWrite). */
  crashNext = false;
  pack: OfflinePack | null = null;

  constructor(
    readonly world: ScenarioWorld,
    readonly shop: ScenarioShop,
    readonly agent: Agent,
    readonly deviceId: string,
    readonly clock: ReturnType<typeof phoneClock>,
    readonly db: OfflineDbHandle,
  ) {
    this.engine = this.newEngine();
  }

  newEngine(): OfflineEngine {
    return createOfflineEngine({
      store: this.db.outbox,
      upload: faultyUploader(() => this),
      lock: noLock,
      clock: this.clock,
      timers: heldTimers,
      random: () => 0.5,
      lockName: `smartapp-outbox:${this.shop.shopId}:${this.shop.userId}`,
    });
  }

  /** Throw the tab away and open it again on the same phone database (a reload, or a new build). */
  reload() {
    this.engine.stop();
    this.engine = this.newEngine();
  }

  /** Arms the phone and keeps a pack. With `issuedAt` in the past, the pack is signed for that window. */
  async arm(name = 'Counter', issuedAt?: Date) {
    const armed = ArmedDeviceSchema.parse(
      (
        await this.agent
          .post('/owner/offline/devices')
          .send({ deviceId: this.deviceId, name, installed: true, persisted: true })
          .expect(200)
      ).body,
    );
    this.label = armed.label;
    await this.db.snapshots.writeIdentity({
      deviceId: this.deviceId,
      label: armed.label,
      armedAt: armed.armedAt,
      expiresAt: armed.expiresAt,
    });
    await this.refreshPack(issuedAt);
  }

  /** Gets a fresh pack (online), backdated to `issuedAt` when the phone's clock is in the past. */
  async refreshPack(issuedAt?: Date): Promise<OfflinePack> {
    const fresh = OfflinePackSchema.parse(
      (await this.agent.get(`/owner/offline/pack?deviceId=${this.deviceId}`).expect(200)).body,
    );
    const pack = issuedAt ? this.world.backdate(this.shop.shopId, fresh, issuedAt) : fresh;
    await this.db.snapshots.writePack(pack);
    this.pack = pack;
    return pack;
  }

  payload(over: Partial<OwnerOrderPayload> = {}): OwnerOrderPayload {
    return {
      type: 'walk_in',
      scheduledAt: null,
      lines: [
        {
          itemId: this.shop.itemId,
          variantId: this.shop.variantId,
          optionIds: [],
          qty: 1,
          note: '',
        },
      ],
      customer: { kind: 'guest', name: '', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      ...over,
    };
  }

  private saveDeps() {
    const outbox = this.db.outbox;
    const store: OutboxStore = {
      ...outbox,
      add: async (sale) => {
        if (this.crashNext) {
          this.crashNext = false;
          throw new OfflineStorageError('phone_storage_full');
        }
        return outbox.add(sale);
      },
    };
    return { store, snapshots: this.db.snapshots, clock: this.clock, hash: nodeHash };
  }

  /** One sale saved on the phone the way New order saves it (outbox first). */
  async sell(over: Partial<OwnerOrderPayload> = {}): Promise<OfflineSale> {
    const saved = await this.trySell(over);
    if (!saved.ok) throw new Error(`sale not saved: ${saved.problem}`);
    return saved.sale;
  }

  async trySell(
    over: Partial<OwnerOrderPayload> = {},
    clientKey: string = randomUUID(),
  ): Promise<SaveResult> {
    return saveOfflineSale(this.saveDeps(), {
      clientKey,
      userId: this.shop.userId,
      payload: this.payload(over),
    });
  }

  async unsent() {
    return this.db.outbox.list(['queued', 'sending']);
  }

  /** Online: send until nothing is left, stepping the phone's clock past each wait. */
  async drain(maxRounds = 200) {
    this.fault = 'online';
    for (let round = 0; round < maxRounds; round++) {
      const limited = this.rateLimited;
      await this.engine.runOnce();
      if ((await this.unsent()).length === 0) return;
      // A wait (backoff or Retry-After) holds the oldest sale; move past it.
      this.clock.advance(5 * 60_000);
      // The server's own 429 counts real time: wait a little for real.
      if (this.rateLimited > limited) await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    throw new Error(`phone ${this.label} did not drain`);
  }

  async all() {
    return this.db.outbox.list();
  }

  close() {
    this.engine.stop();
    this.db.close();
  }
}

export class ScenarioWorld {
  private founder: Agent | null = null;
  readonly phones: SimPhone[] = [];

  private constructor(readonly app: NestExpressApplication) {}

  static async start(): Promise<ScenarioWorld> {
    const world = new ScenarioWorld(await integrationApp());
    const email = uniqueEmail('scenario-founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    world.founder = await signedIn(world.app, email);
    return world;
  }

  async stop() {
    for (const p of this.phones) p.close();
    await this.app.close();
  }

  get db(): Db {
    return this.app.get(Db);
  }

  asAdmin(query: ReturnType<typeof sql>) {
    return this.db.run({ userId: null, shopId: null, role: 'admin' }, () =>
      this.db.tx.execute(query),
    );
  }

  /** A live test shop with offline selling on (only test or demo shops may have it). */
  async shop(
    name: string,
    options: { kind?: 'food' | 'retail'; dailyLimit?: number | null } = {},
  ): Promise<ScenarioShop> {
    const founder = this.founder;
    if (!founder) throw new Error('world not started');
    const s = await liveShop(this.app, name, {
      kind: options.kind ?? 'food',
      dailyLimit: options.dailyLimit ?? null,
    });
    // A fresh address per shop: the founder's 120-a-minute limit would stop the 300 nightly runs.
    const ip = phoneIp();
    await founder
      .put(`/admin/shops/${s.shopId}/test`)
      .set('x-forwarded-for', ip)
      .send({ isTest: true })
      .expect(200);
    await founder
      .put(`/admin/shops/${s.shopId}/offline`)
      .set('x-forwarded-for', ip)
      .send({ on: true })
      .expect(200);
    return {
      shopId: s.shopId,
      userId: s.userId,
      email: s.email,
      slug: s.slug,
      owner: s.agent,
      itemId: s.itemId,
      variantId: s.variantId,
    };
  }

  /** A second item on the shop's menu, through the owner API. */
  async addItem(shop: ScenarioShop, name: string, price: number) {
    const categories = z
      .array(CategorySchema)
      .parse((await shop.owner.get('/owner/categories').expect(200)).body);
    const categoryId = categories[0]?.id ?? '';
    const item = OwnerItemSchema.parse(
      (
        await shop.owner
          .post('/owner/items')
          .send({
            categoryId,
            name,
            description: null,
            photos: [],
            basePrice: price,
            axes: [],
            variants: [
              {
                id: 'new',
                values: [],
                price,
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
          })
          .expect(201)
      ).body,
    );
    return { itemId: item.id, variantId: item.variants[0]?.id ?? '' };
  }

  /** One phone of the shop: its own login, address, database and clock. */
  async phone(shop: ScenarioShop, start: Date): Promise<SimPhone> {
    const agent = await signedIn(this.app, shop.email);
    const deviceId = randomUUID();
    const clock = phoneClock(start);
    const db = openOfflineStores(`smartapp-offline:${shop.shopId}:${shop.userId}:${deviceId}`, () =>
      clock.now(),
    );
    const p = new SimPhone(this, shop, agent, deviceId, clock, db);
    this.phones.push(p);
    return p;
  }

  /** A pack signed for an earlier window, as a phone that got its copy days ago holds it. */
  backdate(shopId: string, pack: OfflinePack, issuedAt: Date): OfflinePack {
    const signer = this.app.get(PackSigner);
    const expiresAt = new Date(issuedAt.getTime() + 3 * DAY);
    const packId = signer.packId(issuedAt, expiresAt);
    return {
      ...pack,
      packId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      prices: pack.prices.map((p) => ({ ...p, tag: signer.tag(shopId, packId, p.ref, p.price) })),
    };
  }

  /** Every order of a shop, oldest number first per day. */
  async orders(shopId: string): Promise<OrderRow[]> {
    const result = await this.asAdmin(sql`
      select id::text, client_key::text, order_no, business_date::text as business_date, subtotal,
        discount, total, member_id::text, origin, offline_flags, offline_label,
        device_id::text
      from public.orders where tenant_id = ${shopId}::uuid
      order by business_date, order_no`);
    return z.array(RowSchema).parse(result.rows);
  }

  async earned(memberId: string): Promise<number> {
    const result = await this.asAdmin(sql`
      select count(*)::int as n from public.stamp_entries
      where member_id = ${memberId}::uuid and kind = 'earned'`);
    return z.object({ n: z.number() }).parse(result.rows[0]).n;
  }

  /** A member with a stamp card of 1 stamp a day. */
  async member(shop: ScenarioShop, name = 'Ana Offline'): Promise<string> {
    await shop.owner
      .put('/owner/stamp-card')
      .send({
        status: 'on',
        rule: { minOrderTotal: 0, stampsNeeded: 8, welcomeStamps: 0, maxEarned: 1, period: 'day' },
        reward: {
          kind: 'discount',
          amount: 5000,
          itemId: null,
          variantId: null,
          title: '₱50 off',
          description: null,
          image: null,
          quantityTotal: null,
          quantityLeft: null,
          onePerCustomer: false,
        },
      })
      .expect(200);
    const id = randomUUID();
    await this.asAdmin(sql`
      insert into public.members (id, tenant_id, name, member_code, email)
      values (${id}::uuid, ${shop.shopId}::uuid, ${name}, ${`SC-${id.slice(0, 6)}`},
        ${`member.${id.slice(0, 8)}@example.com`})`);
    return id;
  }
}

/** Order numbers per day are 1..N with no gaps or repeats, and each client key is one order. */
export function checkNumbersAndKeys(rows: OrderRow[]) {
  const byDay = new Map<string, number[]>();
  for (const r of rows)
    byDay.set(r.business_date, [...(byDay.get(r.business_date) ?? []), r.order_no]);
  const days = [...byDay.entries()].map(([day, nos]) => ({
    day,
    gapFree: [...nos].sort((a, b) => a - b).every((n, i) => n === i + 1),
  }));
  const keys = rows.map((r) => r.client_key).filter((k): k is string => k !== null);
  return { days, duplicateKeys: keys.length - new Set(keys).size };
}

/** A moment `ms` before the real now: phone times must never be ahead of the server's. */
export function ago(ms: number): Date {
  return new Date(Date.now() - ms);
}

/** Manila wall time on a day counted from today (0 = today, -1 = yesterday). */
export function manilaAt(daysFromToday: number, hhmm: string): Date {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const base = new Date(`${today}T${hhmm}:00+08:00`);
  return new Date(base.getTime() + daysFromToday * DAY);
}
