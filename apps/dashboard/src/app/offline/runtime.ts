// The offline engine on this phone (T180, blueprint 6.4). This file is a lazy chunk: only a phone that was
// turned on for offline sales (it has a marker) loads it, so the dashboard stays the same size for everyone
// else. It wires the engine to IndexedDB, Web Locks, the data adapter and the page's online events.
import {
  OFFLINE_SALE_STATES,
  type OfflineDeviceIdentity,
  type OfflinePack,
  type OfflineSale,
  type OfflineSessionCopy,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { errorCodeOf, type DataAdapters } from '@smartapp/data';
import {
  adapterUploader,
  armingChecks,
  createOfflineEngine,
  offlineDbName,
  openOfflineStores,
  saveOfflineSale,
  webChangeChannel,
  webClock,
  webConnectivity,
  webHasher,
  webSenderLock,
  webTimers,
  type ArmingCheck,
  type OfflineDbHandle,
  type OfflineEngine,
  type OutboxCounts,
  type SaveResult,
} from '@smartapp/data/offline';
import { keepOfflineShell } from '../offline-shell.js';
import { clearArmedMarker, writeArmedMarker, type ArmedMarker } from './marker.js';

type OwnerOffline = DataAdapters['ownerOffline'];

// The pack is asked for again this often while online (6.4 rule 9).
export const PACK_REFRESH_MS = 15 * 60 * 1000;

export interface OfflineView {
  identity: OfflineDeviceIdentity | null;
  pack: OfflinePack | null;
  counts: OutboxCounts;
  sales: OfflineSale[];
  /** The last run stopped on a 401: the owner must log in again before anything is sent. */
  signedOut: boolean;
}

export interface OfflineRuntime {
  marker: ArmedMarker;
  read(): Promise<OfflineView>;
  save(input: { clientKey: string; payload: OwnerOrderPayload }): Promise<SaveResult>;
  /** Every waiting sale goes now, even one waiting for its next try. */
  sendNow(): Promise<void>;
  retry(clientKey: string): Promise<void>;
  refreshPack(): Promise<'ok' | 'failed' | 'revoked'>;
  heartbeat(): Promise<void>;
  writeSession(copy: Omit<OfflineSessionCopy, 'savedAt'>): Promise<void>;
  exportCopy(): Promise<string>;
  /** Turned off here or on another phone: forget the identity and pack; unsent sales stay saved. */
  forget(): Promise<void>;
  subscribe(fn: () => void): () => void;
  stop(): void;
}

const EMPTY: OutboxCounts = {
  queued: 0,
  sending: 0,
  sent: 0,
  needsCheck: 0,
  quarantined: 0,
  oldestAt: null,
};

async function persistedNow(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}

async function usageBytes(): Promise<number | null> {
  try {
    const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    return estimate?.usage === undefined ? null : Math.round(estimate.usage);
  } catch {
    return null;
  }
}

export function startOfflineRuntime(deps: {
  marker: ArmedMarker;
  ownerOffline: OwnerOffline;
  build: string;
}): OfflineRuntime {
  const { marker, ownerOffline } = deps;
  const handle: OfflineDbHandle = openOfflineStores(offlineDbName(marker.shopId, marker.userId));
  const clock = webClock();
  const connectivity = webConnectivity();
  const lockName = `smartapp-outbox:${marker.shopId}:${marker.userId}`;
  const channel = webChangeChannel(lockName);
  const engine: OfflineEngine = createOfflineEngine({
    store: handle.outbox,
    upload: adapterUploader((sale) => ownerOffline.sendOfflineSale({ slug: marker.slug, sale })),
    lock: webSenderLock(),
    clock,
    timers: webTimers,
    connectivity,
    channel,
    lockName,
  });
  const listeners = new Set<() => void>();
  let signedOut = false;
  const changed = () => {
    for (const fn of listeners) fn();
  };
  const offEngine = engine.subscribe((event) => {
    if (event.type === 'signed_out') signedOut = true;
    changed();
  });
  const offChannel = channel.subscribe(changed);
  // Back online, back on the screen or just opened: go now, not at the end of a long wait (T237).
  const onOnline = () => void engine.wake();
  const onVisible = () => {
    if (document.visibilityState === 'visible') void engine.wake();
  };
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  // App start (6.4 rule 6).
  void engine.wake();

  const runtime: OfflineRuntime = {
    marker,
    async read() {
      const [identity, pack, counts, sales] = await Promise.all([
        handle.snapshots.readIdentity(),
        handle.snapshots.readPack(),
        handle.outbox.counts().catch(() => EMPTY),
        handle.outbox.list(OFFLINE_SALE_STATES).catch(() => []),
      ]);
      return { identity, pack, counts, sales: [...sales].reverse(), signedOut };
    },
    async save(input) {
      const result = await saveOfflineSale(
        { store: handle.outbox, snapshots: handle.snapshots, clock, hash: webHasher },
        { clientKey: input.clientKey, userId: marker.userId, payload: input.payload },
      );
      if (result.ok) {
        changed();
        channel.post();
        engine.kick();
      }
      return result;
    },
    async sendNow() {
      signedOut = false;
      const waiting = await handle.outbox.list(['queued']);
      await Promise.all(
        waiting
          .filter((s) => s.nextTryAt !== null)
          .map((s) => handle.outbox.update(s.clientKey, { nextTryAt: null })),
      );
      await engine.runOnce();
      changed();
    },
    async retry(clientKey) {
      signedOut = false;
      await engine.retry(clientKey);
    },
    async refreshPack() {
      const identity = await handle.snapshots.readIdentity();
      if (!identity) return 'failed';
      try {
        const pack = await ownerOffline.getOfflinePack({
          slug: marker.slug,
          deviceId: identity.deviceId,
        });
        clock.learn(pack.issuedAt);
        await handle.snapshots.writePack(pack);
        await handle.snapshots.writeIdentity({ ...identity, expiresAt: pack.expiresAt });
        changed();
        return 'ok';
      } catch (error) {
        const code = errorCodeOf(error);
        if (code === 'device_revoked' || code === 'not_found') {
          await runtime.forget();
          return 'revoked';
        }
        return 'failed';
      }
    },
    async heartbeat() {
      const identity = await handle.snapshots.readIdentity();
      if (!identity) return;
      const [counts, sales, persisted, usage] = await Promise.all([
        handle.outbox.counts(),
        handle.outbox.list(),
        persistedNow(),
        usageBytes(),
      ]);
      await ownerOffline
        .offlineHeartbeat({
          slug: marker.slug,
          beat: {
            deviceId: identity.deviceId,
            lastSeq: sales.reduce((max, s) => Math.max(max, s.seq), 0),
            queued: counts.queued + counts.sending,
            needsCheck: counts.needsCheck,
            quarantined: counts.quarantined,
            oldestAt: counts.oldestAt,
            persisted,
            usageBytes: usage,
            build: deps.build.slice(0, 40),
          },
        })
        .catch(() => undefined);
    },
    async writeSession(copy) {
      await handle.snapshots.writeSession({ ...copy, savedAt: clock.now().toISOString() });
    },
    exportCopy: () => handle.outbox.exportAll(),
    async forget() {
      await handle.snapshots.writeIdentity(null);
      changed();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    stop() {
      offEngine();
      offChannel();
      engine.stop();
      channel.close();
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      handle.close();
    },
  };
  return runtime;
}

/** Asks the phone to keep this site's storage (6.8); null when it can't say. */
async function askToKeep(): Promise<boolean | null> {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : null;
  } catch {
    return null;
  }
}

/** What this phone can do, for the arming lines (6.8). */
export async function phoneFacts(): Promise<{
  storageWorks: boolean;
  persisted: boolean | null;
  freeBytes: number | null;
}> {
  const storageWorks = await new Promise<boolean>((resolve) => {
    try {
      const request = indexedDB.open('smartapp-offline-check', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('check');
      request.onerror = () => resolve(false);
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction('check', 'readwrite');
          tx.objectStore('check').put('ok', 'ok');
          tx.oncomplete = () => {
            db.close();
            resolve(true);
          };
          tx.onerror = () => {
            db.close();
            resolve(false);
          };
        } catch {
          db.close();
          resolve(false);
        }
      };
    } catch {
      resolve(false);
    }
  });
  let freeBytes: number | null = null;
  try {
    const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    if (estimate?.quota !== undefined) freeBytes = estimate.quota - (estimate.usage ?? 0);
  } catch {
    freeBytes = null;
  }
  return { storageWorks, persisted: await persistedNow(), freeBytes };
}

export { armingChecks, type ArmingCheck };

export type ArmResult =
  { ok: true; identity: OfflineDeviceIdentity; marker: ArmedMarker } | { ok: false; code: string };

/**
 * Turns this phone on (6.8): asks the phone to keep its storage, asks the server for a letter, downloads the
 * signed menu copy, saves both with the login copy, then keeps the app's files for opening offline.
 */
export async function armThisPhone(input: {
  userId: string;
  slug: string;
  shopName: string;
  name: string;
  installed: boolean;
  ownerOffline: OwnerOffline;
  /** The phone's id from an earlier arming of this shop, so the same phone keeps its letter. */
  deviceId: string | null;
}): Promise<ArmResult> {
  const persisted = await askToKeep();
  const deviceId = input.deviceId ?? crypto.randomUUID();
  try {
    const armed = await input.ownerOffline.armOfflineDevice({
      slug: input.slug,
      device: { deviceId, name: input.name, installed: input.installed, persisted },
    });
    const pack = await input.ownerOffline.getOfflinePack({ slug: input.slug, deviceId });
    const marker: ArmedMarker = { userId: input.userId, shopId: pack.shopId, slug: input.slug };
    const handle = openOfflineStores(offlineDbName(pack.shopId, input.userId));
    const identity: OfflineDeviceIdentity = {
      deviceId: armed.deviceId,
      label: armed.label,
      armedAt: armed.armedAt,
      expiresAt: pack.expiresAt,
    };
    try {
      await handle.snapshots.writeIdentity(identity);
      await handle.snapshots.writePack(pack);
      await handle.snapshots.writeSession({
        userId: input.userId,
        shopId: pack.shopId,
        slug: input.slug,
        role: 'owner',
        shopName: input.shopName.slice(0, 120),
        savedAt: new Date().toISOString(),
      });
    } finally {
      handle.close();
    }
    writeArmedMarker(marker);
    // The app's own files, so it opens with no signal; a failure here doesn't undo the arming.
    void keepOfflineShell();
    return { ok: true, identity, marker };
  } catch (error) {
    return { ok: false, code: errorCodeOf(error) };
  }
}

/** The id this phone had for the shop, if it was turned on before (so re-arming keeps its letter). */
export async function earlierDeviceId(marker: ArmedMarker | null): Promise<string | null> {
  if (!marker) return null;
  const handle = openOfflineStores(offlineDbName(marker.shopId, marker.userId));
  try {
    return (await handle.snapshots.readIdentity())?.deviceId ?? null;
  } catch {
    return null;
  } finally {
    handle.close();
  }
}

/** The login copy for opening the dashboard with no signal (6.4 rule 10), with the pack's shop kind. */
export async function readOfflineLogin(
  marker: ArmedMarker,
): Promise<{ session: OfflineSessionCopy; pack: OfflinePack | null } | null> {
  const handle = openOfflineStores(offlineDbName(marker.shopId, marker.userId));
  try {
    const [session, pack] = await Promise.all([
      handle.snapshots.readSession(),
      handle.snapshots.readPack(),
    ]);
    return session ? { session, pack } : null;
  } catch {
    return null;
  } finally {
    handle.close();
  }
}

/** Log out (11A): only once nothing is left to send; the login copy goes with it. */
export async function forgetLoginCopy(marker: ArmedMarker): Promise<void> {
  const handle = openOfflineStores(offlineDbName(marker.shopId, marker.userId));
  try {
    await handle.snapshots.writeSession(null);
  } finally {
    handle.close();
  }
}

export { clearArmedMarker };
