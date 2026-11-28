'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useSerwist } from '@serwist/turbopack/react';
import { words } from '@smartapp/core';
import { getDeviceStorage, LAST_SHOP_SCOPE } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import { useShop } from '../../shell/components/shop-context';
import { keepsOffline } from '../cache-rules';

// Pages already handed to the worker in this visit (one fetch each, not one per tap).
const handed = new Set<string>();

// The update bar: one at a time, and once per new version in this visit (a Refresh that came back on the
// old version, or a bar closed with X, doesn't bring the same version's bar back).
let offer: 'idle' | 'checking' | 'shown' = 'idle';
const SHOWN_KEY = 'smartapp:update-shown';
const VERSION_WAIT_MS = 1000;
// Refresh waits for the new version to take over, then reloads. The fallback still reloads when the browser
// never says so (iPhone Home Screen apps) or the old version stays busy; the bar then doesn't come back.
const RELOAD_FALLBACK_MS = 5000;

function readShown(): string | null {
  try {
    return window.sessionStorage.getItem(SHOWN_KEY);
  } catch {
    return null;
  }
}

function writeShown(version: string): void {
  try {
    window.sessionStorage.setItem(SHOWN_KEY, version);
  } catch {
    // Blocked storage: the bar may show again after a reload, as before.
  }
}

/** The waiting worker's version name (sw.ts), or null when it doesn't answer (an older worker). */
function workerVersion(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), VERSION_WAIT_MS);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      const value: unknown = event.data;
      resolve(typeof value === 'string' ? value : null);
    };
    worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}

function reloadOnNewVersion(): void {
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  void navigator.serviceWorker
    .getRegistration()
    .then((registration) => {
      const waiting = registration?.waiting;
      // Nothing waiting: the new version already took over (another tab or the installed app).
      if (!waiting) return reload();
      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated' || waiting.state === 'redundant') reload();
      });
      waiting.postMessage({ type: 'SKIP_WAITING' });
    })
    .catch(reload);
  window.setTimeout(reload, RELOAD_FALLBACK_MS);
}

/** "New version ready · Refresh": stays until tapped or closed, never reloads by itself (T13). */
async function offerUpdate(): Promise<void> {
  if (offer !== 'idle') return;
  offer = 'checking';
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const waiting = registration?.waiting;
  const version = waiting ? await workerVersion(waiting) : null;
  if (!waiting || (version !== null && readShown() === version)) {
    offer = 'idle';
    return;
  }
  offer = 'shown';
  if (version !== null) writeShown(version);
  notify({
    title: words.install.updateReady,
    persist: true,
    action: { label: words.install.refresh, onClick: reloadOnNewVersion },
  });
}

/**
 * The shop frame's side of the service worker (T13): saves Home, Menu, My orders and Rewards for offline,
 * remembers the shop for the offline page, and offers a waiting update with Refresh (never by itself), once per
 * version. Refresh hands over to the new version and reloads once it runs, with a fallback.
 */
export function AppWorker() {
  const { slug, shop } = useShop();
  const { serwist } = useSerwist();
  const pathname = usePathname();
  const { name, kind } = shop.storefront.info;
  const { brandColor } = shop.storefront.look;

  useEffect(() => {
    const last = getDeviceStorage().lastShop;
    const saved = last.read(LAST_SHOP_SCOPE).value;
    const next = { slug, name, kind, brandColor };
    if (JSON.stringify(saved) !== JSON.stringify(next)) last.write(LAST_SHOP_SCOPE, next);
  }, [slug, name, kind, brandColor]);

  useEffect(() => {
    if (!serwist || !navigator.onLine || !keepsOffline(pathname) || handed.has(pathname)) return;
    handed.add(pathname);
    void serwist.messageSW({ type: 'CACHE_URLS', payload: { urlsToCache: [pathname] } });
  }, [serwist, pathname]);

  useEffect(() => {
    // A version that was already waiting before this page listened (a second tab, the app reopened).
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
    void offerUpdate();
  }, []);

  useEffect(() => {
    if (!serwist) return;
    const onWaiting = () => void offerUpdate();
    serwist.addEventListener('waiting', onWaiting);
    return () => serwist.removeEventListener('waiting', onWaiting);
  }, [serwist]);

  return null;
}
