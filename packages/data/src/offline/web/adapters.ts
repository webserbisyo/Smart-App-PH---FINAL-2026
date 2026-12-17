// Web parts of the offline engine (blueprint 6.2): Web Locks, BroadcastChannel, online/offline events,
// crypto.subtle and fetch. Each degrades safely: with no Web Locks every tab may send (the server's lock
// and unique key make that safe), with no BroadcastChannel other tabs refresh on their own timer.
import { ApiErrorSchema, OfflineUploadAnswerSchema, type OfflineSale } from '@smartapp/core';
import { toUpload } from '../engine/build-sale.js';
import type {
  ChangeChannel,
  Clock,
  Connectivity,
  ConnectivityState,
  Hasher,
  SenderLock,
  Timers,
  Uploader,
  UploadOutcome,
} from '../engine/ports.js';

export const webTimers: Timers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

export function webSenderLock(): SenderLock {
  return {
    async runExclusive(name, fn) {
      const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
      if (!locks) return fn();
      let result: Awaited<ReturnType<typeof fn>> | 'busy' = 'busy';
      await locks.request(name, { ifAvailable: true }, async (lock) => {
        if (lock) result = await fn();
      });
      return result;
    },
  };
}

export function webChangeChannel(name: string): ChangeChannel {
  if (typeof BroadcastChannel === 'undefined') {
    return { post: () => undefined, subscribe: () => () => undefined, close: () => undefined };
  }
  const channel = new BroadcastChannel(name);
  const listeners = new Set<() => void>();
  channel.onmessage = () => {
    for (const fn of listeners) fn();
  };
  return {
    post: () => channel.postMessage('changed'),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close: () => channel.close(),
  };
}

export function webConnectivity(): Connectivity {
  let current: ConnectivityState =
    typeof navigator === 'undefined' ? 'unknown' : navigator.onLine ? 'unknown' : 'offline';
  const listeners = new Set<(s: ConnectivityState) => void>();
  const set = (next: ConnectivityState) => {
    if (next === current) return;
    current = next;
    for (const fn of listeners) fn(next);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => set('unknown'));
    window.addEventListener('offline', () => set('offline'));
  }
  return {
    state: () => current,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    report(result) {
      set(result === 'ok' ? 'online' : 'offline');
    },
  };
}

/** Phone time with the last known server offset (from an API answer's Date header). */
export function webClock(): Clock & { learn(serverDate: string | null): void } {
  let offset: number | null = null;
  return {
    now: () => new Date(),
    offsetMs: () => offset,
    learn(serverDate) {
      if (!serverDate) return;
      const t = new Date(serverDate).getTime();
      if (!Number.isNaN(t)) offset = Math.round(t - Date.now());
    },
  };
}

export const webHasher: Hasher = async (text) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

function retryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = new Date(value).getTime();
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/** Maps a fetch to the sender's outcomes (6.4 state diagram). Never throws. */
export function webUploader(
  baseUrl: string,
  onServerDate?: (date: string | null) => void,
): Uploader {
  return async (sale: OfflineSale, signal: AbortSignal): Promise<UploadOutcome> => {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/owner/orders/offline`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json', 'x-smartapp': '1' },
        body: JSON.stringify(toUpload(sale)),
        signal,
      });
    } catch {
      return signal.aborted ? { kind: 'timeout' } : { kind: 'network' };
    }
    onServerDate?.(res.headers.get('date'));
    if (res.ok) {
      const parsed = OfflineUploadAnswerSchema.safeParse(await res.json().catch(() => null));
      // A 2xx we can't read: the sale may be made, so keep it queued and send the same key again.
      return parsed.success ? { kind: 'ok', answer: parsed.data } : { kind: 'server_error' };
    }
    if (res.status === 401) return { kind: 'signed_out' };
    if (res.status === 429)
      return { kind: 'rate_limited', retryAfterMs: retryAfterMs(res.headers.get('retry-after')) };
    if (res.status >= 500 || res.status === 408) return { kind: 'server_error' };
    const error = ApiErrorSchema.safeParse(await res.json().catch(() => null));
    return { kind: 'refused', code: error.success ? error.data.code : 'unknown' };
  };
}
