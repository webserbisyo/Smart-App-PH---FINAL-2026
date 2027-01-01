import { createElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { oklchToHex, parseOklch, shopPalette } from '@smartapp/core';
import { starterPrices } from '@smartapp/core/plan-words.js';
import { seoWords } from '@smartapp/core/seo.js';

// Our own link preview picture (T213) at Facebook's 1200 × 630, drawn by next/og in the storefront and in the
// landing page app (T214). Each app passes its own headline.
export const PLATFORM_PICTURE_SIZE = { width: 1200, height: 630 } as const;
const BRAND = '#0047FF'; // brand-guard-ignore: a PNG needs a plain colour; the Malinaw brand blue

function el(type: string, style: CSSProperties, ...children: ReactNode[]) {
  return createElement(type, { style }, ...children);
}

function hex(value: string): string {
  const color = parseOklch(value);
  return color ? oklchToHex(color) : value;
}

export function platformPicture(headline: string, trialDays: number): ReactElement {
  const palette = shopPalette(BRAND, 'light', null, null);
  const ink = hex(palette.shop10Foreground);
  const prices = starterPrices(trialDays);
  return el(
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
    el('div', { display: 'flex', fontSize: 68, fontWeight: 700, lineHeight: 1.1 }, headline),
    el(
      'div',
      { display: 'flex', fontSize: 32, fontWeight: 700, marginTop: 8 },
      seoWords.landingPictureLine(prices.monthly, prices.trialDays),
    ),
  );
}
