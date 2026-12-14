import type { ShopKind } from '../schemas/demo-shop.js';
import type { Announcement, PublicShop } from '../schemas/storefront.js';
import type { ShopPack } from '../schemas/shop-pack.js';
import { KANTO_SMASH_PACK } from './packs/kanto-smash.js';
import { TALA_APPAREL_PACK } from './packs/tala-apparel.js';

// Example content for the Editor preview (T166): a new shop's empty parts are filled from a sample shop of
// the same kind, so the owner sees what each part looks like. Only the preview uses it: never saved, never
// published, never shown to customers.

// Only these two packs are imported, so the preview page carries 2 sample shops, not all 5.
export const EXAMPLE_PACK_BY_KIND: Readonly<Record<ShopKind, ShopPack>> = {
  food: KANTO_SMASH_PACK,
  retail: TALA_APPAREL_PACK,
};

// One announcement that suits any shop (the sample shops' own are dated or local).
const EXAMPLE_ANNOUNCEMENT: Announcement = {
  text: 'Free delivery this week for orders of ₱500 or more.',
  tone: 'success',
  endsAt: null,
};

export const EXAMPLE_PARTS = ['banners', 'announcement', 'catalog', 'stampCard'] as const;
export type ExamplePart = (typeof EXAMPLE_PARTS)[number];

export interface WithExamples {
  shop: PublicShop;
  /** The parts that show examples, in page order; empty when the shop has its own everywhere. */
  parts: ExamplePart[];
}

/**
 * Fills only the parts the shop has left empty. The shop's own name, logo, colours, hours and contact always
 * stay. A banner's button and the stamp card's prize point at sample products, so they come only when the
 * products are examples too.
 */
export function withExamples(shop: PublicShop): WithExamples {
  const pack = EXAMPLE_PACK_BY_KIND[shop.storefront.info.kind];
  const parts: ExamplePart[] = [];
  const look = { ...shop.storefront.look };
  let catalog = shop.catalog;
  let stampCard = shop.storefront.stampCard;

  const catalogEmpty = shop.catalog.items.length === 0;
  if (catalogEmpty) {
    catalog = {
      categories: pack.catalog.categories,
      items: pack.catalog.items,
      optionGroups: pack.catalog.optionGroups,
    };
  }

  if (look.banners.length === 0 && pack.storefront.look.banners.length > 0) {
    // Without the sample products a banner's button would point at nothing, so it keeps only its words.
    look.banners = pack.storefront.look.banners.map((banner) =>
      catalogEmpty
        ? banner
        : {
            ref: banner.ref,
            alt: banner.alt,
            ...(banner.title ? { title: banner.title } : {}),
            ...(banner.description ? { description: banner.description } : {}),
          },
    );
    parts.push('banners');
  }
  if (!look.announcement) {
    look.announcement = EXAMPLE_ANNOUNCEMENT;
    parts.push('announcement');
  }
  if (catalogEmpty) parts.push('catalog');
  if (catalogEmpty && stampCard.status === 'off') {
    stampCard = pack.storefront.stampCard;
    parts.push('stampCard');
  }

  return {
    shop: { storefront: { ...shop.storefront, look, stampCard }, catalog },
    parts,
  };
}
