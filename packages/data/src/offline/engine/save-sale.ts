// Saving a sale on an armed phone (6.4 rule 1): one write path online or offline. The record is built,
// written and committed before the screen says "Saved"; then the sender is kicked.
import { OFFLINE_SALE_STATES, type OfflineSale, type OwnerOrderPayload } from '@smartapp/core';
import { buildOfflineSale, offlineSaleProblem, type BuildProblem } from './build-sale.js';
import type { Clock, Hasher, OutboxStore, SnapshotStore } from './ports.js';

export type SaveProblem = BuildProblem | 'not_armed' | 'no_pack' | 'over_hour_cap';

export type SaveResult = { ok: true; sale: OfflineSale } | { ok: false; problem: SaveProblem };

const HOUR_MS = 60 * 60 * 1000;

export async function saveOfflineSale(
  deps: { store: OutboxStore; snapshots: SnapshotStore; clock: Clock; hash: Hasher },
  input: { clientKey: string; userId: string; payload: OwnerOrderPayload },
): Promise<SaveResult> {
  const [device, pack] = await Promise.all([
    deps.snapshots.readIdentity(),
    deps.snapshots.readPack(),
  ]);
  if (!device) return { ok: false, problem: 'not_armed' };
  if (!pack) return { ok: false, problem: 'no_pack' };
  const now = deps.clock.now();
  // A resend of a sale already saved (a double tap) gives the saved one back, never a second record.
  const existing = await deps.store.get(input.clientKey);
  if (existing) return { ok: true, sale: existing };

  const lastHour = (await deps.store.list(OFFLINE_SALE_STATES)).filter(
    (s) =>
      s.deviceId === device.deviceId && now.getTime() - new Date(s.createdAt).getTime() < HOUR_MS,
  );
  if (lastHour.length >= pack.caps.hourMax) return { ok: false, problem: 'over_hour_cap' };

  const problem = offlineSaleProblem(pack, input.payload, now);
  if (problem) return { ok: false, problem };

  const seq = await deps.store.nextSeq();
  const built = await buildOfflineSale(
    pack,
    device,
    {
      clientKey: input.clientKey,
      userId: input.userId,
      seq,
      createdAt: now,
      serverOffsetMs: deps.clock.offsetMs(),
      payload: input.payload,
    },
    deps.hash,
  );
  if (!built.ok) return built;
  await deps.store.add(built.sale);
  return built;
}
