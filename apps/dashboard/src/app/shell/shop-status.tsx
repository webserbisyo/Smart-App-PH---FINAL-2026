import * as React from 'react';
import { closedTodayReason, imageSources, openState, openStateText } from '@smartapp/core';
import { useStorefront } from '@smartapp/data';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { cn } from 'cn';
import { env } from '../env.js';
import { useNow } from '../orders/use-now.js';
import type { CurrentShop } from '../shop.js';

/**
 * The line under the shop's name (T132 U1, T192): the same words customers see, "Open until 11 PM", "Busy ·
 * back 3:40 PM", "Closed · Opens 5 AM" or "Not taking orders right now", with a dot in the same colour.
 */
export function useShopStatus(slug: string): { text: string; tone: string; dot: string } | null {
  const storefront = useStorefront(slug);
  const now = useNow(30_000);
  const sf = storefront.data?.storefront;
  return React.useMemo(() => {
    if (!sf) return null;
    const state = openState(sf, now);
    const text = openStateText(state, now, closedTodayReason(sf, now));
    if (!state.paused && state.state === 'busy')
      return { text, tone: 'text-warning-text', dot: 'bg-warning' };
    if (!state.paused && state.state === 'open')
      return { text, tone: 'text-success-text', dot: 'bg-success' };
    return { text, tone: 'text-muted-foreground', dot: 'bg-muted-foreground' };
  }, [sf, now]);
}

export function ShopStatusLine({ slug, className }: { slug: string; className?: string }) {
  const status = useShopStatus(slug);
  if (!status) return null;
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', status.tone, className)}>
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', status.dot)} />
      <span className="truncate">{status.text}</span>
    </span>
  );
}

/** The shop's own logo (T192); Smart App PH's mark until the shop adds one. */
export function ShopMark({ shop, size = 'sm' }: { shop: CurrentShop; size?: 'sm' | 'md' | 'lg' }) {
  const logo = useStorefront(shop.slug).data?.storefront.info.logo ?? null;
  if (logo)
    return (
      <ShopLogo
        name={shop.name}
        src={imageSources(logo, env.VITE_STOREFRONT_URL)}
        size={size}
        className="shrink-0"
      />
    );
  return (
    <img
      src="/brand/smartappph-mark-gradient.webp"
      alt=""
      width={32}
      height={32}
      className={cn('aspect-square shrink-0', size === 'lg' ? 'size-14' : 'size-8')}
    />
  );
}
