import {
  editorWords,
  oneBannerChange,
  type EditorChange,
  type EditorSection,
  type StorefrontContent,
} from '@smartapp/core';
import { colourName } from './parts.js';

const C = editorWords.changes;
const P = editorWords.publish;
const SHORT = 40;

export interface ChangeRow {
  /** The part it belongs to, for its icon. */
  section: EditorSection;
  title: string;
  detail: string;
  /** The new photo, or the new colour, when that says it better than words. */
  photo?: string | null | undefined;
  colour?: string | undefined;
}

function short(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > SHORT ? `${line.slice(0, SHORT).trimEnd()}…` : line;
}

function textChange(before: string | null | undefined, after: string | null | undefined): string {
  if (!after?.trim()) return P.removed;
  if (!before?.trim()) return P.newText(short(after));
  return P.fromTo(short(before), short(after));
}

const colour = (hex: string) => `${colourName(hex)} ${hex.toUpperCase()}`;

/** One row of the Publish list (rule E2, T207): what changed, from what to what, and the new picture. */
export function changeRow(
  change: EditorChange,
  published: StorefrontContent,
  draft: StorefrontContent,
): ChangeRow {
  const before = published.look;
  const after = draft.look;
  switch (change.kind) {
    case 'logo':
      return {
        section: 'brand',
        title: C.logo,
        detail: change.how === 'removed' ? P.removed : C.newPhoto,
        photo: draft.logo,
      };
    case 'tagline':
      return {
        section: 'brand',
        title: C.tagline,
        detail: textChange(published.tagline, draft.tagline),
      };
    case 'about':
      return { section: 'about', title: C.about, detail: textChange(published.about, draft.about) };
    case 'brandColor':
      return {
        section: 'colours',
        title: C.brandColor,
        detail: P.fromTo(colour(before.brandColor), colour(change.to)),
        colour: change.to,
      };
    case 'surface':
      return {
        section: 'colours',
        title: C.surface,
        detail: P.fromTo(editorWords.surfaces[change.from], editorWords.surfaces[change.to]),
      };
    case 'pageColor':
      return {
        section: 'colours',
        title: C.pageColor,
        detail: P.fromTo(
          before.pageColor ? colour(before.pageColor) : C.plain,
          change.to ? colour(change.to) : C.plain,
        ),
        colour: change.to ?? undefined,
      };
    case 'cardColor':
      return {
        section: 'colours',
        title: C.cardColor,
        detail: P.fromTo(
          before.cardColor ? colour(before.cardColor) : C.followsPage,
          change.to ? colour(change.to) : C.followsPage,
        ),
        colour: change.to ?? undefined,
      };
    case 'logoShape':
      return {
        section: 'brand',
        title: C.logoShape,
        detail: P.fromTo(
          editorWords.brand.shapes[before.logoShape],
          editorWords.brand.shapes[change.to],
        ),
      };
    case 'logoBackground':
      return {
        section: 'brand',
        title: C.logoBackground,
        detail: P.fromTo(
          editorWords.brand.backgrounds[before.logoBackground],
          editorWords.brand.backgrounds[change.to],
        ),
      };
    case 'fontPair':
      return {
        section: 'fonts',
        title: C.fontPair,
        detail: P.fromTo(
          editorWords.brand.fontPairs[before.fontPair].name,
          editorWords.brand.fontPairs[change.to].name,
        ),
      };
    case 'opening':
      return { section: 'opening', title: C.opening, detail: C.openingDetail };
    case 'banners': {
      const one = oneBannerChange(before.banners, after.banners);
      if (one) {
        const was = before.banners[one.index];
        const now = after.banners[one.index];
        const words = one.field === 'title' || one.field === 'description' || one.field === 'alt';
        return {
          section: 'banners',
          title: C.bannerField[one.field](one.index + 1),
          detail:
            one.field === 'ref'
              ? C.newPhoto
              : one.field === 'link'
                ? C.bannerButton
                : words
                  ? textChange(was?.[one.field], now?.[one.field])
                  : C.bannersMixed,
          photo: now?.ref,
        };
      }
      return {
        section: 'banners',
        title: C.banners,
        detail:
          change.from === change.to
            ? C.bannersMixed
            : P.fromTo(String(change.from), String(change.to)),
        photo: after.banners[0]?.ref,
      };
    }
    case 'bannerSeconds':
      return {
        section: 'banners',
        title: C.bannerSeconds,
        detail: P.fromTo(
          editorWords.banners.secondsN(before.bannerSeconds),
          editorWords.banners.secondsN(change.to),
        ),
      };
    case 'cover':
      return {
        section: 'cover',
        title: C.cover,
        detail:
          change.how === 'removed'
            ? P.removed
            : before.cover?.ref === after.cover?.ref
              ? C.coverMoved
              : C.newPhoto,
        photo: after.cover?.ref,
      };
    case 'announcement':
      return {
        section: 'announcement',
        title: C.announcement,
        detail:
          before.announcement?.text === after.announcement?.text
            ? C.announcementLook
            : textChange(before.announcement?.text, after.announcement?.text),
      };
    case 'section':
      return {
        section:
          change.section === 'hours' || change.section === 'contact' ? 'info' : change.section,
        title: C.section(change.section),
        detail: change.on ? C.shown : C.hidden,
      };
  }
}
