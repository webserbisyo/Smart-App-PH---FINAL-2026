// The storefront's server reads (launch phase 5): sample packs, or NestJS with Next's cache. A shop's pages
// are cached under the tag `shop:<slug>`; NestJS calls /api/revalidate after a menu, look or settings change
// (R8). Prices, stock and open or closed are still checked fresh by the phone and at checkout (T6).
import { cacheLife, cacheTag } from 'next/cache';
import {
  DEMO_SHOP_SLUGS,
  PLAN_TRIAL_DAYS,
  type OrderReceipt,
  type PublicShop,
} from '@smartapp/core';
import {
  getOrderReceiptForServer,
  getStorefrontForServer,
  readPlanOfferFromApi,
  readReceiptFromApi,
  readShopFromApi,
  readShopPreviewFromApi,
} from '@smartapp/data/server';
import { apiUrl, serverReadSecret, storefrontOnApi } from './env';

// The shops whose pages are built ahead, so a fresh tab never shows the loading frame (T251). The two sample shops
// made on staging exist only where shops come from NestJS.
const BUILT_AHEAD_SLUGS: readonly string[] = storefrontOnApi
  ? [...DEMO_SHOP_SLUGS, 'halo-dessert-bar', 'salu-salo']
  : DEMO_SHOP_SLUGS;

/** For generateStaticParams: the shops built ahead. Every other shop renders on its first visit. */
export function builtAheadShops(): { shop: string }[] {
  return BUILT_AHEAD_SLUGS.map((shop) => ({ shop }));
}

/** The cache tag of one shop's pages (the same words NestJS sends). */
export function shopTag(slug: string): string {
  return `shop:${slug}`;
}

/** The cache tag of the platform pages that show the free trial days (T261). */
export const PLAN_OFFER_TAG = 'plan-offer';

/**
 * T261: the free trial days from Super Admin › Setup for the platform home, Sample shops and Terms. Kept up to an
 * hour; PLAN_TRIAL_DAYS with sample data or when NestJS does not answer.
 */
export async function getTrialDays(): Promise<number> {
  'use cache';
  cacheTag(PLAN_OFFER_TAG);
  cacheLife('hours');
  if (!storefrontOnApi || !apiUrl) return PLAN_TRIAL_DAYS;
  const offer = await readPlanOfferFromApi({ apiUrl, secret: serverReadSecret });
  return offer?.trialDays ?? PLAN_TRIAL_DAYS;
}

/** A shop as its customers see it, or null (unknown, pending or suspended: the page shows Not found). */
export async function getShop(slug: string): Promise<PublicShop | null> {
  'use cache';
  cacheTag(shopTag(slug));
  if (!storefrontOnApi || !apiUrl) return getStorefrontForServer(slug);
  return readShopFromApi(slug, { apiUrl, secret: serverReadSecret });
}

/** One order's receipt for the first paint; the phone keeps it fresh. Never cached. */
export async function getReceipt(slug: string, token: string): Promise<OrderReceipt | null> {
  if (!storefrontOnApi || !apiUrl) return getOrderReceiptForServer(slug, token);
  return readReceiptFromApi(slug, token, { apiUrl, secret: serverReadSecret });
}

/**
 * The Editor's preview (T72): with the API and a preview token, the draft (a shop still setting up too);
 * otherwise the shop as customers see it. Never cached.
 */
export async function getPreviewShop(
  slug: string,
  token: string | null,
): Promise<PublicShop | null> {
  if (storefrontOnApi && apiUrl && token) {
    return readShopPreviewFromApi(slug, token, { apiUrl, secret: serverReadSecret });
  }
  return getShop(slug);
}
