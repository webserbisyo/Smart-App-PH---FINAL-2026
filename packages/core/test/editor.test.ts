import { describe, expect, it } from 'vitest';
import {
  EDITOR_CHANNEL,
  EditorToPreviewSchema,
  PreviewToEditorSchema,
  SHOP_PACKS,
  ShopLookSchema,
  StorefrontContentSchema,
  applyContent,
  applyLive,
  colourFamily,
  contentOf,
  editorChanges,
  imageSources,
  isLocalPicture,
  missingParts,
  newShopContent,
  oneBannerChange,
  sameContent,
  sectionIsOn,
  srcsetUrls,
  undoChange,
  withSection,
} from '../src/index.js';

const kanto = SHOP_PACKS['kanto-smash'].storefront;

describe('editor content (T72)', () => {
  it('reads the draft from a storefront and puts it back unchanged', () => {
    const content = contentOf(kanto);
    expect(StorefrontContentSchema.parse(content)).toEqual(content);
    const back = applyContent(kanto, content);
    expect(back).toEqual(kanto);
    expect(back).not.toBe(kanto);
  });

  it('compares drafts by value, not key order', () => {
    const a = contentOf(kanto);
    const b = { look: a.look, about: a.about, tagline: a.tagline, logo: a.logo };
    expect(sameContent(a, b)).toBe(true);
    expect(sameContent(a, { ...a, tagline: 'Other' })).toBe(false);
  });

  it('turns both Hours and Contact with the one "Hours and contact" part', () => {
    const off = withSection(contentOf(kanto), 'info', false);
    expect(off.look.sections.hours).toBe(false);
    expect(off.look.sections.contact).toBe(false);
    expect(sectionIsOn(off, 'info')).toBe(false);
    expect(sectionIsOn(off, 'brand')).toBeNull();
  });
});

describe('what Publish changes (E2)', () => {
  it('is empty when nothing changed', () => {
    const c = contentOf(kanto);
    expect(editorChanges(c, structuredClone(c))).toEqual([]);
  });

  it('lists colour, page, banners, announcement and section changes in page order', () => {
    const before = contentOf(kanto);
    const after = structuredClone(before);
    after.look.brandColor = '#1F9D55';
    after.look.surface = 'light';
    after.look.banners = after.look.banners.slice(0, 1);
    after.look.announcement = null;
    after.look.sections.membersCount = !before.look.sections.membersCount;
    after.tagline = 'New line';
    const kinds = editorChanges(before, after).map((c) => c.kind);
    expect(kinds).toEqual(['brandColor', 'surface', 'tagline', 'banners', 'section']);
    const banners = editorChanges(before, after).find((c) => c.kind === 'banners');
    expect(banners).toEqual({ kind: 'banners', from: before.look.banners.length, to: 1 });
  });

  it('ignores the seconds per banner when only one banner is left', () => {
    const before = contentOf(kanto);
    const after = structuredClone(before);
    after.look.banners = before.look.banners.slice(0, 1);
    after.look.bannerSeconds = 9;
    expect(editorChanges(before, after).some((c) => c.kind === 'bannerSeconds')).toBe(false);
  });
});

describe('preview messages (E13)', () => {
  it('only takes tagged, well formed messages', () => {
    expect(
      EditorToPreviewSchema.safeParse({
        channel: EDITOR_CHANNEL,
        type: 'select',
        section: 'banners',
      }).success,
    ).toBe(true);
    expect(EditorToPreviewSchema.safeParse({ type: 'select', section: 'banners' }).success).toBe(
      false,
    );
    expect(
      EditorToPreviewSchema.safeParse({ channel: EDITOR_CHANNEL, type: 'banner', index: 5 })
        .success,
    ).toBe(false);
    expect(
      PreviewToEditorSchema.safeParse({ channel: EDITOR_CHANNEL, type: 'select', section: 'x' })
        .success,
    ).toBe(false);
  });

  it('reads page and banner text messages, and refuses words too long for a banner', () => {
    const page = { channel: EDITOR_CHANNEL, type: 'page', page: 'menu' };
    expect(EditorToPreviewSchema.safeParse(page).success).toBe(true);
    expect(PreviewToEditorSchema.safeParse(page).success).toBe(true);
    expect(EditorToPreviewSchema.safeParse({ ...page, page: 'checkout' }).success).toBe(false);
    const text = { channel: EDITOR_CHANNEL, type: 'text', index: 0, field: 'title', value: 'Hi' };
    expect(PreviewToEditorSchema.safeParse(text).success).toBe(true);
    expect(PreviewToEditorSchema.safeParse({ ...text, field: 'alt' }).success).toBe(false);
    expect(PreviewToEditorSchema.safeParse({ ...text, value: 'x'.repeat(91) }).success).toBe(false);
  });
});

describe('pictures added in mock mode', () => {
  const data = 'data:image/webp;base64,AAAA,BBBB';

  it('show from a data address, with no AVIF copy', () => {
    expect(isLocalPicture(data)).toBe(true);
    expect(isLocalPicture('javascript:alert(1)')).toBe(false);
    expect(imageSources(data)).toEqual({ avif: '', webp: `${data} 1600w`, widths: [1600] });
  });

  it('reads a srcset even when an address has a comma inside', () => {
    expect(srcsetUrls(`${data} 1600w`)).toEqual([data]);
    expect(srcsetUrls('/a-320.webp 320w, /a-640.webp 640w')).toEqual([
      '/a-320.webp',
      '/a-640.webp',
    ]);
  });
});

describe('colour names', () => {
  it('names the demo shops and presets plainly', () => {
    expect(colourFamily('#D7372F')).toBe('red');
    expect(colourFamily('#0E7AC4')).toBe('blue');
    expect(colourFamily('#6F4E37')).toBe('brown');
    expect(colourFamily('#C27C2C')).toBe('orange');
    expect(colourFamily('#B83280')).toBe('pink');
    expect(colourFamily('#1F9D55')).toBe('green');
    expect(colourFamily('#FFFFFF')).toBe('white');
    expect(colourFamily('#111111')).toBe('black');
  });
});

const kantoShop = SHOP_PACKS['kanto-smash'];

describe('parts edited right in My App (T208)', () => {
  it('shows what a panel holds before Save, and leaves the rest alone', () => {
    const ids = kantoShop.catalog.categories.map((c) => c.id);
    const first = kantoShop.catalog.items[0];
    if (!first) throw new Error('The demo shop has no items');
    const seen = applyLive(kantoShop, {
      name: 'Kanto Two',
      hours: [],
      categoryIds: [...ids].reverse(),
      bestSellerIds: [first.id],
    });
    expect(seen.storefront.info.name).toBe('Kanto Two');
    expect(seen.storefront.hours).toEqual([]);
    expect(seen.storefront.info.contact).toEqual(kanto.info.contact);
    expect(seen.storefront.look).toEqual(kanto.look);
    expect(seen.catalog.categories.map((c) => c.id)).toEqual([...ids].reverse());
    expect(seen.catalog.items.filter((i) => i.featured).map((i) => i.id)).toEqual([first.id]);
  });

  it('changes nothing when nothing is open', () => {
    expect(applyLive(kantoShop, {})).toEqual(kantoShop);
  });

  it('counts the parts still empty, most useful first', () => {
    expect(missingParts(contentOf(kanto), kantoShop)).toEqual([]);
    const fresh = structuredClone(kantoShop);
    fresh.storefront.info.contact.phone = null;
    fresh.storefront.hours = [];
    expect(missingParts(newShopContent(null), fresh)).toEqual([
      'logo',
      'cover',
      'phone',
      'banners',
      'hours',
      'about',
    ]);
  });
});

describe('the Publish list (T207)', () => {
  it('takes back one change and keeps the others', () => {
    const live = contentOf(kanto);
    const draft = structuredClone(live);
    draft.tagline = 'New line';
    draft.look.brandColor = '#1F9D55';
    draft.look.pageColor = '#FFF4E5';
    draft.look.surface = 'light';
    draft.look.cover = null;
    draft.look.sections.hours = !live.look.sections.hours;
    draft.look.sections.contact = !live.look.sections.contact;
    const changes = editorChanges(live, draft);
    for (const change of changes) {
      const left = editorChanges(live, undoChange(live, draft, change));
      expect(left).not.toContainEqual(change);
      expect(left.length).toBeLessThan(changes.length);
    }
    const all = changes.reduce((d, change) => undoChange(live, d, change), draft);
    expect(sameContent(all, live)).toBe(true);
  });

  it('names the banner and the field when only one thing changed', () => {
    const before = kanto.look.banners;
    const after = structuredClone(before);
    const first = after[0];
    if (!first) throw new Error('The demo shop has no banners');
    first.title = 'Another title';
    expect(oneBannerChange(before, after)).toEqual({ index: 0, field: 'title' });
    first.description = 'And another line';
    expect(oneBannerChange(before, after)).toBeNull();
    expect(oneBannerChange(before, before.slice(1))).toBeNull();
  });

  it('sends the cover and the open panel through the preview messages', () => {
    expect(
      PreviewToEditorSchema.safeParse({ channel: EDITOR_CHANNEL, type: 'cover', y: 40 }).success,
    ).toBe(true);
    expect(
      PreviewToEditorSchema.safeParse({ channel: EDITOR_CHANNEL, type: 'cover', y: 140 }).success,
    ).toBe(false);
    expect(
      EditorToPreviewSchema.safeParse({
        channel: EDITOR_CHANNEL,
        type: 'live',
        live: { name: 'Kanto' },
      }).success,
    ).toBe(true);
  });
});

describe('logo background (T251)', () => {
  it('is a soft shade for a look saved before the choice existed', () => {
    const old: Record<string, unknown> = { ...newShopContent(null).look };
    delete old['logoBackground'];
    expect(ShopLookSchema.parse(old).logoBackground).toBe('soft');
  });

  it('is one change in the Publish list and goes back with Undo', () => {
    const published = newShopContent(null);
    const draft = { ...published, look: { ...published.look, logoBackground: 'white' as const } };
    const change = { kind: 'logoBackground', to: 'white' } as const;
    expect(editorChanges(published, draft)).toEqual([change]);
    expect(undoChange(published, draft, change)).toEqual(published);
  });
});
