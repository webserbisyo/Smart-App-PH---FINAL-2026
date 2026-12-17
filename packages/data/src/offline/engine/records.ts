// Reading saved sales back (6.4 rule 8): every record version this code ever wrote is read (v1 today); a
// record that fails its schema or carries an unknown `v` is quarantined, never sent and never dropped.
import { OFFLINE_SALE_VERSIONS, OfflineSaleSchema, type OfflineSale } from '@smartapp/core';

export type ReadRecord = { ok: true; sale: OfflineSale } | { ok: false; error: string };

const KNOWN_VERSIONS: readonly number[] = OFFLINE_SALE_VERSIONS;

export function readSaleRecord(raw: unknown): ReadRecord {
  const v: unknown = raw !== null && typeof raw === 'object' ? Reflect.get(raw, 'v') : undefined;
  if (typeof v !== 'number' || !KNOWN_VERSIONS.includes(v)) {
    return { ok: false, error: `unknown version ${String(v)}` };
  }
  // A later version adds its upgrade here (v1 → v2) before the schema check.
  const parsed = OfflineSaleSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') };
  return { ok: true, sale: parsed.data };
}

/** Oldest first: by the phone's time, then by the phone's own count (6.4 rule 4). */
export function bySaleOrder(a: OfflineSale, b: OfflineSale): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.seq - b.seq;
}

/** States that still need the sender. 'sending' left over from a closed app is sent again (same key). */
export const UNSENT_STATES = ['queued', 'sending'] as const;
