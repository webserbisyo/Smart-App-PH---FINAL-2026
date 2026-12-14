import { describe, expect, it } from 'vitest';
import { withExamples } from '../src/demo/examples.js';
import { SHOP_PACKS } from '../src/demo/packs/index.js';
import { PublicShopSchema, type PublicShop } from '../src/schemas/storefront.js';

// A new shop: its own name and colour, nothing else filled in yet.
function newShop(kind: 'food' | 'retail'): PublicShop {
  const pack = SHOP_PACKS[kind === 'food' ? 'lola-remy' : 'aqualinis'];
  return PublicShopSchema.parse({
    storefront: {
      ...pack.storefront,
      slug: 'juan-cafe',
      info: { ...pack.storefront.info, name: 'Juan Cafe', kind, isDemo: false, logo: null },
      look: { ...pack.storefront.look, banners: [], announcement: null },
      stampCard: { ...pack.storefront.stampCard, status: 'off' },
    },
    catalog: { categories: [], items: [], optionGroups: [] },
  });
}

describe('Editor preview examples (T166)', () => {
  it('fills every empty part from a sample shop of the same kind, keeping the shop’s own look', () => {
    const shop = newShop('food');
    const { shop: filled, parts } = withExamples(shop);
    expect(parts).toEqual(['banners', 'announcement', 'catalog', 'stampCard']);
    expect(filled.storefront.info.name).toBe('Juan Cafe');
    expect(filled.storefront.look.brandColor).toBe(shop.storefront.look.brandColor);
    expect(filled.catalog.items.length).toBeGreaterThan(0);
    expect(filled.storefront.look.announcement?.endsAt).toBeNull();
    expect(PublicShopSchema.safeParse(filled).success).toBe(true);
  });

  it('never replaces what the owner already has', () => {
    const shop = newShop('retail');
    const own = withExamples(shop).shop;
    const { shop: again, parts } = withExamples(own);
    expect(parts).toEqual([]);
    expect(again).toEqual(own);
  });

  it('drops banner buttons when the products are the owner’s own', () => {
    const shop = newShop('food');
    const withItems: PublicShop = { ...shop, catalog: SHOP_PACKS['lola-remy'].catalog };
    const { shop: filled, parts } = withExamples(withItems);
    expect(parts).toEqual(['banners', 'announcement']);
    expect(filled.storefront.look.banners.every((b) => b.link === undefined)).toBe(true);
    expect(filled.storefront.stampCard.status).toBe('off');
  });
});
