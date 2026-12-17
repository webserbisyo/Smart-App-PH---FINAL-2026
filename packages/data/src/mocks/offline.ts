// In-memory offline stores (hard rule 3: mock adapters live in mocks/): the demo and preview builds and the
// engine's fast tests use these instead of IndexedDB. Same behaviour as the web stores in offline/web.
import type {
  OfflineDeviceIdentity,
  OfflinePack,
  OfflineSale,
  OfflineSessionCopy,
} from '@smartapp/core';
import { OfflineDuplicateError } from '../offline/engine/errors.js';
import type {
  OutboxCounts,
  OutboxStore,
  QuarantinedRecord,
  SnapshotStore,
} from '../offline/engine/ports.js';
import { bySaleOrder, readSaleRecord, UNSENT_STATES } from '../offline/engine/records.js';

export function memoryOutboxStore(now: () => Date = () => new Date()): OutboxStore & {
  /** Tests: put a raw record in as if an older or broken app had written it. */
  putRaw(key: string, raw: unknown): void;
} {
  const sales = new Map<string, unknown>();
  const quarantined: QuarantinedRecord[] = [];
  let seq = 0;

  const readAll = (): OfflineSale[] => {
    const out: OfflineSale[] = [];
    for (const [key, raw] of sales) {
      const read = readSaleRecord(raw);
      if (read.ok) out.push(read.sale);
      else {
        quarantined.push({
          id: quarantined.length + 1,
          raw,
          error: read.error,
          at: now().toISOString(),
        });
        sales.delete(key);
      }
    }
    return out.sort(bySaleOrder);
  };

  const store: OutboxStore & { putRaw(key: string, raw: unknown): void } = {
    putRaw(key, raw) {
      sales.set(key, raw);
    },
    async add(sale) {
      if (sales.has(sale.clientKey)) throw new OfflineDuplicateError(sale.clientKey);
      sales.set(sale.clientKey, structuredClone(sale));
    },
    async get(clientKey) {
      const read = readSaleRecord(sales.get(clientKey));
      return read.ok ? read.sale : null;
    },
    async pending(limit) {
      const unsent: readonly string[] = UNSENT_STATES;
      return readAll()
        .filter((s) => unsent.includes(s.state))
        .slice(0, limit);
    },
    async list(states) {
      const all = readAll();
      return states ? all.filter((s) => states.includes(s.state)) : all;
    },
    async update(clientKey, patch) {
      const read = readSaleRecord(sales.get(clientKey));
      if (read.ok) sales.set(clientKey, { ...read.sale, ...patch });
    },
    async counts() {
      const counts: OutboxCounts = {
        queued: 0,
        sending: 0,
        sent: 0,
        needsCheck: 0,
        quarantined: 0,
        oldestAt: null,
      };
      for (const s of readAll()) {
        if (s.state === 'queued') counts.queued += 1;
        else if (s.state === 'sending') counts.sending += 1;
        else if (s.state === 'sent') counts.sent += 1;
        else counts.needsCheck += 1;
        if (s.state !== 'sent' && (counts.oldestAt === null || s.createdAt < counts.oldestAt)) {
          counts.oldestAt = s.createdAt;
        }
      }
      counts.quarantined = quarantined.length;
      return counts;
    },
    async quarantine() {
      readAll();
      return [...quarantined];
    },
    async pruneSent(before) {
      let dropped = 0;
      for (const s of readAll()) {
        if (s.state === 'sent' && s.sentAt && s.sentAt < before) {
          sales.delete(s.clientKey);
          dropped += 1;
        }
      }
      return dropped;
    },
    async nextSeq() {
      seq += 1;
      return seq;
    },
    async exportAll() {
      return JSON.stringify({ exportedAt: now().toISOString(), sales: readAll(), quarantined });
    },
  };
  return store;
}

export function memorySnapshotStore(): SnapshotStore {
  let pack: OfflinePack | null = null;
  let session: OfflineSessionCopy | null = null;
  let identity: OfflineDeviceIdentity | null = null;
  return {
    readPack: async () => pack,
    writePack: async (p) => {
      pack = p;
    },
    readSession: async () => session,
    writeSession: async (c) => {
      session = c;
    },
    readIdentity: async () => identity,
    writeIdentity: async (i) => {
      identity = i;
    },
  };
}
