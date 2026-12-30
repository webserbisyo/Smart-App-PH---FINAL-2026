import { describe, expect, it } from 'vitest';
import {
  isShopIconName,
  shopIconUrls,
  shopIconVersion,
  splashIconUrl,
  splashPictureVersion,
} from './shop-icons';

describe('shop icons (T121)', () => {
  it('keeps the demo shops on their ready-made files', () => {
    expect(shopIconUrls('kanto-smash').icon512).toBe('/demo/kanto-smash/brand/icon-512.png');
    expect(splashIconUrl('kanto-smash', null)).toBe('/demo/kanto-smash/brand/icon-512.png');
  });

  it('draws PNG icons for any other shop', () => {
    const urls = shopIconUrls('aling-nena');
    expect(urls.icon192).toBe('/aling-nena/icon/icon-192.png');
    expect(urls.maskable512).toBe('/aling-nena/icon/icon-maskable-512.png');
    expect(urls.apple).toBe('/aling-nena/icon/apple-touch-icon.png');
  });

  it("uses a real shop's uploaded logo on the opening screen, or nothing", () => {
    const logo = 'https://example.supabase.co/storage/v1/object/public/look/shop/logo/1';
    expect(splashIconUrl('aling-nena', logo)).toBe(logo);
    expect(splashIconUrl('aling-nena', null)).toBeNull();
  });

  it('only answers the icon names it makes', () => {
    expect(isShopIconName('icon-512.png')).toBe(true);
    expect(isShopIconName('../secret.png')).toBe(false);
    expect(isShopIconName('toString')).toBe(false);
  });

  it('tags the launch picture with what it shows (T123)', () => {
    const look = {
      brandColor: '#d7372f',
      surface: 'light',
      pageColor: null,
      cardColor: null,
      logoBackground: 'soft',
      opening: { background: 'page', color: null, logoSize: 'medium' },
    } as const;
    const same = splashPictureVersion('kanto-smash', look, null);
    expect(splashPictureVersion('kanto-smash', look, null)).toBe(same);
    expect(
      splashPictureVersion(
        'kanto-smash',
        { ...look, brandColor: '#123456', opening: { ...look.opening, background: 'brand' } },
        null,
      ),
    ).not.toBe(same);
    expect(
      splashPictureVersion(
        'kanto-smash',
        {
          ...look,
          opening: {
            ...look.opening,
            logoSize: 'large',
          },
        },
        null,
      ),
    ).not.toBe(same);
    expect(splashPictureVersion('kanto-smash', look, null)).toMatch(/^[0-9a-z]+$/);
  });

  it('tags drawn icons with what they show, so a new logo gets new addresses', () => {
    const look = {
      brandColor: '#2456d3',
      surface: 'light',
      pageColor: null,
      cardColor: null,
      opening: { background: 'page', color: null, appName: null },
    } as const;
    const logo = 'https://example.supabase.co/storage/v1/object/public/look/shop/logo/1';
    const tag = shopIconVersion('aling-nena', look, 'Aling Nena', logo);
    expect(shopIconVersion('aling-nena', look, 'Aling Nena', logo)).toBe(tag);
    expect(shopIconVersion('aling-nena', look, 'Aling Nena', `${logo}2`)).not.toBe(tag);
    expect(
      shopIconVersion('aling-nena', { ...look, brandColor: '#7a53bd' }, 'Aling Nena', logo),
    ).not.toBe(tag);
    expect(shopIconVersion('aling-nena', look, 'Nena Bakery', null)).not.toBe(tag);
    expect(shopIconUrls('aling-nena', tag).apple).toBe(
      `/aling-nena/icon/apple-touch-icon.png?v=${tag}`,
    );
    // The demo shops keep their ready-made files, with no tag.
    expect(shopIconUrls('kanto-smash', tag).apple).toBe(
      '/demo/kanto-smash/brand/apple-touch-icon.png',
    );
  });
});
