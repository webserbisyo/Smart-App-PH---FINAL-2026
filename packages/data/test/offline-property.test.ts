// T181 fast invariant tests (blueprint 10.6.2, level 1): random sequences of phone actions against the real
// engine and an in-memory server that applies the same rule as the API (one order per client key, numbers per
// shop and Manila day, at most one stamp per member per day). After each sequence every phone goes online and
// drains, then the six invariants are checked. A failure prints the fast-check seed and the shrunk steps.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  manilaDate,
  type OfflineSale,
  type OfflineSaleUploadV1,
  type OfflineUploadAnswer,
  type OwnerOrderCustomer,
  type PublicShop,
} from '@smartapp/core';
import {
  OfflineStorageError,
  createOfflineEngine,
  memoryOutboxStore,
  memorySnapshotStore,
  saveOfflineSale,
  toUpload,
  type OfflineEngine,
  type OutboxStore,
  type SenderLock,
  type SnapshotStore,
  type TimerHandle,
  type Timers,
  type UploadOutcome,
  type Uploader,
} from '../src/offline';
import { DEVICE, fixedClock, nodeHasher, packFor, shopAndLines, walkIn } from './offline-helpers';
import { mnl } from './helpers';

const START = new Date(mnl('2026-10-26 09:00'));
const HOUR = 60 * 60 * 1000;
const MEMBERS = [
  '22222222-2222-4222-8222-000000000001',
  '22222222-2222-4222-8222-000000000002',
  '22222222-2222-4222-8222-000000000003',
];

// ---------- The in-memory server: the API's idempotency, numbering and stamp rules ----------

interface ServerOrder {
  id: string;
  shopId: string;
  deviceId: string;
  clientKey: string;
  orderNo: number;
  day: string;
  subtotal: number;
  discount: number;
  total: number;
  memberId: string | null;
}

class FakeServer {
  readonly orders: ServerOrder[] = [];
  readonly stamps: { orderId: string; shopId: string; memberId: string; day: string }[] = [];
  private readonly counters = new Map<string, number>();
  private next = 0;

  /** POST /owner/orders/offline for a session of `shopId`. */
  accept(session: { shopId: string; userId: string }, sale: OfflineSaleUploadV1): UploadOutcome {
    // Another shop's or person's sale answers as if it never existed (rule 12).
    if (sale.shopId !== session.shopId || sale.userId !== session.userId) {
      return { kind: 'refused', code: 'not_found' };
    }
    const again = this.orders.find(
      (o) => o.shopId === sale.shopId && o.clientKey === sale.clientKey,
    );
    if (again) return { kind: 'ok', answer: this.answer(again, true) };
    const day = manilaDate(sale.createdAt);
    const counterKey = `${sale.shopId}:${day}`;
    const orderNo = (this.counters.get(counterKey) ?? 0) + 1;
    this.counters.set(counterKey, orderNo);
    this.next += 1;
    const memberId =
      sale.payload.customer.kind === 'member' ? sale.payload.customer.memberId : null;
    const order: ServerOrder = {
      id: `order-${this.next}`,
      shopId: sale.shopId,
      deviceId: sale.deviceId,
      clientKey: sale.clientKey,
      orderNo,
      day,
      // The phone's totals are kept as sold (6.7): cash was already taken.
      subtotal: sale.totals.subtotal,
      discount: sale.totals.discount,
      total: sale.totals.total,
      memberId,
    };
    this.orders.push(order);
    const stamped = (s: { shopId: string; memberId: string; day: string }) =>
      s.shopId === sale.shopId && s.memberId === memberId && s.day === day;
    // The stamp rule of the test shops: at most one earned stamp per member per day.
    if (memberId && !this.stamps.some(stamped)) {
      this.stamps.push({ orderId: order.id, shopId: sale.shopId, memberId, day });
    }
    return { kind: 'ok', answer: this.answer(order, false) };
  }

  private answer(o: ServerOrder, replayed: boolean): OfflineUploadAnswer {
    return {
      orderId: o.id,
      orderNo: o.orderNo,
      token: `token-${o.id}-xxxxxxxx`,
      flags: [],
      replayed,
    };
  }
}

// ---------- The phones ----------

type NetMode = 'online' | 'offline' | 'drop_after_save' | 'error_5xx' | 'rate_limited';

/** Timers that never fire by themselves: the test drives every run with runOnce. */
const heldTimers: Timers = {
  setTimeout: (): TimerHandle => setTimeout(() => undefined, 0),
  clearTimeout: (h) => clearTimeout(h),
};
const freeLock: SenderLock = { runExclusive: (_n, fn) => fn() };

interface Phone {
  shopId: string;
  userId: string;
  deviceId: string;
  shop: PublicShop;
  lines: ReturnType<typeof walkIn>['lines'];
  store: OutboxStore;
  snapshots: SnapshotStore;
  engine: OfflineEngine;
  /** The next add() fails as a full or lost phone storage would. */
  crashNext: boolean;
}

interface World {
  server: FakeServer;
  clock: ReturnType<typeof fixedClock>;
  mode: NetMode;
  phones: Phone[];
  /** Sales whose add() resolved: they must reach the server exactly once. */
  committed: Map<string, { sale: OfflineSale; phone: number }>;
  /** Sales whose add() rejected: they must never reach the server. */
  failed: Set<string>;
  keys: number;
}

function uploaderFor(world: World, phone: () => Phone): Uploader {
  return async (sale) => {
    const p = phone();
    const session = { shopId: p.shopId, userId: p.userId };
    switch (world.mode) {
      case 'offline':
        return { kind: 'network' };
      case 'error_5xx':
        return { kind: 'server_error' };
      case 'rate_limited':
        return { kind: 'rate_limited', retryAfterMs: 1_000 };
      case 'drop_after_save':
        // The server saved it; the answer was lost on the way back.
        world.server.accept(session, toUpload(sale));
        return { kind: 'network' };
      case 'online':
        return world.server.accept(session, toUpload(sale));
    }
  };
}

function crashable(store: OutboxStore, phone: () => Phone): OutboxStore {
  return {
    ...store,
    async add(sale) {
      const p = phone();
      if (p.crashNext) {
        p.crashNext = false;
        throw new OfflineStorageError('phone_storage_full');
      }
      return store.add(sale);
    },
  };
}

function engineFor(world: World, index: number, store: OutboxStore): OfflineEngine {
  const p = () => world.phones[index] ?? fail(`phone ${index}`);
  return createOfflineEngine({
    store,
    upload: uploaderFor(world, p),
    lock: freeLock,
    clock: world.clock,
    timers: heldTimers,
    random: () => 0.5,
    lockName: `smartapp-outbox:${index}`,
  });
}

function fail(what: string): never {
  throw new Error(`missing ${what}`);
}

async function newWorld(): Promise<World> {
  const clock = fixedClock(START);
  const world: World = {
    server: new FakeServer(),
    clock,
    mode: 'offline',
    phones: [],
    committed: new Map(),
    failed: new Set(),
    keys: 0,
  };
  const shops = await Promise.all([
    shopAndLines('kanto-smash', START),
    shopAndLines('tala-apparel', START),
  ]);
  shops.forEach(({ shop, lines }, index) => {
    const raw = memoryOutboxStore(() => clock.now());
    const store = crashable(raw, () => world.phones[index] ?? fail('phone'));
    const snapshots = memorySnapshotStore();
    const phone: Phone = {
      shopId: shop.storefront.slug,
      userId: `user-${index}`,
      deviceId: `${DEVICE.deviceId.slice(0, -1)}${index}`,
      shop,
      lines,
      store,
      snapshots,
      engine: engineFor(world, index, store),
      crashNext: false,
    };
    world.phones.push(phone);
  });
  for (const p of world.phones) await armPack(world, p);
  return world;
}

async function armPack(world: World, p: Phone) {
  const pack = packFor(p.shop, world.clock.now());
  await p.snapshots.writePack({
    ...pack,
    members: MEMBERS.map((id, i) => ({ id, name: `Member ${i + 1}`, code: `M-${i + 1}` })),
  });
  await p.snapshots.writeIdentity({ ...DEVICE, deviceId: p.deviceId, label: p.deviceId.slice(-1) });
}

const keyOf = (world: World) => {
  world.keys += 1;
  return `33333333-3333-4333-8333-${String(world.keys).padStart(12, '0')}`;
};

async function unsentOf(store: OutboxStore) {
  return store.list(['queued', 'sending']);
}

// ---------- Commands (10.6.2) ----------

type Cmd = fc.AsyncCommand<object, World>;

const sell = (phone: number, line: number, qty: number, member: number | null): Cmd => ({
  check: () => true,
  async run(_m, w) {
    const p = w.phones[phone] ?? fail('phone');
    const chosen = p.lines[line % p.lines.length] ?? fail('line');
    const payload = walkIn([{ ...chosen, qty }]);
    const clientKey = keyOf(w);
    const customer: OwnerOrderCustomer =
      member === null ? payload.customer : { kind: 'member', memberId: MEMBERS[member] ?? '' };
    const withMember = { ...payload, customer };
    try {
      const saved = await saveOfflineSale(
        { store: p.store, snapshots: p.snapshots, clock: w.clock, hash: nodeHasher },
        { clientKey, userId: p.userId, payload: withMember },
      );
      if (saved.ok) {
        w.committed.set(clientKey, { sale: saved.sale, phone });
        p.engine.kick();
      }
    } catch (error) {
      expect(error).toBeInstanceOf(OfflineStorageError);
      w.failed.add(clientKey);
      expect(await p.store.get(clientKey)).toBeNull();
    }
  },
  toString: () => `Sell(phone ${phone}, line ${line}, x${qty}, member ${member})`,
});

const setMode = (mode: NetMode): Cmd => ({
  check: () => true,
  async run(_m, w) {
    w.mode = mode;
  },
  toString: () => `Net(${mode})`,
});

const reload = (phone: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    const p = w.phones[phone] ?? fail('phone');
    p.engine.stop();
    // The tab is closed mid-send: a sale left 'sending' is sent again with the same key.
    p.engine = engineFor(w, phone, p.store);
  },
  toString: () => `Reload(phone ${phone})`,
});

const crashMidWrite = (phone: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    (w.phones[phone] ?? fail('phone')).crashNext = true;
  },
  toString: () => `CrashMidWrite(phone ${phone})`,
});

const runSync = (phone: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    await (w.phones[phone] ?? fail('phone')).engine.runOnce();
  },
  toString: () => `RunSync(phone ${phone})`,
});

const duplicateSend = (phone: number, pick: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    if (w.mode !== 'online') return;
    const p = w.phones[phone] ?? fail('phone');
    const all = await p.store.list();
    const sale = all[pick % Math.max(1, all.length)];
    if (!sale) return;
    // A stale second tab with no Web Locks sends the same record again.
    const outcome = w.server.accept({ shopId: p.shopId, userId: p.userId }, toUpload(sale));
    expect(outcome.kind).toBe('ok');
  },
  toString: () => `DuplicateSend(phone ${phone}, #${pick})`,
});

const crossShopSend = (pick: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    const [a, b] = w.phones;
    if (!a || !b) return;
    const all = await a.store.list();
    const sale = all[pick % Math.max(1, all.length)];
    if (!sale) return;
    const before = w.server.orders.length;
    // Shop A's record forced through shop B's login: Not found, nothing saved.
    const outcome = w.server.accept({ shopId: b.shopId, userId: b.userId }, toUpload(sale));
    expect(outcome).toEqual({ kind: 'refused', code: 'not_found' });
    expect(w.server.orders.length).toBe(before);
  },
  toString: () => `CrossShopSend(#${pick})`,
});

const advanceClock = (ms: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    w.clock.advance(ms);
  },
  toString: () => `AdvanceClock(${Math.round(ms / 60_000)} min)`,
});

const refreshPack = (phone: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    if (w.mode !== 'online') return;
    await armPack(w, w.phones[phone] ?? fail('phone'));
  },
  toString: () => `RefreshPack(phone ${phone})`,
});

/** Log out is refused while anything is unsent: every committed sale the server lacks is still on the phone. */
const logoutCheck = (phone: number): Cmd => ({
  check: () => true,
  async run(_m, w) {
    const p = w.phones[phone] ?? fail('phone');
    const onPhone = new Set((await unsentOf(p.store)).map((s) => s.clientKey));
    for (const [clientKey, c] of w.committed) {
      if (c.phone !== phone) continue;
      const onServer = w.server.orders.some((o) => o.clientKey === clientKey);
      if (!onServer) expect(onPhone.has(clientKey)).toBe(true);
    }
  },
  toString: () => `LogoutCheck(phone ${phone})`,
});

const phoneArb = fc.integer({ min: 0, max: 1 });
const commands = [
  fc
    .tuple(
      phoneArb,
      fc.nat({ max: 20 }),
      fc.integer({ min: 1, max: 4 }),
      fc.option(fc.integer({ min: 0, max: 2 }), { nil: null }),
    )
    .map(([p, l, q, m]) => sell(p, l, q, m)),
  fc
    .constantFrom<NetMode>('online', 'offline', 'drop_after_save', 'error_5xx', 'rate_limited')
    .map(setMode),
  phoneArb.map(reload),
  phoneArb.map(crashMidWrite),
  phoneArb.map(runSync),
  fc.tuple(phoneArb, fc.nat({ max: 30 })).map(([p, n]) => duplicateSend(p, n)),
  fc.nat({ max: 30 }).map(crossShopSend),
  // Up to 26 hours, so sequences cross midnight and the pack's 3-day window.
  fc.integer({ min: 60_000, max: 26 * HOUR }).map(advanceClock),
  phoneArb.map(refreshPack),
  phoneArb.map(logoutCheck),
];

async function drain(w: World) {
  w.mode = 'online';
  for (let round = 0; round < 40; round++) {
    let left = 0;
    for (const p of w.phones) {
      await p.engine.runOnce();
      left += (await unsentOf(p.store)).length;
    }
    if (left === 0) return;
    // Past any backoff (5 minutes at most).
    w.clock.advance(10 * 60_000);
  }
  throw new Error('outbox did not drain');
}

async function checkInvariants(w: World) {
  const { server } = w;
  // Exactly once and none lost.
  for (const [clientKey, { sale, phone }] of w.committed) {
    const matches = server.orders.filter((o) => o.clientKey === clientKey);
    expect(matches, `orders for ${clientKey}`).toHaveLength(1);
    const order = matches[0] ?? fail('order');
    const p = w.phones[phone] ?? fail('phone');
    const onPhone = await p.store.get(clientKey);
    expect(onPhone?.state).toBe('sent');
    expect(onPhone?.result?.orderId).toBe(order.id);
    expect(onPhone?.result?.orderNo).toBe(order.orderNo);
    // Money adds up, in whole centavos, and the order total is the phone's total.
    for (const n of [order.subtotal, order.discount, order.total])
      expect(Number.isInteger(n)).toBe(true);
    expect(order.subtotal - order.discount).toBe(order.total);
    expect(order.total).toBe(sale.totals.total);
    // No cross-shop: the order belongs to the shop the phone was armed for.
    expect(order.shopId).toBe(p.shopId);
    expect(order.deviceId).toBe(p.deviceId);
  }
  for (const clientKey of w.failed) {
    expect(server.orders.some((o) => o.clientKey === clientKey)).toBe(false);
  }
  expect(server.orders).toHaveLength(w.committed.size);
  // Numbers: per shop and day, 1..N with no gaps or repeats.
  const byDay = new Map<string, number[]>();
  for (const o of server.orders) {
    const k = `${o.shopId}:${o.day}`;
    byDay.set(k, [...(byDay.get(k) ?? []), o.orderNo]);
  }
  for (const nos of byDay.values()) {
    expect([...nos].sort((a, b) => a - b)).toEqual(nos.map((_, i) => i + 1));
  }
  // Stamps once: one per order at most, and per member one per day with a sale.
  const perOrder = new Map<string, number>();
  for (const s of server.stamps) perOrder.set(s.orderId, (perOrder.get(s.orderId) ?? 0) + 1);
  for (const n of perOrder.values()) expect(n).toBe(1);
  for (const p of w.phones) {
    for (const memberId of MEMBERS) {
      const days = new Set(
        [...w.committed.values()]
          .map(({ sale }) => sale)
          .filter((sale) => sale.shopId === p.shopId)
          .filter(
            (sale) =>
              sale.payload.customer.kind === 'member' &&
              sale.payload.customer.memberId === memberId,
          )
          .map((sale) => manilaDate(sale.createdAt)),
      );
      const earned = server.stamps.filter((s) => s.shopId === p.shopId && s.memberId === memberId);
      expect(earned).toHaveLength(days.size);
    }
  }
}

describe('offline engine invariants (T181, fast level)', () => {
  it('keeps every saved sale exactly once, whatever the phones and the network do', async () => {
    await fc.assert(
      fc.asyncProperty(fc.commands(commands, { maxCommands: 40 }), async (cmds) => {
        const world = await newWorld();
        try {
          await fc.asyncModelRun(() => ({ model: {}, real: world }), cmds);
          await drain(world);
          await checkInvariants(world);
        } finally {
          for (const p of world.phones) p.engine.stop();
        }
      }),
      { numRuns: Number(process.env.OFFLINE_PROPERTY_RUNS ?? 100) },
    );
  }, 120_000);
});
