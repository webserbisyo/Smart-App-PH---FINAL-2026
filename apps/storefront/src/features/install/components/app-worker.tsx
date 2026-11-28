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

/** "New version ready · Refresh": stays until tapped or closed, never reloads by itself (T13). */
function showBar(refresh: () => void): void {
  notify({
    title: words.install.updateReady,
    persist: true,
    action: { label: words.install.refresh, onClick: refresh },
  });
}

// The rest of the update bar loads only when a new version is waiting (keeps pages under their JS budget).
function offerUpdate(): void {
  void import('../update-bar').then(({ offerUpdate: offer }) => offer(showBar)).catch(() => {});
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
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (registration?.waiting) offerUpdate();
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!serwist) return;
    serwist.addEventListener('waiting', offerUpdate);
    return () => serwist.removeEventListener('waiting', offerUpdate);
  }, [serwist]);

  return null;
}
