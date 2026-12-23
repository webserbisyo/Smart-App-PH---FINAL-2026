import * as React from 'react';
import { CheckIcon } from 'lucide-react';
import { editorWords, FONT_PAIRS, vocab, type FontPair } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { fontPairVars } from '@smartapp/ui/lib/font-pairs';
import { useShop } from '@/app/shop';
import { PanelBody } from './panel-body.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.brand;

/**
 * Fonts on their own (decisions T79, T207): the 8 pairs, each drawn in its own heading and body font with the
 * shop's name. They download only when this part opens; customers only ever get the shop's pair.
 */
export function FontsPanel({ content, update }: PanelProps) {
  const shop = useShop();
  const value = content.look.fontPair;
  // The pair in use first; the order then stays while the owner tries others.
  const [pairs] = React.useState(() => [value, ...FONT_PAIRS.filter((pair) => pair !== value)]);
  return (
    <PanelBody>
      <p className="text-sm text-muted-foreground">{W.fontsNote}</p>
      <ToggleGroup
        aria-label={W.fonts}
        value={[value]}
        onValueChange={(next) => {
          const pair = FONT_PAIRS.find((p): p is FontPair => p === next[0]);
          if (!pair || pair === value) return;
          update((c) => ({ ...c, look: { ...c.look, fontPair: pair } }), 'font-pair');
          notify({ title: W.fontOn(W.fontPairs[pair].name), tone: 'success' });
        }}
        className="flex w-full flex-col gap-2.5"
      >
        {pairs.map((pair) => {
          const words = W.fontPairs[pair];
          return (
            <ToggleGroupItem
              key={pair}
              value={pair}
              aria-label={`${words.name}, ${words.goodFor}`}
              className="relative h-auto min-h-19 w-full justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left font-normal whitespace-normal text-foreground hover:bg-muted/40 aria-pressed:border-primary aria-pressed:bg-card aria-pressed:ring-1 aria-pressed:ring-primary"
            >
              <span
                style={cssVars(fontPairVars(pair))}
                className="flex min-w-0 flex-col gap-0.5 font-sans"
              >
                <span className="line-clamp-2 font-heading text-lg leading-tight font-semibold">
                  {shop.name}
                </span>
                <span className="text-sm text-muted-foreground">{vocab(shop.kind).sampleLine}</span>
              </span>
              <span className="flex w-24 shrink-0 flex-col items-end text-right">
                <span className="text-sm font-semibold">{words.name}</span>
                <span className="text-xs text-muted-foreground">{words.goodFor}</span>
              </span>
              {pair === value ? (
                <span className="absolute -top-2 -right-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <CheckIcon aria-hidden className="size-3.5" />
                </span>
              ) : null}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </PanelBody>
  );
}
