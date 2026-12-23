import { CircleCheckIcon } from 'lucide-react';
import { colourFamily, editorWords, shopPalette } from '@smartapp/core';
import type { ShopStyle } from '@smartapp/core/rules/style-designer';
import { Badge } from '@smartapp/ui/components/badge';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';

const W = editorWords.brand;

/** The style's name: "Clean white", "Deep red", "Big gold" (decision T76). */
export function styleName(style: ShopStyle): string {
  const colour = editorWords.colours[colourFamily(style.seed)];
  const name = W.styleNames[style.id];
  return typeof name === 'function' ? name(colour) : name;
}

/** A shop look as CSS variables for the little previews: page, cards, button and the words on each. */
export function lookVars(look: {
  brandColor: string;
  surface: 'light' | 'dark';
  pageColor: string | null;
  cardColor: string | null;
}) {
  const p = shopPalette(look.brandColor, look.surface, look.pageColor, look.cardColor);
  return {
    palette: p,
    vars: {
      '--sp-60': p.shop60,
      '--sp-60-fg': p.page.foreground,
      '--sp-30': p.shop30,
      '--sp-30-fg': p.foreground,
      '--sp-10': p.shop10,
      '--sp-10-fg': p.shop10Foreground,
      '--sp-soft': p.shop10Soft,
      '--sp-price': p.shop10Text,
    },
  };
}

/** One style in "Pick a style" (T207): the page, a card with words on it and a button, in its colours. */
export function StyleCard({
  shopStyle: style,
  selected,
  onUse,
}: {
  shopStyle: ShopStyle;
  selected: boolean;
  onUse: () => void;
}) {
  const name = styleName(style);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={style.best ? `${W.styleAria(name)}, ${W.best}` : W.styleAria(name)}
      onClick={onUse}
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-2xl border p-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        selected
          ? 'border-primary ring-1 ring-primary'
          : 'border-border hover-hover:hover:bg-muted',
      )}
    >
      <span
        aria-hidden
        style={cssVars(lookVars(style).vars)}
        className="flex flex-col gap-1.5 rounded-xl border border-border bg-(--sp-60) p-1.5"
      >
        <span className="flex h-4 items-center rounded-md bg-(--sp-30) px-1.5">
          <span className="h-1.5 w-3/5 rounded-full bg-(--sp-30-fg) opacity-75" />
        </span>
        <span className="h-3 w-3/5 rounded-full bg-(--sp-10)" />
      </span>
      <span className="flex min-h-6 min-w-0 items-center gap-1.5 px-1">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
        {selected ? (
          <CircleCheckIcon className="size-4.5 shrink-0 text-primary" aria-hidden />
        ) : style.best ? (
          <Badge variant="secondary" aria-hidden>
            {W.bestShort}
          </Badge>
        ) : null}
      </span>
    </button>
  );
}
