// U1 to U5, U9 and U14 on the web stores, with fake-indexeddb standing in for the browser (T176).
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfflineSale } from '@smartapp/core';
import {
  OfflineDuplicateError,
  OfflineStorageError,
  buildOfflineSale,
  openOfflineStores,
  type OfflineDbHandle,
} from '../src/offline';
import { DEVICE, key, nodeHasher, packFor, shopAndLines, walkIn } from './offline-helpers';
import { mnl } from './helpers';

const OPEN = new Date(mnl('2026-10-26 12:00'));
let dbCount = 0;
const handles: OfflineDbHandle[] = [];
const fresh = (name = `t-${++dbCount}`) => {
  const h = openOfflineStores(name);
  handles.push(h);
  return { h, name };
};
afterEach(() => {
  vi.restoreAllMocks();
  for (const h of handles.splice(0)) h.close();
});

async function sale(seq: number, at = OPEN): Promise<OfflineSale> {
  const { shop, lines } = await shopAndLines('kanto-smash', OPEN);
  const built = await buildOfflineSale(
    packFor(shop, OPEN),
    DEVICE,
    {
      clientKey: key(),
      userId: 'u1',
      seq,
      createdAt: at,
      serverOffsetMs: 0,
      payload: walkIn(lines),
    },
    nodeHasher,
  );
  if (!built.ok) throw new Error(built.problem);
  return built.sale;
}

describe('IndexedDB outbox', () => {
  it('U1: add resolves after the write is committed; a failed add leaves no second record', async () => {
    const { h, name } = fresh();
    const s = await sale(1);
    await h.outbox.add(s);
    // Another connection (another tab, or the app after a reload) already sees it.
    const other = openOfflineStores(name);
    handles.push(other);
    expect((await other.outbox.get(s.clientKey))?.clientKey).toBe(s.clientKey);
    await expect(h.outbox.add({ ...s, seq: 99 })).rejects.toBeInstanceOf(OfflineDuplicateError);
    const all = await other.outbox.list();
    expect(all).toHaveLength(1);
    expect(all[0]?.seq).toBe(1);
  });

  it('U2: a record that fails its schema moves to quarantine with its raw value; the others still list', async () => {
    const { h, name } = fresh();
    const good = await sale(1);
    await h.outbox.add(good);
    const raw = await openDB(name);
    await raw.put('sales', { clientKey: 'broken', v: 1, seq: 2, state: 'queued' });
    raw.close();
    const pending = await h.outbox.pending(10);
    expect(pending.map((s) => s.clientKey)).toEqual([good.clientKey]);
    const q = await h.outbox.quarantine();
    expect(q).toHaveLength(1);
    expect(q[0]?.raw).toMatchObject({ clientKey: 'broken' });
    expect((await h.outbox.counts()).quarantined).toBe(1);
  });

  it('U3: pending is oldest first by (createdAt, seq); nextSeq never repeats across a reopen', async () => {
    const { h, name } = fresh();
    const later = await sale(3, new Date(OPEN.getTime() + 60_000));
    const first = await sale(2, OPEN);
    const sameTimeLowerSeq = await sale(1, OPEN);
    for (const s of [later, first, sameTimeLowerSeq]) await h.outbox.add(s);
    expect((await h.outbox.pending(10)).map((s) => s.seq)).toEqual([1, 2, 3]);
    expect(await h.outbox.nextSeq()).toBe(1);
    expect(await h.outbox.nextSeq()).toBe(2);
    h.close();
    const again = openOfflineStores(name);
    handles.push(again);
    expect(await again.outbox.nextSeq()).toBe(3);
  });

  it('U4: a full phone is phone_storage_full and nothing is saved', async () => {
    const { h } = fresh();
    const s = await sale(1);
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const err = await h.outbox.add(s).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OfflineStorageError);
    expect(err instanceof OfflineStorageError && err.code).toBe('phone_storage_full');
    expect(await h.outbox.list()).toHaveLength(0);
  });

  it('U5: a lost connection reopens once and goes on; twice in a row is phone_storage_lost', async () => {
    const { h } = fresh();
    await h.outbox.nextSeq();
    const lost = () => {
      throw new DOMException('Connection to Indexed Database server lost', 'UnknownError');
    };
    const spy = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementationOnce(lost);
    expect(await h.outbox.nextSeq()).toBe(2);
    spy.mockImplementationOnce(lost).mockImplementationOnce(lost);
    const err = await h.outbox.nextSeq().catch((e: unknown) => e);
    expect(err instanceof OfflineStorageError && err.code).toBe('phone_storage_lost');
    spy.mockRestore();
    expect(await h.outbox.nextSeq()).toBe(3);
  });

  it('U9: v1 records written earlier are read; an unknown version is quarantined, never sent', async () => {
    const { h, name } = fresh();
    const v1 = await sale(1);
    await h.outbox.counts(); // opens (creates) the database the way the app does
    const raw = await openDB(name, 1);
    await raw.put('sales', JSON.parse(JSON.stringify(v1)));
    await raw.put('sales', { ...JSON.parse(JSON.stringify(await sale(2))), v: 9 });
    raw.close();
    const pending = await h.outbox.pending(10);
    expect(pending.map((s) => s.clientKey)).toEqual([v1.clientKey]);
    expect((await h.outbox.quarantine())[0]?.error).toContain('unknown version 9');
  });

  it('U14: pruning drops only sent sales older than the keep time, never unsent ones', async () => {
    const { h } = fresh();
    const old = new Date(OPEN.getTime() - 10 * 86_400_000).toISOString();
    const states = ['queued', 'sending', 'needs_check', 'sent', 'sent'] as const;
    const saved: OfflineSale[] = [];
    for (const [i, state] of states.entries()) {
      const s = await sale(i + 1, new Date(OPEN.getTime() - 10 * 86_400_000));
      await h.outbox.add(s);
      await h.outbox.update(s.clientKey, {
        state,
        sentAt: state === 'sent' && i === 3 ? old : state === 'sent' ? OPEN.toISOString() : null,
      });
      saved.push(s);
    }
    const before = new Date(OPEN.getTime() - 7 * 86_400_000).toISOString();
    expect(await h.outbox.pruneSent(before)).toBe(1);
    const left = (await h.outbox.list()).map((s) => s.state);
    expect(left).toEqual(['queued', 'sending', 'needs_check', 'sent']);
    const exported: unknown = JSON.parse(await h.outbox.exportAll());
    expect(exported).toMatchObject({ sales: expect.any(Array) });
  });

  it('keeps the pack, the login copy and the device identity, and checks them when read', async () => {
    const { h, name } = fresh();
    const { shop } = await shopAndLines('kanto-smash', OPEN);
    const pack = packFor(shop, OPEN);
    await h.snapshots.writePack(pack);
    await h.snapshots.writeIdentity(DEVICE);
    await h.snapshots.writeSession({
      userId: 'u1',
      shopId: 's1',
      slug: 'kanto-smash',
      role: 'owner',
      shopName: 'Kanto Smash',
      savedAt: OPEN.toISOString(),
    });
    expect((await h.snapshots.readPack())?.packId).toBe('p1');
    expect(await h.snapshots.readIdentity()).toEqual(DEVICE);
    await h.snapshots.writeSession(null);
    expect(await h.snapshots.readSession()).toBeNull();
    const raw = await openDB(name, 1);
    await raw.put('meta', { packId: 'half' }, 'pack');
    raw.close();
    expect(await h.snapshots.readPack()).toBeNull();
  });
});
