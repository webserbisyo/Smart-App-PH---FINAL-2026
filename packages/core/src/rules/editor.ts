// Editor rules (decisions T72 to T75): what a draft holds, how it lands on the shop, and what changed since
// customers last saw the page. Pure functions, shared by the Editor, the preview page and the mock.
import type { EditorLive, EditorSection, StorefrontContent } from '../schemas/editor.js';
import type { FontPair, LogoBackground, LogoShape, ShopSurface } from '../schemas/enums.js';
import type { Banner, PublicShop, SectionSwitches, Storefront } from '../schemas/storefront.js';
import { DEFAULT_OPENING } from '../schemas/storefront.js';
import { DEFAULT_BRAND_COLOR, hexToOklch } from './palette.js';

export type SectionSwitchKey = keyof SectionSwitches;

// Which switches each Editor part turns on or off. The Shop info card is one part with two switches
// (hours and contact); the logo, the colours and what is inside Shop info are always on.
const SECTION_SWITCHES: Record<EditorSection, readonly SectionSwitchKey[]> = {
  brand: [],
  colours: [],
  fonts: [],
  opening: [],
  banners: ['banners'],
  announcement: ['announcement'],
  rewards: ['rewards'],
  categories: ['categories'],
  bestSellers: ['bestSellers'],
  favourites: ['favourites'],
  info: ['hours', 'contact'],
  cover: [],
  about: ['about'],
  hours: [],
  contact: [],
  membersCount: ['membersCount'],
};

export function sectionSwitchKeys(section: EditorSection): readonly SectionSwitchKey[] {
  return SECTION_SWITCHES[section];
}

/** On when any of its switches is on; null for a part that is always shown (logo and colours). */
export function sectionIsOn(content: StorefrontContent, section: EditorSection): boolean | null {
  const keys = SECTION_SWITCHES[section];
  if (keys.length === 0) return null;
  return keys.some((key) => content.look.sections[key]);
}

/** Turns one Editor part on or off (both switches for the Shop info card). */
export function withSection(
  content: StorefrontContent,
  section: EditorSection,
  on: boolean,
): StorefrontContent {
  const sections = { ...content.look.sections };
  for (const key of SECTION_SWITCHES[section]) sections[key] = on;
  return { ...content, look: { ...content.look, sections } };
}

/** The part of a shop's storefront the Editor changes. */
export function contentOf(storefront: Storefront): StorefrontContent {
  return structuredClone({
    logo: storefront.info.logo,
    tagline: storefront.info.tagline,
    about: storefront.info.about,
    look: storefront.look,
  });
}

/** The storefront with a draft put on it: what the preview shows and what Publish saves. */
export function applyContent(storefront: Storefront, content: StorefrontContent): Storefront {
  const next = structuredClone(storefront);
  next.info.logo = content.logo;
  next.info.tagline = content.tagline;
  next.info.about = content.about;
  next.look = structuredClone(content.look);
  return next;
}

/** The shop with what the live panels hold put on it (T208), so the preview shows it before Save. */
export function applyLive(shop: PublicShop, live: EditorLive): PublicShop {
  const { storefront, catalog } = shop;
  const place = new Map((live.categoryIds ?? []).map((id, index) => [id, index]));
  const last = place.size;
  const picked = live.bestSellerIds ? new Set(live.bestSellerIds) : null;
  return {
    storefront: {
      ...storefront,
      info: {
        ...storefront.info,
        name: live.name ?? storefront.info.name,
        contact: live.contact ?? storefront.info.contact,
      },
      hours: live.hours ?? storefront.hours,
      closures: live.closures ?? storefront.closures,
      stampCard: live.stampCard ?? storefront.stampCard,
    },
    catalog: {
      ...catalog,
      categories: live.categoryIds
        ? [...catalog.categories]
            .sort((a, b) => (place.get(a.id) ?? last) - (place.get(b.id) ?? last))
            .map((category, sort) => ({ ...category, sort }))
        : catalog.categories,
      items: picked
        ? catalog.items.map((item) => ({ ...item, featured: picked.has(item.id) }))
        : catalog.items,
    },
  };
}

// Stable JSON with sorted keys, so two drafts built in a different order still compare equal.
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function sameContent(a: StorefrontContent, b: StorefrontContent): boolean {
  return stable(a) === stable(b);
}

export type EditorChange =
  | { kind: 'logo'; how: 'added' | 'removed' | 'changed' }
  | { kind: 'tagline' }
  | { kind: 'about' }
  | { kind: 'brandColor'; to: string }
  | { kind: 'surface'; from: ShopSurface; to: ShopSurface }
  | { kind: 'pageColor'; to: string | null }
  | { kind: 'cardColor'; to: string | null }
  | { kind: 'logoShape'; to: LogoShape }
  | { kind: 'logoBackground'; to: LogoBackground }
  | { kind: 'fontPair'; to: FontPair }
  | { kind: 'opening' }
  | { kind: 'banners'; from: number; to: number }
  | { kind: 'bannerSeconds'; to: number }
  | { kind: 'cover'; how: 'added' | 'removed' | 'changed' }
  | { kind: 'announcement'; how: 'added' | 'removed' | 'changed' }
  | { kind: 'section'; section: SectionSwitchKey; on: boolean };

function how(before: unknown, after: unknown): 'added' | 'removed' | 'changed' {
  if (before === null) return 'added';
  if (after === null) return 'removed';
  return 'changed';
}

/** What Publish will change, in page order (E2). Empty when the draft is what customers see. */
export function editorChanges(
  published: StorefrontContent,
  draft: StorefrontContent,
): EditorChange[] {
  const out: EditorChange[] = [];
  const a = published.look;
  const b = draft.look;
  if (published.logo !== draft.logo)
    out.push({ kind: 'logo', how: how(published.logo, draft.logo) });
  if (a.brandColor.toLowerCase() !== b.brandColor.toLowerCase())
    out.push({ kind: 'brandColor', to: b.brandColor });
  if (a.surface !== b.surface) out.push({ kind: 'surface', from: a.surface, to: b.surface });
  if ((a.pageColor ?? '').toLowerCase() !== (b.pageColor ?? '').toLowerCase())
    out.push({ kind: 'pageColor', to: b.pageColor });
  if ((a.cardColor ?? '').toLowerCase() !== (b.cardColor ?? '').toLowerCase())
    out.push({ kind: 'cardColor', to: b.cardColor });
  if (a.logoShape !== b.logoShape) out.push({ kind: 'logoShape', to: b.logoShape });
  if (a.logoBackground !== b.logoBackground)
    out.push({ kind: 'logoBackground', to: b.logoBackground });
  if (a.fontPair !== b.fontPair) out.push({ kind: 'fontPair', to: b.fontPair });
  if (stable(a.opening) !== stable(b.opening)) out.push({ kind: 'opening' });
  if ((published.tagline ?? '') !== (draft.tagline ?? '')) out.push({ kind: 'tagline' });
  if (stable(a.banners) !== stable(b.banners))
    out.push({ kind: 'banners', from: a.banners.length, to: b.banners.length });
  if (a.bannerSeconds !== b.bannerSeconds && b.banners.length > 1)
    out.push({ kind: 'bannerSeconds', to: b.bannerSeconds });
  if (stable(a.cover) !== stable(b.cover)) out.push({ kind: 'cover', how: how(a.cover, b.cover) });
  if (stable(a.announcement) !== stable(b.announcement))
    out.push({ kind: 'announcement', how: how(a.announcement, b.announcement) });
  if ((published.about ?? '') !== (draft.about ?? '')) out.push({ kind: 'about' });
  for (const [key, on] of Object.entries(b.sections)) {
    const sectionKey = SECTION_KEYS.find((k) => k === key);
    if (!sectionKey || a.sections[sectionKey] === on) continue;
    // One switch in the Editor moves both, so it reads as one change.
    if (sectionKey === 'contact' && a.sections.hours !== b.sections.hours) continue;
    out.push({ kind: 'section', section: sectionKey, on });
  }
  return out;
}

/** The draft with one change of the Publish list taken back to what customers see now (T207). */
export function undoChange(
  published: StorefrontContent,
  draft: StorefrontContent,
  change: EditorChange,
): StorefrontContent {
  const live = published.look;
  const look = { ...draft.look };
  switch (change.kind) {
    case 'logo':
      return { ...draft, logo: published.logo };
    case 'tagline':
      return { ...draft, tagline: published.tagline };
    case 'about':
      return { ...draft, about: published.about };
    case 'section': {
      look.sections = { ...look.sections };
      const keys: readonly SectionSwitchKey[] =
        change.section === 'hours' ? ['hours', 'contact'] : [change.section];
      for (const key of keys) look.sections[key] = live.sections[key];
      break;
    }
    case 'brandColor':
      look.brandColor = live.brandColor;
      break;
    // Light or dark follows the page colour, so the two go back together.
    case 'surface':
    case 'pageColor':
      look.surface = live.surface;
      look.pageColor = live.pageColor;
      break;
    case 'cardColor':
      look.cardColor = live.cardColor;
      break;
    case 'logoShape':
      look.logoShape = live.logoShape;
      break;
    case 'logoBackground':
      look.logoBackground = live.logoBackground;
      break;
    case 'fontPair':
      look.fontPair = live.fontPair;
      break;
    case 'opening':
      look.opening = live.opening;
      break;
    case 'banners':
      look.banners = live.banners;
      break;
    case 'bannerSeconds':
      look.bannerSeconds = live.bannerSeconds;
      break;
    case 'cover':
      look.cover = live.cover;
      break;
    case 'announcement':
      look.announcement = live.announcement;
      break;
  }
  return { ...draft, look };
}

export const BANNER_FIELDS = ['title', 'description', 'ref', 'link', 'alt'] as const;
export type BannerField = (typeof BANNER_FIELDS)[number];

/** When only one thing on one banner changed, which banner and what; null for anything bigger. */
export function oneBannerChange(
  before: readonly Banner[],
  after: readonly Banner[],
): { index: number; field: BannerField } | null {
  if (before.length !== after.length) return null;
  const found = after.flatMap((banner, index) =>
    BANNER_FIELDS.filter((field) => stable(before[index]?.[field]) !== stable(banner[field])).map(
      (field) => ({ index, field }),
    ),
  );
  return found.length === 1 ? (found[0] ?? null) : null;
}

/** What a shop page needs before it is worth sharing (T207), most useful first. */
export const READY_PARTS = [
  'logo',
  'cover',
  'phone',
  'banners',
  'hours',
  'chat',
  'address',
  'bestSellers',
  'about',
] as const;
export type ReadyPart = (typeof READY_PARTS)[number];

/** Where each one is added. */
export const READY_SECTION: Record<ReadyPart, EditorSection> = {
  logo: 'brand',
  cover: 'cover',
  phone: 'contact',
  banners: 'banners',
  hours: 'hours',
  chat: 'contact',
  address: 'contact',
  bestSellers: 'bestSellers',
  about: 'about',
};

/** The parts still empty. The look comes from the draft, the rest from the saved shop. */
export function missingParts(content: StorefrontContent, shop: PublicShop): ReadyPart[] {
  const { contact } = shop.storefront.info;
  const has: Record<ReadyPart, boolean> = {
    logo: content.logo !== null,
    cover: content.look.cover !== null,
    phone: contact.phone !== null,
    banners: content.look.banners.length > 0,
    hours: shop.storefront.hours.length > 0,
    chat: contact.messengerUsername !== null || contact.facebookUrl !== null,
    address: contact.address !== null,
    bestSellers: shop.catalog.items.some((item) => item.featured && item.status === 'active'),
    about: (content.about ?? '').trim() !== '',
  };
  return READY_PARTS.filter((part) => !has[part]);
}

const SECTION_KEYS: readonly SectionSwitchKey[] = [
  'banners',
  'announcement',
  'rewards',
  'favourites',
  'categories',
  'bestSellers',
  'about',
  'hours',
  'contact',
  'membersCount',
];

export const COLOUR_FAMILIES = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'grey',
  'black',
  'white',
] as const;
export type ColourFamily = (typeof COLOUR_FAMILIES)[number];

/** A plain name for a colour ("Red", "Brown"), so the owner never has to read a code. */
export function colourFamily(hex: string): ColourFamily {
  const c = hexToOklch(hex);
  if (!c) return 'grey';
  if (c.c < 0.03) {
    if (c.l >= 0.92) return 'white';
    if (c.l <= 0.25) return 'black';
    return 'grey';
  }
  const h = c.h;
  // OKLCH hues: pure red sits near 29, pink and magenta from 320 round to 360.
  if (h >= 35 && h < 95 && c.l < 0.55) return 'brown';
  if (h < 34) return 'red';
  if (h < 75) return 'orange';
  if (h < 115) return 'yellow';
  if (h < 165) return 'green';
  if (h < 215) return 'teal';
  if (h < 285) return 'blue';
  if (h < 320) return 'purple';
  return 'pink';
}

/**
 * A new shop's first look (sign-up, T89/T108): the colour picked on step 2 (or the default blue), no
 * banners yet, and every section on except the members count, which only shows once there are members.
 * Draft and published both start here, so the Editor opens with nothing to publish.
 */
export function newShopContent(brandColor: string | null): StorefrontContent {
  return {
    logo: null,
    tagline: null,
    about: null,
    look: {
      brandColor: brandColor ?? DEFAULT_BRAND_COLOR,
      surface: 'light',
      pageColor: null,
      cardColor: null,
      logoShape: 'circle',
      logoBackground: 'soft',
      fontPair: 'malinaw',
      banners: [],
      bannerSeconds: 5,
      cover: null,
      announcement: null,
      sections: {
        banners: true,
        announcement: true,
        rewards: true,
        favourites: true,
        categories: true,
        bestSellers: true,
        about: true,
        hours: true,
        contact: true,
        membersCount: false,
      },
      opening: { ...DEFAULT_OPENING },
    },
  };
}
