'use client';

import { useEffect } from 'react';
import { words } from '@smartapp/core';
import { notify } from '@smartapp/ui/compositions/notify';
import { useShop } from '../../shell/components/shop-context';
import { isIosSafari, SPLASH_ID, SPLASH_MIN_MS } from '../install-rules';
import { isStandalone, warmHomeScreenIcon, watchInstall } from '../install-store';

// After the page's own pictures, so the icon never slows the first look.
const ICON_WARM_MS = 3000;

/**
 * Listens for Chrome's install prompt and says once when the shop lands on the home screen. Also tells the
 * installed app's splash the page is ready (T94): this runs once the page has hydrated, so the splash leaves
 * when a tap works. Without it (script failed) the splash still leaves after 3 s by CSS.
 */
export function InstallWatcher() {
  const { shop } = useShop();
  const name = shop.storefront.info.name;
  useEffect(() => {
    // Once per visit, nothing to undo; a wait below zero runs at once.
    setTimeout(
      () => document.getElementById(SPLASH_ID)?.setAttribute('data-ready', ''),
      SPLASH_MIN_MS - performance.now(),
    );
  }, []);
  useEffect(() => {
    // iPhone Safari only, not the installed app: the icon is ready before Add to Home Screen.
    if (!isIosSafari(navigator.userAgent) || isStandalone()) return;
    const timer = setTimeout(warmHomeScreenIcon, ICON_WARM_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(
    () => watchInstall(() => notify({ title: words.install.installed(name), tone: 'success' })),
    [name],
  );
  return null;
}
