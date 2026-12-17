// T181 full-stack invariant tests (blueprint 10.6.2, level 2): random sequences of phone actions with the real
// engine, real phone databases (fake-indexeddb) and the real API on the local database. Every push runs a few
// (OFFLINE_PROPERTY_RUNS, 8 by default); the nightly job runs 300. A failure prints the seed and the shrunk
// steps; replay with OFFLINE_PROPERTY_SEED and OFFLINE_PROPERTY_PATH.
import fc from 'fast-check';
import { toUpload } from '@smartapp/data/offline';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { OfflineStorageError } from '@smartapp/data/offline';
import {
  ago,
  checkNumbersAndKeys,
  HOUR,
  ScenarioWorld,
  type FaultMode,
  type ScenarioShop,
  type SimPhone,
} from './runner.js';

const RUNS = Number(process.env['OFFLINE_PROPERTY_RUNS'] ?? 8);
const SEED = process.env['OFFLINE_PROPERTY_SEED'];
const PATH = process.env['OFFLINE_PROPERTY_PATH'];

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

interface Run {
  shops: ScenarioShop[];
  members: Map<string, string>;
  /** Phones 0 and 1 sell for shop 0; phone 2 for shop 1. */
  phones: SimPhone[];
  committed: Map<string, { phone: number; total: number; memberId: string | null; day: string }>;
  failed: Set<string>;
}

const manilaDay = (d: Date | string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(d));

type Cmd = fc.AsyncCommand<object, Run>;
const phoneOf = (r: Run, i: number) => r.phones[i] ?? Promise.reject(new Error(`phone ${i}`));

const sell = (i: number, qty: number, withMember: boolean): Cmd => ({
  check: () => true,
  async run(_m, r) {
    const p = await phoneOf(r, i);
    const memberId = withMember ? (r.members.get(p.shop.shopId) ?? null) : null;
    const key = crypto.randomUUID();
    const lines = [
      { itemId: p.shop.itemId, variantId: p.shop.variantId, optionIds: [], qty, note: '' },
    ];
    try {
      const saved = await p.trySell(
        memberId ? { lines, customer: { kind: 'member', memberId } } : { lines },
        key,
      );
      if (saved.ok) {
        r.committed.set(key, {
          phone: i,
          total: saved.sale.totals.total,
          memberId,
          day: manilaDay(saved.sale.createdAt),
        });
        await p.engine.runOnce();
      }
    } catch (error) {
      expect(error).toBeInstanceOf(OfflineStorageError);
      r.failed.add(key);
    }
  },
  toString: () => `Sell(phone ${i}, x${qty}${withMember ? ', member' : ''})`,
});

const net = (i: number, mode: FaultMode): Cmd => ({
  check: () => true,
  async run(_m, r) {
    (await phoneOf(r, i)).fault = mode;
  },
  toString: () => `Net(phone ${i}, ${mode})`,
});

const reload = (i: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    (await phoneOf(r, i)).reload();
  },
  toString: () => `Reload(phone ${i})`,
});

const crash = (i: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    (await phoneOf(r, i)).crashNext = true;
  },
  toString: () => `CrashMidWrite(phone ${i})`,
});

const sync = (i: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    await (await phoneOf(r, i)).engine.runOnce();
  },
  toString: () => `RunSync(phone ${i})`,
});

const duplicate = (i: number, pick: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    const p = await phoneOf(r, i);
    const all = await p.all();
    const sale = all[pick % Math.max(1, all.length)];
    if (!sale) return;
    // A stale tab sends the same record straight to the server.
    await p.agent.post('/owner/orders/offline').send(toUpload(sale)).expect(200);
  },
  toString: () => `DuplicateSend(phone ${i}, #${pick})`,
});

const crossShop = (pick: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    const [a, , c] = r.phones;
    if (!a || !c) return;
    const sale = (await a.all())[pick % 50];
    if (!sale) return;
    await c.agent.post('/owner/orders/offline').send(toUpload(sale)).expect(404);
  },
  toString: () => `CrossShopSend(#${pick})`,
});

const advance = (i: number, minutes: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    const p = await phoneOf(r, i);
    // Never past the real now: a phone ahead of the server is a different test (A15).
    const next = Math.min(p.clock.now().getTime() + minutes * 60_000, Date.now() - 60_000);
    p.clock.set(new Date(next));
  },
  toString: () => `AdvanceClock(phone ${i}, ${minutes} min)`,
});

const changePrice = (cents: number): Cmd => ({
  check: () => true,
  async run(_m, r) {
    const shop = r.shops[0];
    if (!shop) return;
    await world.asAdmin(sql`
      update public.item_variants set price_override = ${cents} where id = ${shop.variantId}::uuid`);
  },
  toString: () => `ChangePrice(${cents})`,
});

const phoneArb = fc.integer({ min: 0, max: 2 });
const commands = [
  fc
    .tuple(phoneArb, fc.integer({ min: 1, max: 3 }), fc.boolean())
    .map(([i, q, m]) => sell(i, q, m)),
  fc
    .tuple(
      phoneArb,
      fc.constantFrom<FaultMode>(
        'online',
        'offline',
        'timeout',
        'drop_after_save',
        'error_5xx',
        'rate_limited',
      ),
    )
    .map(([i, m]) => net(i, m)),
  phoneArb.map(reload),
  phoneArb.map(crash),
  phoneArb.map(sync),
  fc.tuple(phoneArb, fc.nat({ max: 20 })).map(([i, n]) => duplicate(i, n)),
  fc.nat({ max: 20 }).map(crossShop),
  // Up to 10 hours a step, so a run crosses midnight now and then.
  fc.tuple(phoneArb, fc.integer({ min: 1, max: 600 })).map(([i, m]) => advance(i, m)),
  fc.integer({ min: 100, max: 30_000 }).map(changePrice),
];

async function newRun(): Promise<Run> {
  const shops = [
    await world.shop('prop-food'),
    await world.shop('prop-retail', { kind: 'retail' }),
  ];
  const members = new Map<string, string>();
  for (const s of shops) members.set(s.shopId, await world.member(s));
  // Phones start a day and a half back, so the clock can move forward through midnight.
  const start = ago(36 * HOUR);
  const phones: SimPhone[] = [];
  for (const shop of [shops[0], shops[0], shops[1]]) {
    if (!shop) throw new Error('no shop');
    const p = await world.phone(shop, start);
    await p.arm(`P${phones.length}`, start);
    p.fault = 'offline';
    phones.push(p);
  }
  return { shops, members, phones, committed: new Map(), failed: new Set() };
}

async function checkInvariants(r: Run) {
  for (const [shopIndex, shop] of r.shops.entries()) {
    const rows = await world.orders(shop.shopId);
    const mine = [...r.committed.entries()].filter(([, c]) => {
      const p = r.phones[c.phone];
      return p?.shop.shopId === shop.shopId;
    });
    // Exactly once, none lost, no stranger: the shop's orders are exactly its phones' saved sales.
    expect(rows.map((o) => o.client_key).sort(), `shop ${shopIndex} keys`).toEqual(
      mine.map(([k]) => k).sort(),
    );
    for (const k of r.failed) expect(rows.some((o) => o.client_key === k)).toBe(false);
    const numbers = checkNumbersAndKeys(rows);
    expect(numbers.duplicateKeys).toBe(0);
    expect(numbers.days.every((d) => d.gapFree)).toBe(true);
    const byKey = new Map(rows.map((o) => [o.client_key, o]));
    for (const [key, c] of mine) {
      const o = byKey.get(key);
      const p = r.phones[c.phone];
      // Money adds up in whole centavos; the order total is the phone's.
      expect(o?.total).toBe(c.total);
      expect((o?.subtotal ?? 0) - (o?.discount ?? 0)).toBe(o?.total);
      expect(o?.device_id).toBe(p?.deviceId);
      const onPhone = await p?.db.outbox.get(key);
      expect(onPhone?.state).toBe('sent');
      expect(onPhone?.result?.orderId).toBe(o?.id);
    }
    // Stamps once: one per member per day that had a member sale (1-a-day card).
    const memberId = r.members.get(shop.shopId);
    if (memberId) {
      const days = new Set(mine.filter(([, c]) => c.memberId).map(([, c]) => c.day));
      expect(await world.earned(memberId)).toBe(days.size);
    }
  }
}

it(
  `offline invariants hold over ${RUNS} random runs on the real API`,
  { timeout: 3_600_000 },
  async () => {
    await fc.assert(
      fc.asyncProperty(fc.commands(commands, { maxCommands: 25 }), async (cmds) => {
        const run = await newRun();
        await fc.asyncModelRun(() => ({ model: {}, real: run }), cmds);
        for (const p of run.phones) await p.drain();
        await checkInvariants(run);
      }),
      {
        numRuns: RUNS,
        ...(SEED ? { seed: Number(SEED) } : {}),
        ...(PATH ? { path: PATH } : {}),
      },
    );
  },
);
