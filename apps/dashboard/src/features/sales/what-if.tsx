import * as React from 'react';
import { WandSparklesIcon } from 'lucide-react';
import { formatPeso, salesWords, type SalesItem } from '@smartapp/core';
import { Slider } from '@smartapp/ui/components/slider';

const W = salesWords.items;

/** One step of the slider, in centavos: a peso on a ₱15 drink, ₱50 on a ₱2,000 cake. */
export function priceStep(price: number): number {
  if (price < 5_000) return 100;
  if (price < 30_000) return 500;
  if (price < 100_000) return 1_000;
  if (price < 500_000) return 5_000;
  return 10_000;
}

const STEPS_UP = 6;

/** "What if it cost ₱5 more?" answered with the shop's own numbers, before any price is changed. */
export function WhatIf({ item, days }: { item: SalesItem; days: number }) {
  const [more, setMore] = React.useState(0);
  const step = priceStep(item.price);
  // Down to half of what it earns, or a fifth of the price while its cost is not known.
  const room = item.cost === null ? item.price * 0.2 : Math.max(0, item.price - item.cost) / 2;
  const lowest = -Math.max(1, Math.min(STEPS_UP, Math.floor(room / step))) * step;
  const gain = Math.round((more * item.qty * 7) / days / 100) * 100;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <WandSparklesIcon aria-hidden="true" className="size-4 text-highlight" />
          {W.whatIf}
        </h3>
        <span className="text-lg font-extrabold tabular-nums">{formatPeso(item.price + more)}</span>
      </div>
      <Slider
        aria-label={W.tryPrice(item.name)}
        value={[more]}
        min={lowest}
        max={STEPS_UP * step}
        step={step}
        onValueChange={(v) => setMore(typeof v === 'number' ? v : (v[0] ?? 0))}
        className="py-2"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {more === 0 ? (
          W.slide
        ) : (
          <>
            {W.gainBefore}
            <span className="font-extrabold text-foreground tabular-nums">
              {W.gain(formatPeso(Math.abs(gain)), gain > 0)}
            </span>
            {W.gainAfter}
          </>
        )}
      </p>
    </div>
  );
}
