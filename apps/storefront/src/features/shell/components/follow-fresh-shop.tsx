'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { PublicShop } from '@smartapp/core';
import { useStorefront } from '@smartapp/data';

/** What the server draws into the page itself: colours and fonts, Home's sections and the Menu list. */
function drawnPart(shop: PublicShop): string {
  const { look, info, stampCard } = shop.storefront;
  return JSON.stringify([look, info, stampCard, shop.catalog]);
}

/**
 * The page follows the shop's latest look and menu (2026-12-07). The page can open from the phone's saved
 * copy, and an installed app that wakes up keeps the page it had; the shop is read again on open and on
 * coming back, and when the owner changed what the page draws, the page is drawn again from the server
 * (once per change, so a server that still answers the old shop never loops). Not in the Editor's preview,
 * which shows the draft.
 */
export function FollowFreshShop({ initialShop }: { initialShop: PublicShop }) {
  const router = useRouter();
  const fresh = useStorefront(initialShop.storefront.slug).data;
  const asked = useRef<string | null>(null);
  const shown = drawnPart(initialShop);
  const latest = fresh ? drawnPart(fresh) : shown;

  useEffect(() => {
    if (latest === shown || asked.current === latest) return;
    asked.current = latest;
    router.refresh();
  }, [latest, shown, router]);

  return null;
}
