import * as React from 'react';
import { CheckIcon, PipetteIcon } from 'lucide-react';
import {
  editorWords,
  oklchToHex,
  parseOklch,
  shopPalette,
  surfaceForPage,
  type StorefrontContent,
} from '@smartapp/core';
import {
  STYLE_TWEAKS,
  shopStyles,
  tuneSwatches,
  tweakStyle,
  type ShopStyle,
} from '@smartapp/core/rules/style-designer';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { AnyColourPicker } from '../any-colour-picker.js';
import { LogoLoupe } from '../logo-loupe.js';
import { PaletteCheck } from '../palette-check.js';
import { colourName } from '../parts.js';
import { pictureSrc } from '../picture.js';
import { StyleCard, styleName } from '../style-card.js';
import { useLogoColours } from '../use-logo-colours.js';
import { PanelBody, PanelHeading } from './panel-body.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.brand;
const PARTS = ['page', 'cards', 'buttons'] as const;
type ColourPart = (typeof PARTS)[number];
const PART_WORDS: Record<ColourPart, { title: string; help: string }> = {
  page: { title: W.pageRow, help: W.pageRowHelp },
  cards: { title: W.cardRow, help: W.cardRowHelp },
  buttons: { title: W.brandRow, help: W.brandHelp },
};

type Look = StorefrontContent['look'];

function sameHex(a: string | null, b: string | null): boolean {
  return (a ?? '').toUpperCase() === (b ?? '').toUpperCase();
}

function isStyle(look: Look, style: ShopStyle): boolean {
  return (
    sameHex(look.pageColor, style.pageColor) &&
    sameHex(look.cardColor, style.cardColor) &&
    sameHex(look.brandColor, style.brandColor)
  );
}

/** A style's colours on the look; light or dark follows the page (T76 C4). */
function styleLook(style: ShopStyle): Partial<Look> {
  return {
    pageColor: style.pageColor,
    cardColor: style.cardColor,
    brandColor: style.brandColor,
    surface: style.surface,
  };
}

/** A colour in use, as the hex an owner can copy (the palette keeps some as OKLCH). */
function asHex(colour: string): string {
  const parsed = parseOklch(colour);
  return parsed ? oklchToHex(parsed).toUpperCase() : colour.toUpperCase();
}

/** Two colours can share a plain name; the second one gets a number, so the choices never read the same. */
function numbered(options: readonly { hex: string; label: string }[]) {
  const seen = new Map<string, number>();
  return options.map((option) => {
    const n = (seen.get(option.label) ?? 0) + 1;
    seen.set(option.label, n);
    return n === 1 ? option : { ...option, label: `${option.label} ${n}` };
  });
}

function Swatch({
  hex,
  label,
  selected,
  onPick,
}: {
  hex: string | null;
  label: string;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={hex ? W.swatch(label, hex.toUpperCase()) : label}
      title={label}
      onClick={onPick}
      className="flex w-14 flex-col items-center gap-1 rounded-lg text-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-full',
          selected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
        )}
      >
        <span
          className={cn(
            'size-9 rounded-full border border-border',
            hex ? 'bg-(--swatch)' : 'bg-linear-to-br from-card to-muted',
          )}
          style={cssVars({ '--swatch': hex ?? 'transparent' })}
        />
      </span>
      <span className="line-clamp-2 text-xs leading-tight text-muted-foreground">{label}</span>
    </button>
  );
}

function Dot({ hex, className }: { hex: string; className?: string }) {
  return (
    <span
      aria-hidden
      style={cssVars({ '--swatch': hex })}
      className={cn('shrink-0 rounded-full border border-border bg-(--swatch)', className)}
    />
  );
}

/** The shop's colours (T207): a whole style in one tap, then one colour at a time from what is in use now. */
export function ColoursPanel({ content, update, phone, catalogName }: PanelProps) {
  const look = content.look;
  const logoSrc = pictureSrc(content.logo, 512);
  const logo = useLogoColours(logoSrc);
  const [open, setOpen] = React.useState<ColourPart | null>(null);
  const [picking, setPicking] = React.useState(false);

  const reading = logo.status === 'ready' ? logo.reading : null;
  // The styles follow the logo; the brand colour only seeds them when the logo has no colour.
  const fallbackSeed = reading?.seeds[0]?.hex ?? look.brandColor;
  const set = React.useMemo(() => shopStyles(reading, fallbackSeed), [reading, fallbackSeed]);
  const picked = set.styles.find((s) => isStyle(look, s)) ?? null;
  const main = set.seeds[0]?.hex ?? look.brandColor;
  // What customers see now, also when the owner never picked a page or card colour.
  const palette = shopPalette(look.brandColor, look.surface, look.pageColor, look.cardColor);
  const now: Record<ColourPart, string> = {
    page: asHex(palette.shop60),
    cards: asHex(palette.shop30),
    buttons: asHex(palette.shop10),
  };
  const swatches = tuneSwatches(main, now.page);

  const setLook = (next: Partial<Look>, key: string) =>
    update((c) => ({ ...c, look: { ...c.look, ...next } }), key);
  const setPage = (hex: string, key: string) =>
    setLook({ pageColor: hex, surface: surfaceForPage(hex) }, key);

  const brandOptions = numbered(
    [
      ...set.seeds.map((s) => ({ hex: s.hex, label: colourName(s.hex) })),
      { hex: set.partner, label: W.partner },
      { hex: look.brandColor, label: W.now },
    ].filter((o, i, all) => all.findIndex((x) => sameHex(x.hex, o.hex)) === i),
  );

  const tweak = (kind: (typeof STYLE_TWEAKS)[number]) => {
    const base: ShopStyle = picked ?? {
      id: 'white',
      group: 'light',
      seed: main,
      pageColor: now.page,
      cardColor: now.cards,
      brandColor: look.brandColor,
      surface: look.surface,
      score: 0,
      best: false,
      ring: false,
      notes: [],
    };
    const next = tweakStyle({ ...base, pageColor: now.page, cardColor: now.cards }, kind);
    setLook(
      { pageColor: next.pageColor, cardColor: next.cardColor, surface: next.surface },
      `tweak-${kind}`,
    );
  };

  const toggle = (part: ColourPart) => {
    setPicking(false);
    setOpen((current) => (current === part ? null : part));
  };

  const editors: Record<ColourPart, React.ReactNode> = {
    page: (
      <>
        <div className="flex flex-wrap gap-1">
          {swatches.page.map((s) => (
            <Swatch
              key={s.id}
              hex={s.hex}
              label={W.pageSwatches[s.id]}
              selected={sameHex(look.pageColor, s.hex)}
              onPick={() => setPage(s.hex, 'page-swatch')}
            />
          ))}
        </div>
        <AnyColourPicker
          id="editor-page-any"
          label={W.pageColour}
          value={now.page}
          onChange={(hex) => setPage(hex, 'page-any')}
        />
      </>
    ),
    cards: (
      <>
        <div className="flex flex-wrap gap-1">
          <Swatch
            hex={null}
            label={W.cardSwatches.follow}
            selected={look.cardColor === null}
            onPick={() => setLook({ cardColor: null }, 'card-swatch')}
          />
          {swatches.card.map((s) => (
            <Swatch
              key={s.id}
              hex={s.hex}
              label={W.cardSwatches[s.id]}
              selected={sameHex(look.cardColor, s.hex)}
              onPick={() => setLook({ cardColor: s.hex }, 'card-swatch')}
            />
          ))}
        </div>
        <AnyColourPicker
          id="editor-card-any"
          label={W.cardColour}
          value={now.cards}
          onChange={(hex) => setLook({ cardColor: hex }, 'card-any')}
        />
      </>
    ),
    buttons: (
      <>
        <div className="flex flex-wrap gap-1">
          {brandOptions.map((o) => (
            <Swatch
              key={o.hex}
              hex={o.hex}
              label={o.label}
              selected={sameHex(look.brandColor, o.hex)}
              onPick={() => setLook({ brandColor: o.hex.toUpperCase() }, 'brand-swatch')}
            />
          ))}
        </div>
        <AnyColourPicker
          id="editor-brand-any"
          label={W.brandColour}
          value={look.brandColor}
          onChange={(hex) => setLook({ brandColor: hex }, 'brand-any')}
        />
        {logo.status === 'ready' ? (
          picking ? (
            <LogoLoupe
              image={logo.image}
              onPick={(hex) => setLook({ brandColor: hex }, 'loupe')}
              onDone={() => setPicking(false)}
            />
          ) : (
            <Button
              variant="outline"
              className="h-11 self-start md:h-9"
              onClick={() => setPicking(true)}
            >
              <PipetteIcon />
              {W.tapLogo}
            </Button>
          )
        ) : null}
      </>
    ),
  };

  const styleNote =
    logo.status === 'reading'
      ? W.reading
      : reading?.seeds.length
        ? W.stylesNote
        : content.logo
          ? W.noStrong
          : W.stylesNoLogo;

  return (
    <PanelBody footer={<PaletteCheck look={look} />}>
      <section className="flex flex-col gap-3" aria-label={W.styles}>
        <PanelHeading note={styleNote}>{W.styles}</PanelHeading>
        <div className="grid grid-cols-2 gap-2.5" aria-busy={logo.status === 'reading'}>
          {logo.status === 'reading'
            ? Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-23 rounded-2xl" />)
            : set.styles.map((style) => (
                <StyleCard
                  key={style.id}
                  shopStyle={style}
                  selected={picked?.id === style.id}
                  onUse={() => {
                    setLook(styleLook(style), 'style');
                    notify({ title: W.styleOn(styleName(style)), tone: 'success' });
                  }}
                />
              ))}
        </div>
        {picked && picked.notes.length > 0 ? (
          <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
            {picked.notes.map((note) => (
              <li key={note}>{W.notes[note]}</li>
            ))}
          </ul>
        ) : null}
        <div className="grid grid-cols-4 gap-2" role="group" aria-label={W.moreLike}>
          {STYLE_TWEAKS.map((kind) => (
            <Button
              key={kind}
              variant="secondary"
              className="h-11 rounded-xl px-1 text-sm font-semibold md:h-10"
              onClick={() => tweak(kind)}
            >
              {W.tweaks[kind]}
            </Button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 border-t pt-5" aria-label={W.oneColour}>
        <PanelHeading note={open ? W.oneColourHelp : undefined}>{W.oneColour}</PanelHeading>
        {phone ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              {PARTS.map((part) => (
                <Button
                  key={part}
                  variant="outline"
                  aria-expanded={open === part}
                  className="h-12 gap-2 rounded-xl px-2 font-semibold aria-expanded:border-primary aria-expanded:bg-primary-soft aria-expanded:text-primary"
                  onClick={() => toggle(part)}
                >
                  <Dot hex={now[part]} className="size-5" />
                  {PART_WORDS[part].title}
                </Button>
              ))}
            </div>
            {open ? <div className="flex flex-col gap-3">{editors[open]}</div> : null}
          </>
        ) : (
          <ul className="flex flex-col gap-1">
            {PARTS.map((part) => {
              const words = PART_WORDS[part];
              const on = open === part;
              return (
                <li key={part} className="flex flex-col gap-3 py-1.5">
                  <div className="flex items-center gap-3">
                    <Dot hex={now[part]} className="size-8.5" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{words.title}</span>
                      <span className="truncate text-sm text-muted-foreground">{words.help}</span>
                    </span>
                    <Button
                      variant={on ? 'secondary' : 'outline'}
                      className="h-10 rounded-xl px-3.5 font-semibold pointer-coarse:h-11"
                      aria-expanded={on}
                      aria-label={(on ? W.doneAria : W.changeAria)(words.title)}
                      onClick={() => toggle(part)}
                    >
                      {on ? <CheckIcon aria-hidden /> : null}
                      {on ? W.done : W.change}
                    </Button>
                  </div>
                  {on ? <div className="flex flex-col gap-3 pb-2">{editors[part]}</div> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="text-sm text-muted-foreground">{W.everyPage(catalogName)}</p>
    </PanelBody>
  );
}
