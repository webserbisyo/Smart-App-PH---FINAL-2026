import {
  ClockIcon,
  FileTextIcon,
  FlameIcon,
  HeartIcon,
  ImageIcon,
  ImagesIcon,
  InfoIcon,
  LayoutGridIcon,
  MegaphoneIcon,
  PaletteIcon,
  PhoneIcon,
  SmartphoneIcon,
  StampIcon,
  StoreIcon,
  TypeIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  colourFamily,
  editorWords,
  manilaDate,
  openingColours,
  todayHoursText,
  type EditorSection,
  type PreviewPage,
  type PublicShop,
  type StorefrontContent,
} from '@smartapp/core';

const S = editorWords.partStatus;

// The style first, then the page from top to bottom, then what is inside Shop info (decisions T72, T207).
export const PART_GROUPS = [
  { id: 'style', parts: ['brand', 'colours', 'fonts', 'opening'] },
  {
    id: 'home',
    parts: [
      'banners',
      'announcement',
      'rewards',
      'categories',
      'bestSellers',
      'favourites',
      'membersCount',
      'info',
    ],
  },
  { id: 'info', parts: ['cover', 'about', 'hours', 'contact'] },
] as const satisfies readonly { id: string; parts: readonly EditorSection[] }[];

export const PART_ICONS: Record<EditorSection, LucideIcon> = {
  brand: StoreIcon,
  colours: PaletteIcon,
  fonts: TypeIcon,
  opening: SmartphoneIcon,
  banners: ImagesIcon,
  announcement: MegaphoneIcon,
  rewards: StampIcon,
  categories: LayoutGridIcon,
  bestSellers: FlameIcon,
  favourites: HeartIcon,
  membersCount: UsersIcon,
  info: InfoIcon,
  cover: ImageIcon,
  about: FileTextIcon,
  hours: ClockIcon,
  contact: PhoneIcon,
};

const STYLE_PARTS: readonly EditorSection[] = PART_GROUPS[0].parts;
const INFO_PARTS: readonly EditorSection[] = PART_GROUPS[2].parts;

export function isStylePart(section: EditorSection | null): boolean {
  return section !== null && STYLE_PARTS.includes(section);
}

/** The page that shows a part: the look shows on every page, so it stays where the owner is. */
export function pageForPart(section: EditorSection, current: PreviewPage): PreviewPage {
  if (INFO_PARTS.includes(section)) return 'about';
  return isStylePart(section) && section !== 'opening' ? current : 'home';
}

/** How a part goes live (T207): with Publish, on its own Save, or the moment it moves. */
export function partTag(section: EditorSection): keyof typeof editorWords.tag | null {
  switch (section) {
    case 'rewards':
    case 'bestSellers':
    case 'hours':
    case 'contact':
      return 'live';
    case 'categories':
      return 'now';
    // Only a way to the parts inside it.
    case 'info':
      return null;
    default:
      return 'publish';
  }
}

/** The colour's plain name, e.g. "Red", for the list and the change list. */
export function colourName(hex: string): string {
  return editorWords.colours[colourFamily(hex)];
}

export interface PartNote {
  text: string;
  // Something customers would miss: shown in amber.
  missing: boolean;
}

const missing = (text: string): PartNote => ({ text, missing: true });
const quiet = (text: string): PartNote => ({ text, missing: false });

/** What stands beside a part in the list: what it is set to, or that something is missing; often nothing. */
export function partNote(
  section: EditorSection,
  content: StorefrontContent,
  shop: PublicShop | undefined,
  now: string | null,
): PartNote | null {
  const look = content.look;
  switch (section) {
    case 'brand':
      return content.logo ? null : missing(S.add);
    case 'colours':
      return quiet(S.colours(colourName(look.brandColor), editorWords.surfaces[look.surface]));
    case 'fonts':
      return quiet(editorWords.brand.fontPairs[look.fontPair].name);
    case 'opening':
      return quiet(
        S.opening(
          colourName(openingColours(look).background),
          editorWords.opening.motions[look.opening.motion],
        ),
      );
    case 'banners':
      return look.banners.length > 0 ? null : missing(S.empty);
    case 'announcement':
      return look.announcement ? null : missing(S.empty);
    case 'rewards':
      return stampCardOff(shop) ? quiet(S.cardOff) : null;
    case 'categories':
      return shop && shop.catalog.categories.length === 0 ? missing(S.empty) : null;
    case 'bestSellers':
      return shop && !shop.catalog.items.some((i) => i.featured) ? missing(S.empty) : null;
    case 'cover':
      return look.cover ? null : missing(S.add);
    case 'about':
      return (content.about ?? '').trim() ? null : missing(S.add);
    case 'hours': {
      if (!shop || !now) return null;
      const { hours, closures } = shop.storefront;
      if (hours.length === 0) return missing(S.add);
      const today = manilaDate(now);
      return quiet(
        closures.some((c) => c.date === today)
          ? S.closedToday
          : todayHoursText({ hours, closures }, today),
      );
    }
    case 'contact':
      return shop && !shop.storefront.info.contact.phone ? missing(S.add) : null;
    case 'favourites':
    case 'membersCount':
    case 'info':
      return null;
  }
}

/** The stamp card part can only be shown while the card is on in Members. */
export function stampCardOff(shop: PublicShop | undefined): boolean {
  return shop?.storefront.stampCard.status === 'off';
}
