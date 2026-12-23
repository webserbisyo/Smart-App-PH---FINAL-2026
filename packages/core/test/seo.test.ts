import { describe, expect, it } from 'vitest';
import { SHOP_PACKS } from '../src/demo/packs/index.js';
import {
  jsonLdText,
  openingHoursLd,
  platformJsonLd,
  seoWords,
  shopJsonLd,
  type JsonLd,
  type JsonValue,
} from '../src/seo.js';

const ORIGIN = 'https://shop.webserbisyo.com';

function ldFor(slug: keyof typeof SHOP_PACKS): JsonLd {
  const pack = SHOP_PACKS[slug];
  return shopJsonLd({
    storefront: pack.storefront,
    catalog: pack.catalog,
    url: `https://${slug}.webserbisyo.com/`,
    catalogUrl: `https://${slug}.webserbisyo.com/menu`,
    origin: ORIGIN,
  });
}

function obj(value: JsonValue | undefined): JsonLd {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  throw new Error('not an object');
}

function list(value: JsonValue | undefined): JsonValue[] {
  if (Array.isArray(value)) return value;
  throw new Error('not a list');
}

describe('shop structured data (T213)', () => {
  it('a food shop is a FoodEstablishment with its menu, sections and peso prices', () => {
    const ld = ldFor('kanto-smash');
    expect(ld['@type']).toBe('FoodEstablishment');
    expect(ld['name']).toBe(SHOP_PACKS['kanto-smash'].storefront.info.name);
    const menu = obj(ld['hasMenu']);
    expect(menu['@type']).toBe('Menu');
    const sections = list(menu['hasMenuSection']);
    expect(sections.length).toBeGreaterThan(0);
    const first = obj(list(obj(sections[0])['hasMenuItem'])[0]);
    expect(first['@type']).toBe('MenuItem');
    const offer = obj(first['offers']);
    expect(offer['priceCurrency']).toBe('PHP');
    expect(String(offer['price'])).toMatch(/^\d+\.\d{2}$/);
    expect(ld['hasOfferCatalog']).toBeUndefined();
  });

  it('a retail shop is a Store with a product list, never a menu', () => {
    const ld = ldFor('tala-apparel');
    expect(ld['@type']).toBe('Store');
    expect(ld['hasMenu']).toBeUndefined();
    const catalog = obj(ld['hasOfferCatalog']);
    const section = obj(list(catalog['itemListElement'])[0]);
    const offer = obj(list(section['itemListElement'])[0]);
    expect(obj(offer['itemOffered'])['@type']).toBe('Product');
  });

  it('pictures are full addresses', () => {
    const ld = ldFor('kanto-smash');
    for (const image of list(ld['image'])) expect(String(image)).toMatch(/^https:\/\//);
  });

  it('leaves the address and map pin out when the owner hides the address', () => {
    const pack = SHOP_PACKS['kanto-smash'];
    const hidden = {
      ...pack.storefront,
      info: {
        ...pack.storefront.info,
        contact: {
          ...pack.storefront.info.contact,
          address: 'Somewhere St.',
          pin: { lat: 14.6, lng: 121.1 },
          showAddress: false,
        },
      },
    };
    const ld = shopJsonLd({
      storefront: hidden,
      catalog: pack.catalog,
      url: 'https://kanto-smash.webserbisyo.com/',
      catalogUrl: 'https://kanto-smash.webserbisyo.com/menu',
      origin: ORIGIN,
    });
    expect(ld['address']).toBeUndefined();
    expect(ld['geo']).toBeUndefined();
    const shown = shopJsonLd({
      storefront: {
        ...hidden,
        info: { ...hidden.info, contact: { ...hidden.info.contact, showAddress: true } },
      },
      catalog: pack.catalog,
      url: 'https://kanto-smash.webserbisyo.com/',
      catalogUrl: 'https://kanto-smash.webserbisyo.com/menu',
      origin: ORIGIN,
    });
    expect(obj(shown['address'])['addressCountry']).toBe('PH');
    expect(obj(shown['geo'])['latitude']).toBe(14.6);
  });

  it('never claims star ratings', () => {
    expect(JSON.stringify(ldFor('kanto-smash'))).not.toMatch(/aggregateRating|reviewRating/);
  });
});

describe('opening hours', () => {
  it('groups days with the same hours and writes midnight as 23:59', () => {
    const ld = openingHoursLd([
      { day: 1, open: '08:00', close: '20:00' },
      { day: 2, open: '08:00', close: '20:00' },
      { day: 6, open: '10:00', close: '24:00' },
    ]);
    expect(ld).toEqual([
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['https://schema.org/Monday', 'https://schema.org/Tuesday'],
        opens: '08:00',
        closes: '20:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['https://schema.org/Saturday'],
        opens: '10:00',
        closes: '23:59',
      },
    ]);
  });
});

describe('platform structured data and words', () => {
  it('lists the organisation, the site and the Starter offer in pesos', () => {
    const ld = platformJsonLd(
      'https://shop.webserbisyo.com/',
      'https://shop.webserbisyo.com/logo.png',
    );
    const graph = list(ld['@graph']).map(obj);
    expect(graph.map((node) => node['@type'])).toEqual([
      'Organization',
      'WebSite',
      'SoftwareApplication',
    ]);
    expect(obj(graph[2]?.['offers'])['priceCurrency']).toBe('PHP');
    // Never the founder's own name on a public page (2026-12-14).
    expect(JSON.stringify(ld)).toContain('Smart App PH');
  });

  it('a shop description fits a search result and ends a tagline with a full stop', () => {
    const text = seoWords.shopDescription(
      'Kanto Smash',
      'Smashed fresh, served hot sa kanto',
      'Menu',
    );
    expect(text.startsWith('Smashed fresh, served hot sa kanto. Order from Kanto Smash')).toBe(
      true,
    );
    expect(seoWords.shopDescription('A', 'x'.repeat(300), 'Menu').length).toBeLessThanOrEqual(155);
  });

  it('escapes "<" so shop words cannot close the script', () => {
    expect(jsonLdText({ name: '</script><b>' })).toBe('{"name":"\\u003c/script>\\u003cb>"}');
  });
});
