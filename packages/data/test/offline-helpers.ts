import { createHash } from 'node:crypto';
import {
  OFFLINE_CAPS,
  OFFLINE_MAX_MS,
  PublicShopSchema,
  optionRef,
  variantRef,
  type OfflineDeviceIdentity,
  type OfflinePack,
  type OwnerOrderPayload,
  type PublicShop,
  type SignedPrice,
} from '@smartapp/core';
import { demoBasketLines } from '../src/mocks/activity';
import type { Clock, Hasher } from '../src/offline';
import { testStore } from './helpers';

export const TAG = 'A'.repeat(22);

/** Every size and add-on price of a shop, as the pack carries them (tags are made by the API in T177). */
export function packPrices(shop: PublicShop): SignedPrice[] {
  const prices: SignedPrice[] = [];
  for (const item of shop.catalog.items) {
    for (const v of item.variants) prices.push({ ref: variantRef(v.id), price: v.price, tag: TAG });
  }
  for (const g of shop.catalog.optionGroups) {
    for (const o of g.options) prices.push({ ref: optionRef(o.id), price: o.priceDelta, tag: TAG });
  }
  return prices;
}

export async function shopAndLines(slug: string, at: Date) {
  const { store } = testStore(at.toISOString());
  const shop = PublicShopSchema.parse(await store.storefront.getStorefront({ slug }));
  return { shop, lines: demoBasketLines(shop, at) };
}

export function packFor(shop: PublicShop, issuedAt: Date): OfflinePack {
  return {
    packId: 'p1',
    shopId: shop.storefront.slug,
    issuedAt: issuedAt.toISOString(),
    expiresAt: new Date(issuedAt.getTime() + OFFLINE_MAX_MS).toISOString(),
    shop,
    prices: packPrices(shop),
    members: [],
    caps: { ...OFFLINE_CAPS },
    planPaused: false,
    pro: true,
  };
}

export const DEVICE: OfflineDeviceIdentity = {
  deviceId: '11111111-1111-4111-8111-111111111111',
  label: 'A',
  armedAt: '2026-10-26T01:00:00.000Z',
  expiresAt: '2026-10-29T01:00:00.000Z',
};

export const nodeHasher: Hasher = async (text) => createHash('sha256').update(text).digest('hex');

export function walkIn(lines: OwnerOrderPayload['lines']): OwnerOrderPayload {
  return {
    type: 'walk_in',
    scheduledAt: null,
    lines,
    customer: { kind: 'guest', name: '', phone: null },
    delivery: null,
    deliveryFee: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    override: false,
  };
}

export function fixedClock(start: Date): Clock & { set(d: Date): void; advance(ms: number): void } {
  let now = start;
  return {
    now: () => now,
    offsetMs: () => 0,
    set(d) {
      now = d;
    },
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

let n = 0;
export const key = () => {
  n += 1;
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
};
