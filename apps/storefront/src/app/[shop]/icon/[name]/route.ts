import { createElement, type CSSProperties, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { seoWords } from '@smartapp/core/seo.js';
import {
  appNameOf,
  oklchToHex,
  openingColours,
  parseOklch,
  personInitials,
  shopPalette,
} from '@smartapp/core';
import { getShop } from '@/server/shop-read';
import {
  demoBrandFiles,
  drawableImage,
  isShopIconName,
  SHARE_PICTURE_NAME,
  SHARE_PICTURE_SIZE,
  sharePictureTag,
  SHOP_ICONS,
  shopIconVersion,
  splashIconUrl,
} from '@/features/install/shop-icons';

interface RouteProps {
  params: Promise<{ shop: string; name: string }>;
}

function el(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

function hex(value: string): string {
  const color = parseOklch(value);
  return color ? oklchToHex(color) : value;
}

/** The cache rule for a tagged picture: a year when the tag matches what was drawn, never for an old tag. */
function taggedCache(tag: string | null, current: string): string {
  if (tag === current) return 'public, max-age=31536000, s-maxage=31536000, immutable';
  if (tag !== null) return 'no-store';
  return 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800';
}

/**
 * A real shop's link preview picture (T213) at 1200 × 630: its logo (or initials) and name on its brand
 * colour, with the tagline and what customers can do. Demo shops keep their ready-made og.jpg.
 */
async function sharePicture(request: Request, slug: string): Promise<Response> {
  const demo = demoBrandFiles(slug);
  if (demo) {
    return new Response(null, {
      status: 308,
      headers: { Location: demo.og, 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
    });
  }
  const shop = await getShop(slug);
  if (!shop) return new Response(null, { status: 404 });
  const { look, info } = shop.storefront;
  const palette = shopPalette(look.brandColor, look.surface, look.pageColor, look.cardColor);
  const background = hex(palette.shop10);
  const ink = hex(palette.shop10Foreground);
  const logoUrl = splashIconUrl(slug, info.logo);
  const logo = logoUrl ? await drawableImage(new URL(logoUrl, request.url)) : null;
  const tile = logo
    ? el(
        'div',
        {
          display: 'flex',
          width: 240,
          height: 240,
          borderRadius: 48,
          overflow: 'hidden',
          backgroundColor: openingColours(look).background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        createElement('img', { src: logo, width: 240, height: 240 }),
      )
    : el(
        'div',
        {
          display: 'flex',
          width: 240,
          height: 240,
          borderRadius: 48,
          alignItems: 'center',
          justifyContent: 'center',
          border: `6px solid ${ink}`,
          fontSize: 96,
          fontWeight: 700,
        },
        personInitials(info.name),
      );
  const words = el(
    'div',
    { display: 'flex', flexDirection: 'column', flex: 1, gap: 20, minWidth: 0 },
    el('div', { display: 'flex', fontSize: 72, fontWeight: 700, lineHeight: 1.05 }, info.name),
    info.tagline
      ? el('div', { display: 'flex', fontSize: 36, lineHeight: 1.25, opacity: 0.9 }, info.tagline)
      : null,
    el(
      'div',
      { display: 'flex', fontSize: 30, fontWeight: 700, marginTop: 12 },
      seoWords.sharePictureLine,
    ),
  );
  const picture = el(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      gap: 64,
      width: '100%',
      height: '100%',
      padding: 80,
      backgroundColor: background,
      color: ink,
      fontFamily: 'sans-serif',
    },
    tile,
    words,
  );
  const current = sharePictureTag(slug, look, info.name, info.tagline, info.logo);
  return new ImageResponse(picture, {
    ...SHARE_PICTURE_SIZE,
    headers: { 'Cache-Control': taggedCache(new URL(request.url).searchParams.get('v'), current) },
  });
}

const BADGE_NAME = 'badge-96.png';
const BADGE_SIZE = 96;

/**
 * Android's status-bar badge for a push (2026-12-05): the shop's initials in white on a clear square. Android
 * keeps only the shape (the alpha), so a coloured logo would show as a blank blob.
 */
async function badge(slug: string): Promise<Response> {
  const shop = await getShop(slug);
  if (!shop) return new Response(null, { status: 404 });
  const { look, info } = shop.storefront;
  const picture = el(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      height: '100%',
      color: '#ffffff', // brand-guard-ignore: Android badges are white on transparent (only the alpha is used)
      fontSize: Math.round(BADGE_SIZE * 0.5),
      fontWeight: 700,
      fontFamily: 'sans-serif',
    },
    personInitials(appNameOf(info.name, look.opening)),
  );
  return new ImageResponse(picture, {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    headers: {
      'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800',
    },
  });
}

/**
 * A real shop's app icons as PNG (T121): the owner's logo on the opening colour, or the shop's initials on
 * its brand colour while there is no logo the renderer can draw. The manifest and the iPhone home screen
 * point here; the demo shops keep their ready-made files.
 */
// Public pictures: the dashboard draws a shop's icon into its saved App QR (T170). Set here, not in
// next.config, so it also holds on a shop's own address, where the path has no `/<slug>`.
const ANY_ORIGIN = { 'Access-Control-Allow-Origin': '*' } as const;

export async function GET(request: Request, { params }: RouteProps): Promise<Response> {
  const { shop: slug, name } = await params;
  if (name === BADGE_NAME) return badge(slug);
  if (name === SHARE_PICTURE_NAME) return sharePicture(request, slug);
  if (!isShopIconName(name)) return new Response(null, { status: 404 });
  // A push names one icon address for every shop (2026-12-05): a demo shop's goes to its ready-made file.
  const demo = demoBrandFiles(slug);
  if (demo) {
    const file =
      name === 'icon-192.png'
        ? demo.icon
        : name === 'apple-touch-icon.png'
          ? demo.apple
          : demo.splash;
    return new Response(null, {
      status: 308,
      headers: {
        ...ANY_ORIGIN,
        Location: file,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      },
    });
  }
  const shop = await getShop(slug);
  if (!shop) return new Response(null, { status: 404 });

  const { size, maskable } = SHOP_ICONS[name];
  const { look, info } = shop.storefront;
  const logoUrl = splashIconUrl(slug, info.logo);
  const logo = logoUrl ? await drawableImage(new URL(logoUrl, request.url)) : null;

  let picture: ReactNode;
  if (logo) {
    // A maskable icon keeps the logo inside the middle 80 % that every Android shape shows.
    const side = maskable ? Math.round(size * 0.6) : size;
    picture = el(
      'div',
      {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: openingColours(look).background,
      },
      createElement('img', { src: logo, width: side, height: side }),
    );
  } else {
    const palette = shopPalette(look.brandColor, look.surface, look.pageColor, look.cardColor);
    picture = el(
      'div',
      {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: hex(palette.shop10),
        color: hex(palette.shop10Foreground),
        fontSize: Math.round(size * (maskable ? 0.28 : 0.38)),
        fontWeight: 700,
        fontFamily: 'sans-serif',
      },
      personInitials(appNameOf(info.name, look.opening)),
    );
  }

  // A tagged address that matches what was drawn is kept for a year on Vercel's edge (2026-12-05), so the
  // phone gets the icon at once when the app is added. A tag from another look (an old page, or a page read
  // just before a change reached this server) is never kept, so no address keeps the wrong picture.
  const cacheControl = taggedCache(
    new URL(request.url).searchParams.get('v'),
    shopIconVersion(slug, look, info.name, info.logo),
  );

  return new ImageResponse(picture, {
    width: size,
    height: size,
    headers: { ...ANY_ORIGIN, 'Cache-Control': cacheControl },
  });
}
