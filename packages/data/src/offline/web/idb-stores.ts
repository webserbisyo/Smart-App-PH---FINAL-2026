// The web outbox and snapshot stores on IndexedDB through `idb` (blueprint 6.3, decision 16A). One database per
// shop and user (`smartapp-offline:<shopId>:<userId>`), so another login on the same phone never sees these
// sales. Writes resolve only after their transaction completes; a full phone and a lost storage connection
// become OfflineStorageError codes the screen can word.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  OfflineDeviceIdentitySchema,
  OfflinePackSchema,
  OfflineSessionCopySchema,
  type OfflineDeviceIdentity,
  type OfflinePack,
  type OfflineSale,
  type OfflineSaleState,
  type OfflineSessionCopy,
} from '@smartapp/core';
import { OfflineDuplicateError, OfflineStorageError } from '../engine/errors.js';
import type {
  OutboxCounts,
  OutboxStore,
  QuarantinedRecord,
  SnapshotStore,
} from '../engine/ports.js';
import { bySaleOrder, readSaleRecord, UNSENT_STATES } from '../engine/records.js';

const VERSION = 1;

interface OfflineDb extends DBSchema {
  sales: { key: string; value: unknown; indexes: { by_seq: number } };
  meta: { key: string; value: unknown };
  quarantine: { key: number; value: { raw: unknown; error: string; at: string } };
}

export const offlineDbName = (shopId: string, userId: string) =>
  `smartapp-offline:${shopId}:${userId}`;

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

/** "Server lost" style failures (iOS Safari, a closed connection): reopen once and try again (U5). */
const isLost = (error: unknown) =>
  ['UnknownError', 'InvalidStateError', 'TransactionInactiveError'].includes(errorName(error));

function toStorageError(error: unknown): unknown {
  if (error instanceof OfflineDuplicateError || error instanceof OfflineStorageError) return error;
  if (errorName(error) === 'QuotaExceededError')
    return new OfflineStorageError('phone_storage_full', error);
  if (isLost(error)) return new OfflineStorageError('phone_storage_lost', error);
  return error;
}

export interface OfflineDbHandle {
  outbox: OutboxStore;
  snapshots: SnapshotStore;
  close(): void;
}

export function openOfflineStores(
  name: string,
  now: () => Date = () => new Date(),
): OfflineDbHandle {
  let dbPromise: Promise<IDBPDatabase<OfflineDb>> | null = null;

  const open = () =>
    openDB<OfflineDb>(name, VERSION, {
      upgrade(db, oldVersion) {
        // Each later version adds its step here; records already saved are upgraded when read (records.ts).
        if (oldVersion < 1) {
          const sales = db.createObjectStore('sales', { keyPath: 'clientKey' });
          sales.createIndex('by_seq', 'seq', { unique: true });
          db.createObjectStore('meta');
          db.createObjectStore('quarantine', { autoIncrement: true });
        }
      },
      terminated() {
        // The browser closed the database (storage cleared, iOS lost it): open it again on the next call.
        dbPromise = null;
      },
    });

  const db = () => {
    dbPromise ??= open();
    return dbPromise;
  };

  async function withDb<T>(fn: (d: IDBPDatabase<OfflineDb>) => Promise<T>): Promise<T> {
    try {
      return await fn(await db());
    } catch (error) {
      if (!isLost(error)) throw toStorageError(error);
      // Reopen once; a second failure is phone_storage_lost.
      try {
        (await dbPromise)?.close();
      } catch {
        // already closed
      }
      dbPromise = null;
      try {
        return await fn(await db());
      } catch (again) {
        throw toStorageError(again);
      }
    }
  }

  /** Reads every sale; records that no longer parse move to quarantine in the same transaction. */
  async function readAll(): Promise<OfflineSale[]> {
    return withDb(async (d) => {
      const tx = d.transaction(['sales', 'quarantine'], 'readwrite');
      const sales: OfflineSale[] = [];
      let cursor = await tx.objectStore('sales').openCursor();
      while (cursor) {
        const read = readSaleRecord(cursor.value);
        if (read.ok) sales.push(read.sale);
        else {
          await tx
            .objectStore('quarantine')
            .add({ raw: cursor.value, error: read.error, at: now().toISOString() });
          await cursor.delete();
        }
        cursor = await cursor.continue();
      }
      await tx.done;
      return sales.sort(bySaleOrder);
    });
  }

  const outbox: OutboxStore = {
    add(sale) {
      return withDb(async (d) => {
        const tx = d.transaction('sales', 'readwrite');
        const store = tx.objectStore('sales');
        if (await store.get(sale.clientKey)) {
          tx.abort();
          await tx.done.catch(() => undefined);
          throw new OfflineDuplicateError(sale.clientKey);
        }
        await store.add(sale);
        await tx.done;
      });
    },
    async get(clientKey) {
      const raw = await withDb((d) => d.get('sales', clientKey));
      if (raw === undefined) return null;
      const read = readSaleRecord(raw);
      return read.ok ? read.sale : null;
    },
    async pending(limit) {
      const unsent: readonly OfflineSaleState[] = UNSENT_STATES;
      return (await readAll()).filter((s) => unsent.includes(s.state)).slice(0, limit);
    },
    async list(states) {
      const all = await readAll();
      return states ? all.filter((s) => states.includes(s.state)) : all;
    },
    update(clientKey, patch) {
      return withDb(async (d) => {
        const tx = d.transaction('sales', 'readwrite');
        const raw = await tx.store.get(clientKey);
        const read = raw === undefined ? null : readSaleRecord(raw);
        if (read?.ok) await tx.store.put({ ...read.sale, ...patch });
        await tx.done;
      });
    },
    async counts() {
      const all = await readAll();
      const q = await withDb((d) => d.count('quarantine'));
      const counts: OutboxCounts = {
        queued: 0,
        sending: 0,
        sent: 0,
        needsCheck: 0,
        quarantined: q,
        oldestAt: null,
      };
      for (const s of all) {
        if (s.state === 'queued') counts.queued += 1;
        else if (s.state === 'sending') counts.sending += 1;
        else if (s.state === 'sent') counts.sent += 1;
        else counts.needsCheck += 1;
        if (s.state !== 'sent' && (counts.oldestAt === null || s.createdAt < counts.oldestAt)) {
          counts.oldestAt = s.createdAt;
        }
      }
      return counts;
    },
    quarantine() {
      return withDb(async (d) => {
        const tx = d.transaction('quarantine');
        const out: QuarantinedRecord[] = [];
        let cursor = await tx.store.openCursor();
        while (cursor) {
          out.push({ id: cursor.key, ...cursor.value });
          cursor = await cursor.continue();
        }
        await tx.done;
        return out;
      });
    },
    pruneSent(before) {
      return withDb(async (d) => {
        const tx = d.transaction('sales', 'readwrite');
        let dropped = 0;
        let cursor = await tx.store.openCursor();
        while (cursor) {
          const read = readSaleRecord(cursor.value);
          // Only a sale the server confirmed, and only after the keep time. Never an unsent one (U14).
          if (
            read.ok &&
            read.sale.state === 'sent' &&
            read.sale.sentAt &&
            read.sale.sentAt < before
          ) {
            await cursor.delete();
            dropped += 1;
          }
          cursor = await cursor.continue();
        }
        await tx.done;
        return dropped;
      });
    },
    nextSeq() {
      return withDb(async (d) => {
        const tx = d.transaction('meta', 'readwrite');
        const last = await tx.store.get('seq');
        const next = (typeof last === 'number' ? last : 0) + 1;
        await tx.store.put(next, 'seq');
        await tx.done;
        return next;
      });
    },
    async exportAll() {
      const [sales, quarantined] = await Promise.all([readAll(), outbox.quarantine()]);
      return JSON.stringify({ exportedAt: now().toISOString(), sales, quarantined }, null, 2);
    },
  };

  async function readMeta<T>(key: string, parse: (raw: unknown) => T | null): Promise<T | null> {
    const raw = await withDb((d) => d.get('meta', key));
    return raw === undefined ? null : parse(raw);
  }
  function writeMeta(key: string, value: unknown) {
    return withDb(async (d) => {
      const tx = d.transaction('meta', 'readwrite');
      if (value === null) await tx.store.delete(key);
      else await tx.store.put(value, key);
      await tx.done;
    });
  }
  const parser =
    <T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }) =>
    (raw: unknown): T | null => {
      const r = schema.safeParse(raw);
      return r.success ? r.data : null;
    };

  const snapshots: SnapshotStore = {
    readPack: () => readMeta<OfflinePack>('pack', parser(OfflinePackSchema)),
    writePack: (pack) => writeMeta('pack', pack),
    readSession: () => readMeta<OfflineSessionCopy>('session', parser(OfflineSessionCopySchema)),
    writeSession: (copy) => writeMeta('session', copy),
    readIdentity: () =>
      readMeta<OfflineDeviceIdentity>('identity', parser(OfflineDeviceIdentitySchema)),
    writeIdentity: (identity) => writeMeta('identity', identity),
  };

  return {
    outbox,
    snapshots,
    close() {
      void dbPromise?.then((d) => d.close());
      dbPromise = null;
    },
  };
}
