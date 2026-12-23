import { createElement, type CSSProperties, type ReactNode } from 'react';
import { ImageResponse } from 'next/og';
import { oklchToHex, parseOklch, shopPalette } from '@smartapp/core';
import { planWords, starterPrices } from '@smartapp/core/plan-words.js';
import { seoWords } from '@smartapp/core/seo.js';

// The landing page's link preview picture (T213) at Facebook's 1200 × 630. The address has a dot in it, so
// no shop link can ever take it, and on a shop's own address the proxy leaves it alone.
const BRAND = '#0047FF'; // brand-guard-ignore: a PNG needs a plain colour; the Malinaw brand blue

function el(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

function hex(value: string): string {
  const color = parseOklch(value);
  return color ? oklchToHex(color) : value;
}

export function GET(): Response {
  const palette = shopPalette(BRAND, 'light', null, null);
  const ink = hex(palette.shop10Foreground);
  const prices = starterPrices();
  const picture = el(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      gap: 28,
      width: '100%',
      height: '100%',
      padding: 88,
      backgroundColor: BRAND,
      color: ink,
      fontFamily: 'sans-serif',
    },
    el(
      'div',
      { display: 'flex', fontSize: 34, fontWeight: 700, opacity: 0.9 },
      seoWords.platformName,
    ),
    el(
      'div',
      { display: 'flex', fontSize: 68, fontWeight: 700, lineHeight: 1.1 },
      planWords.headline,
    ),
    el(
      'div',
      { display: 'flex', fontSize: 32, fontWeight: 700, marginTop: 8 },
      seoWords.landingPictureLine(prices.monthly, prices.trialDays),
    ),
  );
  return new ImageResponse(picture, {
    width: 1200,
    height: 630,
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
  });
}
