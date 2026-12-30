// Search and share (T213): the words search engines and link previews show, and the structured data
// (schema.org JSON-LD) that tells Google, Bing and AI search what a shop sells, where it is and when it is
// open. Built only from what the page itself shows. Server only: the shop pages' JS never imports this file.
import { imageUrl } from './media.js';
import { PLATFORM_CONTACT_EMAIL } from './legal-words.js';
import { PLAN_CATALOG } from './rules/platform.js';
import { formatPeso } from './rules/money.js';
import type { Catalog, Item } from './schemas/catalog.js';
import type { OpeningRange, Storefront } from './schemas/storefront.js';
import { vocab } from './words.js';

/** A JSON value, so the structured data is typed without casts. */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonLd = { [key: string]: JsonValue };

// Search results cut a description at about 155 characters.
const DESCRIPTION_MAX = 155;

function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function clip(text: string, max = DESCRIPTION_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 60 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`;
}

export const seoWords = {
  platformName: 'Smart App PH',
  platformBrand: 'Smart App PH by Webserbisyo',
  // The landing page (T213): what we sell, in the words owners search with.
  landingTitle: 'Smart App PH · Ordering app with a stamp card for Philippine shops',
  landingDescription: (price: string, days: number) =>
    `Your own ordering app with a stamp card built in, for food and retail shops in the Philippines. ${price} a month, free for ${days} days. No cut per order.`,
  // The landing page's link preview picture.
  landingPictureLine: (price: string, days: number) =>
    `${price} a month · Free for ${days} days · No cut per order`,
  /** A shop's Home in search results and link previews. */
  shopTitle: (shop: string) => `${shop} · Order online`,
  // The line under the shop's name on its share picture (Messenger and Facebook link previews).
  sharePictureLine: 'Order online · Collect stamps',
  shopDescription: (shop: string, tagline: string | null, catalog: string) =>
    clip(
      tagline
        ? `${sentence(tagline)} Order from ${shop} online and collect stamps as a member.`
        : `Order from ${shop} online. See the ${catalog.toLowerCase()}, pay your way and collect stamps as a member.`,
    ),
} as const;

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Opening hours, one entry per time range; the ranges with the same times share an entry. */
export function openingHoursLd(hours: readonly OpeningRange[]): JsonLd[] {
  const byTimes = new Map<string, { opens: string; closes: string; days: string[] }>();
  for (const range of hours) {
    const key = `${range.open}-${range.close}`;
    const day = `https://schema.org/${WEEKDAY_NAMES[range.day]}`;
    const entry = byTimes.get(key);
    if (entry) entry.days.push(day);
    else byTimes.set(key, { opens: range.open, closes: range.close, days: [day] });
  }
  return [...byTimes.values()].map((entry) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: entry.days,
    opens: entry.opens,
    // schema.org writes the end of the day as 23:59.
    closes: entry.closes === '24:00' ? '23:59' : entry.closes,
  }));
}

/** The lowest price an item can be ordered at (its cheapest size), in centavos. */
function lowestPrice(item: Item): number {
  return Math.min(...item.variants.map((variant) => variant.price));
}

function amount(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

/** What a customer can order: active items, and sample items only in a sample shop. */
function shownItems(storefront: Storefront, catalog: Catalog): Item[] {
  return catalog.items.filter(
    (item) => item.status === 'active' && (!item.sample || storefront.info.isDemo),
  );
}

// A very long menu is cut so the page stays light; Google reads the menu page for the rest.
const ITEMS_MAX = 120;

function priceRange(items: readonly Item[]): string | null {
  if (items.length === 0) return null;
  const prices = items.map(lowestPrice);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? formatPeso(low) : `${formatPeso(low)}–${formatPeso(high)}`;
}

export interface ShopLdInput {
  storefront: Storefront;
  catalog: Catalog;
  /** The shop's canonical Home address and its menu page. */
  url: string;
  catalogUrl: string;
  /** The site that serves the sample shops' pictures, for full picture addresses. */
  origin: string;
}

/**
 * A shop as structured data: a food place with its menu, or a store with its products (from vocab(), never
 * by comparing the shop type). The address and map pin are left out unless the owner shows the address;
 * no star ratings (Google does not show a business's own reviews of itself).
 */
export function shopJsonLd({ storefront, catalog, url, catalogUrl, origin }: ShopLdInput): JsonLd {
  const { info } = storefront;
  const kind = vocab(info.kind);
  const items = shownItems(storefront, catalog).slice(0, ITEMS_MAX);
  const picture = (ref: string | null, width: number) => imageUrl(ref, width, origin);

  const itemLd = (item: Item): JsonLd => {
    const photo = picture(item.photos[0] ?? null, 800);
    const price = amount(lowestPrice(item));
    return kind.schema.catalog === 'menu'
      ? {
          '@type': 'MenuItem',
          name: item.name,
          ...(item.description ? { description: item.description } : {}),
          ...(photo ? { image: photo } : {}),
          offers: { '@type': 'Offer', price, priceCurrency: 'PHP' },
        }
      : {
          '@type': 'Offer',
          price,
          priceCurrency: 'PHP',
          itemOffered: {
            '@type': 'Product',
            name: item.name,
            ...(item.description ? { description: item.description } : {}),
            ...(photo ? { image: photo } : {}),
          },
        };
  };

  const sections = [...catalog.categories]
    .sort((a, b) => a.sort - b.sort)
    .map((category) => ({
      name: category.name,
      items: items.filter((item) => item.categoryId === category.id).map(itemLd),
    }))
    .filter((section) => section.items.length > 0);

  const catalogLd: JsonLd =
    kind.schema.catalog === 'menu'
      ? {
          hasMenu: {
            '@type': 'Menu',
            name: kind.catalog,
            url: catalogUrl,
            hasMenuSection: sections.map((section) => ({
              '@type': 'MenuSection',
              name: section.name,
              hasMenuItem: section.items,
            })),
          },
        }
      : {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: kind.catalog,
            url: catalogUrl,
            itemListElement: sections.map((section) => ({
              '@type': 'OfferCatalog',
              name: section.name,
              itemListElement: section.items,
            })),
          },
        };

  const { contact } = info;
  const logo = picture(info.logo, 512);
  const cover = picture(storefront.look.cover?.ref ?? null, 1200);
  const images = [cover, logo].filter((image): image is string => Boolean(image));
  const range = priceRange(items);
  const showPlace = contact.showAddress && Boolean(contact.address);
  const hours = openingHoursLd(storefront.hours);

  return {
    '@context': 'https://schema.org',
    '@type': kind.schema.type,
    '@id': `${url}#shop`,
    name: info.name,
    url,
    ...(info.about || info.tagline ? { description: info.about ?? info.tagline ?? '' } : {}),
    ...(logo ? { logo } : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(contact.phone ? { telephone: contact.phone } : {}),
    ...(showPlace && contact.address
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: contact.address,
            addressCountry: 'PH',
          },
        }
      : {}),
    ...(showPlace && contact.pin
      ? {
          geo: { '@type': 'GeoCoordinates', latitude: contact.pin.lat, longitude: contact.pin.lng },
        }
      : {}),
    ...(contact.facebookUrl ? { sameAs: [contact.facebookUrl] } : {}),
    ...(hours.length > 0 ? { openingHoursSpecification: hours } : {}),
    ...(range ? { priceRange: range } : {}),
    currenciesAccepted: 'PHP',
    ...catalogLd,
  };
}

export interface PlatformTagsInput {
  title: string;
  description: string;
  /** The page's own full address, for its canonical link. */
  url: string;
  picture: string;
}

/**
 * A platform page's search and link preview tags (T213, shared with the landing page in T214): its canonical
 * link, the share picture and the large X card. The shape is Next's Metadata; core does not import Next.
 */
export function platformTags({ title, description, url, picture }: PlatformTagsInput) {
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website' as const,
      locale: 'en_PH',
      siteName: seoWords.platformName,
      url,
      title,
      description,
      images: [picture],
    },
    twitter: {
      card: 'summary_large_image' as const,
      title,
      description,
      images: [picture],
    },
  };
}

/** The landing page as structured data: who we are, the site, and the app with the Starter price. */
export function platformJsonLd(siteUrl: string, logoUrl: string): JsonLd {
  const site = siteUrl.replace(/\/+$/, '');
  const org = `${site}/#organization`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': org,
        name: seoWords.platformName,
        alternateName: seoWords.platformBrand,
        url: `${site}/`,
        logo: logoUrl,
        email: PLATFORM_CONTACT_EMAIL,
        areaServed: 'PH',
      },
      {
        '@type': 'WebSite',
        '@id': `${site}/#website`,
        name: seoWords.platformName,
        url: `${site}/`,
        inLanguage: 'en-PH',
        publisher: { '@id': org },
      },
      {
        '@type': 'SoftwareApplication',
        name: seoWords.platformName,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web, Android, iOS',
        url: `${site}/`,
        offers: {
          '@type': 'Offer',
          name: 'Starter',
          price: amount(PLAN_CATALOG.starter.priceMonthly),
          priceCurrency: 'PHP',
        },
        publisher: { '@id': org },
      },
    ],
  };
}

/** Structured data as a script's text, safe inside HTML (a "<" in a shop's words can't end the script). */
export function jsonLdText(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
