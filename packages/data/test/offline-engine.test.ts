// U6, U7, U8, U11, U13 and the save path of the offline engine, on the in-memory stores (T176).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfflineSale, OfflineUploadAnswer } from '@smartapp/core';
import {
  UPLOAD_DEADLINE_MS,
  armingChecks,
  canArm,
  createOfflineEngine,
  memoryOutboxStore,
  memorySnapshotStore,
  saveOfflineSale,
  sessionWithCopy,
  type SenderLock,
  type Timers,
  type UploadOutcome,
  type Uploader,
} from '../src/offline';
import {
  DEVICE,
  fixedClock,
  key,
  nodeHasher,
  packFor,
  shopAndLines,
  walkIn,
} from './offline-helpers';
import { mnl } from './helpers';

const OPEN = new Date(mnl('2026-10-26 12:00'));
const realTimers: Timers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h),
};
const freeLock: SenderLock = { runExclusive: (_n, fn) => fn() };

afterEach(() => {
  vi.useRealTimers();
});

async function setup(
  count: number,
  upload: Uploader,
  opts: { lock?: SenderLock; timers?: Timers } = {},
) {
  const { shop, lines } = await shopAndLines('kanto-smash', OPEN);
  const clock = fixedClock(OPEN);
  const store = memoryOutboxStore(clock.now);
  const snapshots = memorySnapshotStore();
  await snapshots.writePack(packFor(shop, OPEN));
  await snapshots.writeIdentity(DEVICE);
  const sales: OfflineSale[] = [];
  for (let i = 0; i < count; i++) {
    clock.advance(1000);
    const saved = await saveOfflineSale(
      { store, snapshots, clock, hash: nodeHasher },
      { clientKey: key(), userId: 'u1', payload: walkIn(lines) },
    );
    if (!saved.ok) throw new Error(saved.problem);
    sales.push(saved.sale);
  }
  const engine = createOfflineEngine({
    store,
    upload,
    lock: opts.lock ?? freeLock,
    clock,
    timers: opts.timers ?? realTimers,
    lockName: 'smartapp-outbox:kanto-smash:u1',
    random: () => 0.5,
  });
  return { store, snapshots, clock, engine, sales, lines };
}

const answer = (sale: OfflineSale, n: number): OfflineUploadAnswer => ({
  orderId: `order-${sale.clientKey}`,
  orderNo: n,
  token: `token-${n}-xxxxxxxx`,
  flags: [],
  replayed: false,
});

/** An uploader that answers each sale in turn from a script; records which keys it saw. */
function scripted(script: (UploadOutcome['kind'] | 'never')[]) {
  const seen: string[] = [];
  let i = 0;
  const upload: Uploader = (sale, signal) => {
    seen.push(sale.clientKey);
    const step = script[Math.min(i, script.length - 1)] ?? 'ok';
    i += 1;
    if (step === 'never')
      return new Promise<UploadOutcome>((resolve) =>
        signal.addEventListener('abort', () => resolve({ kind: 'network' })),
      );
    if (step === 'ok') return Promise.resolve({ kind: 'ok', answer: answer(sale, i) });
    if (step === 'refused') return Promise.resolve({ kind: 'refused', code: 'invalid_input' });
    if (step === 'rate_limited')
      return Promise.resolve({ kind: 'rate_limited', retryAfterMs: 30_000 });
    return Promise.resolve({ kind: step });
  };
  return { upload, seen };
}

describe('saving a sale', () => {
  it('is saved first with the next number and label, and a double tap never saves twice', async () => {
    const { upload } = scripted(['ok']);
    const { store, snapshots, clock, sales, lines } = await setup(2, upload);
    expect(sales.map((s) => [s.seq, s.label, s.state])).toEqual([
      [1, 'A-1', 'queued'],
      [2, 'A-2', 'queued'],
    ]);
    const again = await saveOfflineSale(
      { store, snapshots, clock, hash: nodeHasher },
      { clientKey: sales[0]?.clientKey ?? '', userId: 'u1', payload: walkIn(lines) },
    );
    expect(again.ok && again.sale.seq).toBe(1);
    expect(await store.list()).toHaveLength(2);
  });

  it('stops at the hourly cap and on a phone that is not armed', async () => {
    const { upload } = scripted(['ok']);
    const { store, snapshots, clock, lines } = await setup(0, upload);
    const { shop } = await shopAndLines('kanto-smash', OPEN);
    await snapshots.writePack({ ...packFor(shop, OPEN), caps: { saleMax: 500_000, hourMax: 2 } });
    const deps = { store, snapshots, clock, hash: nodeHasher };
    const sell = () =>
      saveOfflineSale(deps, { clientKey: key(), userId: 'u1', payload: walkIn(lines) });
    expect((await sell()).ok).toBe(true);
    expect((await sell()).ok).toBe(true);
    expect(await sell()).toEqual({ ok: false, problem: 'over_hour_cap' });
    clock.advance(60 * 60 * 1000);
    expect((await sell()).ok).toBe(true);
    await snapshots.writeIdentity(null);
    expect(await sell()).toEqual({ ok: false, problem: 'not_armed' });
  });
});

describe('sender (U6)', () => {
  it('sends oldest first and marks each sent with its order', async () => {
    const { upload, seen } = scripted(['ok']);
    const { engine, store, sales } = await setup(3, upload);
    const report = await engine.runOnce();
    expect(report).toMatchObject({ ran: true, sent: 3, refused: 0, stoppedBy: null });
    expect(seen).toEqual(sales.map((s) => s.clientKey));
    const after = await store.list();
    expect(after.every((s) => s.state === 'sent' && s.result !== null && s.sentAt !== null)).toBe(
      true,
    );
    engine.stop();
  });

  it('a network error stops the run; the sale waits with a backoff and attempts unchanged', async () => {
    const { upload, seen } = scripted(['ok', 'network']);
    const { engine, store, sales } = await setup(3, upload);
    const report = await engine.runOnce();
    expect(report).toMatchObject({ sent: 1, stoppedBy: 'network' });
    expect(seen).toHaveLength(2);
    const second = await store.get(sales[1]?.clientKey ?? '');
    expect(second).toMatchObject({ state: 'queued', attempts: 0, lastError: 'offline' });
    expect(second?.nextTryAt).not.toBeNull();
    expect((await store.get(sales[2]?.clientKey ?? ''))?.state).toBe('queued');
    engine.stop();
  });

  it('a refusal moves only that sale to needs_check and the run goes on; Try again queues it', async () => {
    const { upload } = scripted(['refused', 'ok']);
    const { engine, store, sales } = await setup(3, upload);
    const report = await engine.runOnce();
    expect(report).toMatchObject({ sent: 2, refused: 1 });
    const first = await store.get(sales[0]?.clientKey ?? '');
    expect(first).toMatchObject({ state: 'needs_check', attempts: 1, lastError: 'invalid_input' });
    await engine.retry(sales[0]?.clientKey ?? '');
    expect((await store.get(sales[0]?.clientKey ?? ''))?.state).toBe('queued');
    engine.stop();
  });

  it('a 401 keeps the whole queue and says signed out', async () => {
    const { upload } = scripted(['signed_out']);
    const { engine, store } = await setup(2, upload);
    const events: string[] = [];
    engine.subscribe((e) => events.push(e.type));
    const report = await engine.runOnce();
    expect(report.stoppedBy).toBe('signed_out');
    expect(events).toContain('signed_out');
    expect((await store.list()).map((s) => s.state)).toEqual(['queued', 'queued']);
    engine.stop();
  });

  it("a 429 waits for the server's Retry-After", async () => {
    const { upload } = scripted(['rate_limited']);
    const { engine, store, clock, sales } = await setup(1, upload);
    await engine.runOnce();
    const s = await store.get(sales[0]?.clientKey ?? '');
    expect(s?.lastError).toBe('rate_limited');
    expect(new Date(s?.nextTryAt ?? 0).getTime() - clock.now().getTime()).toBe(30_000);
    // Until then the run doesn't send it.
    const again = await engine.runOnce();
    expect(again.sent).toBe(0);
    engine.stop();
  });

  it('a sale left "sending" by a closed app is sent again with the same key', async () => {
    const { upload, seen } = scripted(['ok']);
    const { engine, store, sales } = await setup(1, upload);
    await store.update(sales[0]?.clientKey ?? '', { state: 'sending' });
    await engine.runOnce();
    expect(seen).toEqual([sales[0]?.clientKey]);
    expect((await store.get(sales[0]?.clientKey ?? ''))?.state).toBe('sent');
    engine.stop();
  });
});

describe('deadline (U7)', () => {
  it('an upload that never answers is cut at 8 s and waits as offline', async () => {
    vi.useFakeTimers();
    const timers: Timers = {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h),
    };
    const { upload } = scripted(['never']);
    const { engine, store, sales } = await setup(1, upload, { timers });
    const run = engine.runOnce();
    await vi.advanceTimersByTimeAsync(UPLOAD_DEADLINE_MS - 1);
    expect((await store.get(sales[0]?.clientKey ?? ''))?.state).toBe('sending');
    await vi.advanceTimersByTimeAsync(1);
    const report = await run;
    expect(report.stoppedBy).toBe('timeout');
    expect(await store.get(sales[0]?.clientKey ?? '')).toMatchObject({
      state: 'queued',
      attempts: 0,
    });
    engine.stop();
  });
});

describe('one sender (U8)', () => {
  it('two engines on one outbox with one lock: only one sends each sale', async () => {
    let held = false;
    const lock: SenderLock = {
      async runExclusive(_name, fn) {
        if (held) return 'busy';
        held = true;
        try {
          return await fn();
        } finally {
          held = false;
        }
      },
    };
    const sent: string[] = [];
    const slow: Uploader = async (sale) => {
      sent.push(sale.clientKey);
      await new Promise((r) => setTimeout(r, 5));
      return { kind: 'ok', answer: answer(sale, sent.length) };
    };
    const a = await setup(4, slow, { lock });
    const b = createOfflineEngine({
      store: a.store,
      upload: slow,
      lock,
      clock: a.clock,
      timers: realTimers,
      lockName: 'smartapp-outbox:kanto-smash:u1',
    });
    const [ra, rb] = await Promise.all([a.engine.runOnce(), b.runOnce()]);
    expect([ra.ran, rb.ran].filter(Boolean)).toHaveLength(1);
    expect(sent).toHaveLength(4);
    expect(new Set(sent).size).toBe(4);
    a.engine.stop();
    b.stop();
  });
});

describe('login copy (U11)', () => {
  const copy = (savedAt: string) => ({
    userId: 'u1',
    shopId: 's1',
    slug: 'kanto-smash',
    role: 'owner',
    shopName: 'Kanto Smash',
    savedAt,
  });
  const classify = (e: unknown) => (e === 'net' ? 'network' : e === 'auth' ? 'auth' : 'other');

  it('is saved on a good check, used on a network failure, and wiped on 401/403', async () => {
    const snapshots = memorySnapshotStore();
    const clock = fixedClock(OPEN);
    const deps = { snapshots, clock };
    const live = await sessionWithCopy(
      deps,
      async () => 'session',
      (_v, at) => copy(at),
      classify,
    );
    expect(live.kind).toBe('live');
    clock.advance(2 * 86_400_000);
    const offline = await sessionWithCopy(
      deps,
      () => Promise.reject('net'),
      (_v, at) => copy(at),
      classify,
    );
    expect(offline).toMatchObject({ kind: 'copy', copy: { slug: 'kanto-smash' } });
    await expect(
      sessionWithCopy(
        deps,
        () => Promise.reject('auth'),
        (_v, at) => copy(at),
        classify,
      ),
    ).rejects.toBe('auth');
    expect(await snapshots.readSession()).toBeNull();
  });

  it('a copy older than the max offline time is not used', async () => {
    const snapshots = memorySnapshotStore();
    const clock = fixedClock(OPEN);
    await snapshots.writeSession(copy(OPEN.toISOString()));
    clock.advance(3 * 86_400_000 + 1);
    await expect(
      sessionWithCopy(
        { snapshots, clock },
        () => Promise.reject('net'),
        (_v, at) => copy(at),
        classify,
      ),
    ).rejects.toBe('net');
  });
});

describe('arming checks (U13)', () => {
  const good = {
    installed: true,
    iosLike: false,
    storageWorks: true,
    persisted: true,
    freeBytes: 500 * 1024 * 1024,
    packSaved: true,
    planPaused: false,
    shopFlagOn: true,
  };
  it('all good arms; each failing fact has its own words', () => {
    expect(canArm(armingChecks(good))).toBe(true);
    const failing: [Partial<typeof good>, string][] = [
      [{ shopFlagOn: false }, 'flag'],
      [{ planPaused: true }, 'plan'],
      [{ installed: false, iosLike: true }, 'installed'],
      [{ storageWorks: false }, 'storage'],
      [{ freeBytes: 1024 }, 'space'],
      [{ packSaved: false }, 'pack'],
    ];
    const seen = new Set<string>();
    for (const [patch, k] of failing) {
      const checks = armingChecks({ ...good, ...patch });
      expect(canArm(checks)).toBe(false);
      const bad = checks.filter((c) => c.state === 'fail');
      expect(bad.map((c) => c.key)).toEqual([k]);
      seen.add(bad[0]?.words ?? '');
    }
    expect(seen.size).toBe(failing.length);
  });
  it('Android not installed and not saved for good only warn', () => {
    const checks = armingChecks({ ...good, installed: false, persisted: false, freeBytes: null });
    expect(canArm(checks)).toBe(true);
    expect(checks.filter((c) => c.state === 'warn').map((c) => c.key)).toEqual([
      'installed',
      'persisted',
      'space',
    ]);
  });
});

// T237: the founder's iPhone kept 3 sales waiting after the Wi-Fi came back.
describe('waking up when the internet is back', () => {
  it('sends at once, without the wait a lost connection left behind', async () => {
    let online = false;
    let n = 0;
    const s = await setup(3, (sale) =>
      Promise.resolve<UploadOutcome>(
        online ? { kind: 'ok', answer: answer(sale, ++n) } : { kind: 'network' },
      ),
    );
    await s.engine.runOnce();
    expect((await s.store.list(['queued']))[0]?.nextTryAt).not.toBeNull();
    online = true;
    // Without waking, the oldest sale still waits.
    expect((await s.engine.runOnce()).sent).toBe(0);
    await s.engine.wake();
    expect((await s.engine.runOnce()).sent).toBe(3);
    s.engine.stop();
  });

  it('keeps a wait the server asked for', async () => {
    const s = await setup(1, () =>
      Promise.resolve<UploadOutcome>({ kind: 'rate_limited', retryAfterMs: 60_000 }),
    );
    await s.engine.runOnce();
    await s.engine.wake();
    expect((await s.store.list(['queued']))[0]?.nextTryAt).not.toBeNull();
    s.engine.stop();
  });
});

describe('a refused sale', () => {
  it('takes no number, so the next sale follows the last one', async () => {
    const s = await setup(1, () => Promise.resolve<UploadOutcome>({ kind: 'network' }));
    const big = s.lines.map((line) => ({ ...line, qty: 99 }));
    const pack = await s.snapshots.readPack();
    if (!pack) throw new Error('no pack');
    await s.snapshots.writePack({ ...pack, caps: { ...pack.caps, saleMax: 100 } });
    const deps = { store: s.store, snapshots: s.snapshots, clock: s.clock, hash: nodeHasher };
    const refused = await saveOfflineSale(deps, {
      clientKey: key(),
      userId: 'u1',
      payload: walkIn(big),
    });
    expect(refused).toEqual({ ok: false, problem: 'over_sale_cap' });
    await s.snapshots.writePack(pack);
    const next = await saveOfflineSale(deps, {
      clientKey: key(),
      userId: 'u1',
      payload: walkIn(s.lines),
    });
    expect(next.ok && next.sale.seq).toBe(2);
    s.engine.stop();
  });
});
