import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAND_COLOR_PRESETS,
  contrastRatio as paletteContrast,
  DEMO_SHOPS,
  PALETTE_BLACK,
  shopPalette,
} from '@smartapp/core';
import { shopThemeVars } from '../src/compositions/shop-theme';

// OKLCH to sRGB conversion for WCAG contrast ratio calculation
function oklchToRgb(l: number, c: number, h: number): [number, number, number] {
  const hRad = (h * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLinear = +4.0767434078 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLinear = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLinear = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  const toGamma = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  };

  return [toGamma(rLinear), toGamma(gLinear), toGamma(bLinear)];
}

function srgbToLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseOklch(str: string): [number, number, number] {
  const match = str.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!match || !match[1] || !match[2] || !match[3]) {
    throw new Error(`Failed to parse oklch string: ${str}`);
  }
  return [parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3])];
}

// The dashboard's own values for one look (T211); each block starts with its :root selector.
function dashboardBlock(css: string, look: 'light' | 'dark' | 'black'): string {
  const selector = {
    light: ":root[data-app='dashboard'],",
    dark: ":root[data-app='dashboard'].dark,",
    black: ":root[data-app='dashboard'].dark[data-appearance='black'],",
  }[look];
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`Block ${selector} not found`);
  return css.slice(css.indexOf('{', start), css.indexOf('}', start));
}

interface TextPair {
  bg: string;
  fg: string;
}

describe('Design Tokens Contrast', () => {
  const currentDir = import.meta.dirname ?? __dirname;
  const cssPath = resolve(currentDir, '../src/styles/tokens.css');
  const css = readFileSync(cssPath, 'utf-8');

  function extractToken(block: string, token: string): string {
    const regex = new RegExp(`--${token}:\\s*([^;]+);`);
    const match = block.match(regex);
    if (!match || !match[1]) {
      throw new Error(`Token --${token} not found`);
    }
    return match[1].trim();
  }

  const parts = css.split('.dark');
  const themePart = parts[0];
  const darkPart = parts[1];
  if (!themePart || !darkPart) {
    throw new Error('Could not split tokens.css into light and dark blocks');
  }

  const textPairs: readonly TextPair[] = [
    { bg: 'primary', fg: 'primary-foreground' },
    { bg: 'secondary', fg: 'secondary-foreground' },
    { bg: 'destructive', fg: 'destructive-foreground' },
    { bg: 'success', fg: 'success-foreground' },
    { bg: 'warning', fg: 'warning-foreground' },
    { bg: 'info', fg: 'info-foreground' },
    { bg: 'member', fg: 'member-foreground' },
    { bg: 'tag', fg: 'tag-foreground' },
    { bg: 'highlight', fg: 'highlight-foreground' },
    { bg: 'background', fg: 'foreground' },
    { bg: 'card', fg: 'card-foreground' },
    { bg: 'popover', fg: 'popover-foreground' },
    { bg: 'success-soft', fg: 'success-soft-foreground' },
    { bg: 'warning-soft', fg: 'warning-soft-foreground' },
    { bg: 'info-soft', fg: 'info-soft-foreground' },
    { bg: 'member-soft', fg: 'member-soft-foreground' },
    { bg: 'destructive-soft', fg: 'destructive-soft-foreground' },
    { bg: 'invert', fg: 'invert-foreground' },
    { bg: 'focus', fg: 'focus-foreground' },
    { bg: 'background', fg: 'destructive-text' },
    // Order stages (decision T56): the stage word on its soft fill and on a card.
    ...['new', 'preparing', 'ready', 'out', 'done'].flatMap((stage) => [
      { bg: `stage-${stage}-soft`, fg: `stage-${stage}-text` },
      { bg: 'card', fg: `stage-${stage}-text` },
    ]),
    // Order types (T191): the badge icon on its fill, the type line on a card, its band and its soft tile.
    ...['walk', 'pickup', 'delivery'].flatMap((type) => [
      { bg: `type-${type}`, fg: `type-${type}-foreground` },
      { bg: `type-${type}-soft`, fg: `type-${type}-text` },
      { bg: 'card', fg: `type-${type}-text` },
      { bg: 'muted', fg: `type-${type}-text` },
    ]),
  ];

  describe('Light Mode Text Contrast (>= 4.5:1)', () => {
    for (const pair of textPairs) {
      it(`${pair.bg} vs ${pair.fg}`, () => {
        const bgOklch = parseOklch(extractToken(themePart, pair.bg));
        const fgOklch = parseOklch(extractToken(themePart, pair.fg));
        const bgRgb = oklchToRgb(...bgOklch);
        const fgRgb = oklchToRgb(...fgOklch);
        const ratio = contrastRatio(srgbToLuminance(...bgRgb), srgbToLuminance(...fgRgb));
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  });

  describe('Dark Mode Text Contrast (>= 4.5:1)', () => {
    for (const pair of textPairs) {
      it(`${pair.bg} vs ${pair.fg}`, () => {
        const bgOklch = parseOklch(extractToken(darkPart, pair.bg));
        const fgOklch = parseOklch(extractToken(darkPart, pair.fg));
        const bgRgb = oklchToRgb(...bgOklch);
        const fgRgb = oklchToRgb(...fgOklch);
        const ratio = contrastRatio(srgbToLuminance(...bgRgb), srgbToLuminance(...fgRgb));
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
});

describe('Smart App PH brand tokens contrast (dashboard, decisions T35, T97 and T211)', () => {
  const currentDir = import.meta.dirname ?? __dirname;
  const css = readFileSync(resolve(currentDir, '../src/styles/tokens.css'), 'utf-8');

  function ratio(scope: string, bg: string, fg: string): number {
    const read = (token: string): [number, number, number] => {
      const match = scope.match(new RegExp(`--${token}:\\s*([^;]+);`));
      if (!match || !match[1]) throw new Error(`Token --${token} not found`);
      return parseOklch(match[1]);
    };
    return contrastRatio(
      srgbToLuminance(...oklchToRgb(...read(bg))),
      srgbToLuminance(...oklchToRgb(...read(fg))),
    );
  }

  // The first value found wins, so each scope is written in the browser's own order: Black, then Smart App,
  // then what Creamy white sets on :root (it beats the shared .dark set, T211), then the shared set.
  const [sharedLight = '', sharedDark = ''] = css.split('\n.dark {');
  const light = dashboardBlock(css, 'light') + sharedLight;
  const dark = dashboardBlock(css, 'dark') + dashboardBlock(css, 'light') + sharedDark;
  const black = dashboardBlock(css, 'black') + dark;
  const text: readonly [string, string][] = [
    ['primary', 'primary-foreground'],
    ['primary-hover', 'primary-foreground'],
    ['secondary', 'secondary-foreground'],
    ['muted', 'muted-foreground'],
    ['accent', 'accent-foreground'],
    ['destructive', 'destructive-foreground'],
    ['success', 'success-foreground'],
    ['warning', 'warning-foreground'],
    ['info', 'info-foreground'],
    ['member', 'member-foreground'],
    ['highlight', 'highlight-foreground'],
    ['background', 'foreground'],
    ['card', 'card-foreground'],
    ['card', 'muted-foreground'],
    ['background', 'muted-foreground'],
    ['popover', 'popover-foreground'],
    ['popover', 'muted-foreground'],
    ['sidebar', 'foreground'],
    ['sidebar', 'muted-foreground'],
    ['card', 'success-text'],
    ['card', 'warning-text'],
    ['card', 'info-text'],
    ['card', 'member-text'],
    ['card', 'destructive-text'],
    ['success-soft', 'success-soft-foreground'],
    ['warning-soft', 'warning-soft-foreground'],
    ['info-soft', 'info-soft-foreground'],
    ['member-soft', 'member-soft-foreground'],
    ['destructive-soft', 'destructive-soft-foreground'],
    ['invert', 'invert-foreground'],
    ['focus', 'focus-foreground'],
    ['card', 'faint-foreground'],
    ['sidebar-accent', 'muted-foreground'],
    ['background', 'warning-text'],
    ['muted', 'destructive-text'],
    ...['new', 'preparing', 'ready', 'out', 'done'].flatMap((stage): [string, string][] => [
      [`stage-${stage}-soft`, `stage-${stage}-text`],
      ['card', `stage-${stage}-text`],
      ['background', `stage-${stage}-text`],
    ]),
    ...['walk', 'pickup', 'delivery'].flatMap((type): [string, string][] => [
      [`type-${type}-soft`, `type-${type}-text`],
      ['card', `type-${type}-text`],
      ['muted', `type-${type}-text`],
    ]),
  ];
  // The dark dashboard's blue and red words (T192): text-primary and text-destructive use the ink.
  const darkInk: readonly [string, string][] = [
    ['background', 'primary-ink'],
    ['card', 'primary-ink'],
    ['popover', 'primary-ink'],
    ['muted', 'primary-ink'],
    ['primary-soft', 'primary-ink'],
    ['card', 'destructive-ink'],
    ['popover', 'destructive-ink'],
  ];
  for (const [name, scope] of [
    ['Smart App', dark],
    ['Black', black],
  ] as const) {
    for (const [bg, fg] of darkInk) {
      it(`${name}: ${bg} vs ${fg} >= 4.5:1`, () => {
        expect(ratio(scope, bg, fg)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('Creamy white: primary-soft vs primary >= 4.5:1', () => {
    expect(ratio(light, 'primary-soft', 'primary')).toBeGreaterThanOrEqual(4.5);
  });
  const edges: readonly [string, string][] = [
    ['card', 'input'],
    ['background', 'input'],
    ['muted', 'input'],
    ['card', 'ring'],
    ['background', 'ring'],
  ];
  for (const [name, scope] of [
    ['Creamy white', light],
    ['Smart App', dark],
    ['Black', black],
  ] as const) {
    for (const [bg, fg] of text) {
      it(`${name}: ${bg} vs ${fg} >= 4.5:1`, () => {
        expect(ratio(scope, bg, fg)).toBeGreaterThanOrEqual(4.5);
      });
    }
    for (const [bg, fg] of edges) {
      it(`${name}: ${bg} vs ${fg} >= 3:1`, () => {
        expect(ratio(scope, bg, fg)).toBeGreaterThanOrEqual(3);
      });
    }
  }

  // Surfaces come in layers (decision T97): each layer is lighter than the one under it, so a card never
  // disappears into the page. Light: sidebar < page < card (popovers are white like cards, with a
  // border and shadow). Dark: sidebar < page < card < popover, never pure black.
  function lightness(scope: string, token: string): number {
    const match = scope.match(new RegExp(`--${token}:\\s*([^;]+);`));
    if (!match || !match[1]) throw new Error(`Token --${token} not found`);
    return parseOklch(match[1])[0];
  }
  it('Creamy white: sidebar, page and card step up in lightness', () => {
    const order = ['sidebar', 'background', 'card'].map((t) => lightness(light, t));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i] ?? 0).toBeGreaterThan(order[i - 1] ?? 1);
    }
  });
  it('Creamy white: the page and the side nav are at least 0.02 apart from what sits on them', () => {
    expect(lightness(light, 'card') - lightness(light, 'background')).toBeGreaterThanOrEqual(0.02);
    expect(lightness(light, 'background') - lightness(light, 'sidebar')).toBeGreaterThanOrEqual(
      0.02,
    );
  });
  for (const [name, scope] of [
    ['Smart App', dark],
    ['Black', black],
  ] as const) {
    it(`${name}: sidebar, page, card, popover and quiet fill step up in lightness, none pure black`, () => {
      const order = ['sidebar', 'background', 'card', 'popover', 'muted'].map((t) =>
        lightness(scope, t),
      );
      expect(order[0] ?? 0).toBeGreaterThan(0.15);
      for (let i = 1; i < order.length; i += 1) {
        expect((order[i] ?? 0) - (order[i - 1] ?? 1)).toBeGreaterThanOrEqual(0.025);
      }
    });
  }
});

describe('Shop palette contrast (5 demo brands and the presets)', () => {
  const brands = [...DEMO_SHOPS.map((shop) => shop.brandColor), ...BRAND_COLOR_PRESETS];
  for (const hex of brands) {
    it(`${hex}: every text pair passes 4.5:1`, () => {
      const palette = shopPalette(hex);
      const pairs: readonly [string, string][] = [
        [palette.shop10, palette.shop10Foreground],
        [palette.shop10Hover, palette.shop10Foreground],
        [palette.shop60, PALETTE_BLACK],
        [palette.shop30, PALETTE_BLACK],
        [palette.shop10Soft, PALETTE_BLACK],
      ];
      for (const [bg, fg] of pairs) {
        expect(paletteContrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

// Words in the shop's colour (T206): the button's own shade was used as words and failed on 21 of 50 looks.
// Now words take the readable shade and Today is a solid badge, for every brand on every kind of page.
describe('Shop words on every look (10 colours, 5 looks, T206)', () => {
  const colours = [
    '#D7372F',
    '#E4572E',
    '#C08A1E',
    '#FFF3A3',
    '#1F9D55',
    '#0F766E',
    '#0B78C1',
    '#2456D3',
    '#B83280',
    '#111827',
  ];
  const looks: readonly [string, 'light' | 'dark', string | null, string | null][] = [
    ['white', 'light', null, null],
    ['dark', 'dark', null, null],
    ['cream page', 'light', '#FFF4E5', null],
    ['navy page', 'dark', '#1E2A5A', null],
    ['white cards on a dark page', 'dark', '#2A1512', '#FFFFFF'],
  ];
  for (const [name, surface, page, card] of looks) {
    for (const hex of colours) {
      it(`${hex} on ${name}: words, links, chips and the Today badge pass 4.5:1`, () => {
        const palette = shopPalette(hex, surface, page, card);
        const pairs: readonly [string, string, string][] = [
          ['words on a card', palette.shop30, palette.shop10Text],
          ['links on the page', palette.shop60, palette.page.link],
          ['words on a soft chip', palette.shop10Soft, palette.shop10SoftForeground],
          ['the Today badge', palette.shop10, palette.shop10Foreground],
          ['the row behind Today', palette.shop10Soft, palette.foreground],
        ];
        for (const [what, bg, fg] of pairs) {
          expect(paletteContrast(bg, fg), what).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  it('gives text-primary the readable shade, not the button shade', () => {
    const palette = shopPalette('#D7372F', 'dark');
    expect(shopThemeVars(palette)['--primary-ink']).toBe(palette.shop10Text);
    // Rewards follow the shop's colour, with the same checked pairs (T260).
    expect(shopThemeVars(palette)['--member']).toBe(palette.shop10);
    expect(shopThemeVars(palette)['--member-soft-foreground']).toBe(palette.shop10SoftForeground);
  });

  it('keeps the button shade and the light app tint out of words and chips', () => {
    const roots = ['../../../apps/storefront/src', '../src/compositions'].map((dir) =>
      resolve(import.meta.dirname, dir),
    );
    const wrong = roots.flatMap((root) =>
      readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
        .filter((entry) =>
          /\btext-shop-10(?![-\w])|\b(?:bg|text)-primary-light\b/.test(
            readFileSync(resolve(entry.parentPath, entry.name), 'utf-8'),
          ),
        )
        .map((entry) => entry.name),
    );
    expect(wrong).toEqual([]);
  });
});

// tokens.css owns every colour token. A CLI install once appended raw-palette copies of them to
// globals.css, which won over tokens.css and made the dark Best seller pill unreadable (decision T28).
describe('globals.css never redefines a token from tokens.css', () => {
  const stylesDir = resolve(import.meta.dirname ?? __dirname, '../src/styles');
  const tokensCss = readFileSync(resolve(stylesDir, 'tokens.css'), 'utf-8');
  const globalsCss = readFileSync(resolve(stylesDir, 'globals.css'), 'utf-8');
  // Colour tokens only (values in oklch); fonts and sizes are mapped on purpose in globals.css.
  const owned = new Set(
    [...tokensCss.matchAll(/^\s*(--[a-z0-9-]+):\s*oklch\(/gm)].map((m) => m[1]),
  );
  const redefined = [...globalsCss.matchAll(/^\s*(--[a-z0-9-]+):/gm)]
    .map((m) => m[1])
    .filter((name) => name !== undefined && owned.has(name));

  it('has no colour token definitions that shadow tokens.css', () => {
    expect(redefined).toEqual([]);
  });
});

// Chart colours (T84): every mark reads at 3:1 on a card, in both themes, for the app and the dashboard.
describe('Chart colours on cards (>= 3:1, decision T84)', () => {
  const currentDir = import.meta.dirname ?? __dirname;
  const css = readFileSync(resolve(currentDir, '../src/styles/tokens.css'), 'utf-8');
  const [light = '', dark = ''] = css.split('.dark');
  const read = (scope: string, token: string): [number, number, number] => {
    const match = scope.match(new RegExp(`--${token}:\\s*([^;]+);`));
    if (!match || !match[1]) throw new Error(`Token --${token} not found`);
    return parseOklch(match[1]);
  };
  const cream = dashboardBlock(css, 'light');
  const smart = dashboardBlock(css, 'dark') + cream + dark;
  const cards: readonly [string, string, string][] = [
    ['light', light, light],
    ['dark', dark, dark],
    ['Creamy white', cream + light, cream],
    ['Smart App', smart, smart],
    ['Black', dashboardBlock(css, 'black') + smart, dashboardBlock(css, 'black')],
  ];
  for (const [name, charts, cardScope] of cards) {
    for (let n = 1; n <= 6; n += 1) {
      it(`${name}: chart-${n} on card`, () => {
        const card = cardScope.includes('--card:') ? cardScope : charts;
        const ratio = contrastRatio(
          srgbToLuminance(...oklchToRgb(...read(card, 'card'))),
          srgbToLuminance(...oklchToRgb(...read(charts, `chart-${n}`))),
        );
        expect(ratio).toBeGreaterThanOrEqual(3);
      });
    }
  }
});
