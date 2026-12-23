// The live addresses search engines are sent to (T213, decision T105): every shop's main link is
// <slug>.webserbisyo.com, the platform pages live on shop.webserbisyo.com. Fixed here on purpose: a canonical
// link must name the live address from every build, and only these hosts are ever indexed.
import type { PublicShop } from '@smartapp/core';
import { SITE_URL_LIVE } from '@smartapp/data/env';
import { appEnv } from '@/env';
import { shopOfHost } from '@/features/shell/shop-address';

export const LIVE_SITE_URL = SITE_URL_LIVE;
export const LIVE_SHOP_DOMAIN = 'webserbisyo.com';
const LIVE_SITE_HOST = new URL(LIVE_SITE_URL).host;

/** A platform page on the live site: `/terms` → https://shop.webserbisyo.com/terms. */
export function platformUrl(path = '/'): string {
  return `${LIVE_SITE_URL}${path}`;
}

/** A shop page on the shop's own live address: (`kanto`, `/menu`) → https://kanto.webserbisyo.com/menu. */
export function shopUrl(slug: string, path = '/'): string {
  return `https://${slug}.${LIVE_SHOP_DOMAIN}${path}`;
}

/** A live address that search engines may index: shop.webserbisyo.com or a shop's own address. */
export function isLiveHost(host: string | null): boolean {
  if (!host) return false;
  const name = host.toLowerCase().replace(/:\d+$/, '');
  return name === LIVE_SITE_HOST || shopOfHost(name, LIVE_SHOP_DOMAIN) !== null;
}

/** Whether a live build may ask Google to index this shop: never sample or test shops (Q4). */
export function isIndexableShop(shop: PublicShop): boolean {
  return appEnv === 'production' && !shop.storefront.info.isDemo && !shop.storefront.info.isTest;
}
