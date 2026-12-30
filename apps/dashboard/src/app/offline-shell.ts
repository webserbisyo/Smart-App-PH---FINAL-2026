// The app shell for offline New order (T179, blueprint 6.5): the page asks the worker (/push-sw.js, the same
// one alerts use) to keep this build's files, so the dashboard opens with no signal. Only a phone turned on for
// offline sales asks; every other phone and computer keeps the worker exactly as before.
import {
  OFFLINE_ARMED_CACHE,
  OFFLINE_SHELL_OFF,
  OFFLINE_SHELL_ON,
  OFFLINE_SHELL_PREFIX,
  OFFLINE_SHELL_SKIP_WAITING,
} from '@smartapp/core';

const WORKER = '/push-sw.js';
const SAVE_TIMEOUT_MS = 120_000;
const SWITCH_TIMEOUT_MS = 3000;

function supported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'caches' in window;
}

async function worker(): Promise<ServiceWorker | null> {
  if (!supported()) return null;
  const reg =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.register(WORKER, { scope: '/' }));
  await navigator.serviceWorker.ready;
  return reg.active ?? null;
}

function answerOf(data: unknown): boolean | null {
  if (typeof data !== 'object' || data === null) return null;
  if (!('type' in data) || data.type !== OFFLINE_SHELL_ON) return null;
  return 'ok' in data && data.ok === true;
}

let saving: Promise<boolean> | null = null;

/** Saves this build's files on the phone; true once every file is saved. One save at a time. */
export function keepOfflineShell(): Promise<boolean> {
  saving ??= askWorkerToSave()
    .catch(() => false)
    .finally(() => {
      saving = null;
    });
  return saving;
}

async function askWorkerToSave(): Promise<boolean> {
  const active = await worker();
  if (!active) return false;
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => finish(false), SAVE_TIMEOUT_MS);
    const onMessage = (event: MessageEvent) => {
      const ok = answerOf(event.data);
      if (ok !== null) finish(ok);
    };
    function finish(ok: boolean) {
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener('message', onMessage);
      resolve(ok);
    }
    navigator.serviceWorker.addEventListener('message', onMessage);
    active.postMessage({ type: OFFLINE_SHELL_ON });
  });
}

/** True when this build's page is saved for offline use. */
export async function offlineShellSaved(): Promise<boolean> {
  if (!supported()) return false;
  const names = await caches.keys();
  if (!names.includes(OFFLINE_ARMED_CACHE)) return false;
  // The page itself is saved last, so its copy says every other file is there.
  const page = new URL('/index.html', window.location.origin).href;
  for (const name of names) {
    if (!name.startsWith(OFFLINE_SHELL_PREFIX)) continue;
    if (await (await caches.open(name)).match(page, { ignoreVary: true })) return true;
  }
  return false;
}

/** Drops the saved files (the phone is turned off for offline sales); alerts keep working. */
export async function dropOfflineShell(): Promise<void> {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  reg?.active?.postMessage({ type: OFFLINE_SHELL_OFF });
}

/**
 * Refresh onto a new version (the update bar). On an offline phone the new worker waits so the old page keeps
 * its files; Refresh lets it take over first. A sale being sent is safe: it goes again with the same key.
 */
export async function refreshToNewVersion(): Promise<void> {
  const reg = supported() ? await navigator.serviceWorker.getRegistration('/') : undefined;
  const waiting = reg?.waiting;
  if (waiting) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, SWITCH_TIMEOUT_MS);
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      waiting.postMessage({ type: OFFLINE_SHELL_SKIP_WAITING });
    });
  }
  window.location.reload();
}
