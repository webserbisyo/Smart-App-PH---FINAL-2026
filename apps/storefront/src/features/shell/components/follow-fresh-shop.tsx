'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { PublicShop } from '@smartapp/core';
import { qk, useQueryClient, useStorefront } from '@smartapp/data';

// Coming back twice within this is one read (focus and visibilitychange often fire together).
const WAKE_GAP_MS = 3000;

/** What the server draws into the page itself: colours and fonts, Home's sections and the Menu list. */
function drawnPart(shop: PublicShop): string {
  const { look, info, stampCard } = shop.storefront;
  return JSON.stringify([look, info, stampCard, shop.catalog]);
}

/**
 * The page follows the shop's latest look and menu (2026-12-07). The page can open from the phone's saved
 * copy, and an installed app that wakes up keeps the page it had; the shop is read again on open and on
 * coming back (every time, not only after the shop query's 30 s: an owner who publishes and comes straight
 * back must see it), and when the owner changed what the page draws, the page is drawn again from the
 * server (once per change, so a server that still answers the old shop never loops). Not in the Editor's
 * preview, which shows the draft.
 */
export function FollowFreshShop({ initialShop }: { initialShop: PublicShop }) {
  const router = useRouter();
  const slug = initialShop.storefront.slug;
  const fresh = useStorefront(slug).data;
  const client = useQueryClient();
  const asked = useRef<string | null>(null);
  const shown = drawnPart(initialShop);
  const latest = fresh ? drawnPart(fresh) : shown;

  // Back in the app or tab (an iPhone Home Screen app wakes with pageshow or visibilitychange).
  useEffect(() => {
    let last = 0;
    const onWake = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < WAKE_GAP_MS) return;
      last = Date.now();
      // The shop, its orders and the account again, like pull to refresh (R46).
      void client.invalidateQueries({ queryKey: qk.storefront(slug) });
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('pageshow', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('pageshow', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [client, slug]);

  useEffect(() => {
    if (latest === shown || asked.current === latest) return;
    asked.current = latest;
    router.refresh();
  }, [latest, shown, router]);

  return null;
}
