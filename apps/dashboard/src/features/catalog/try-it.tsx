import * as React from 'react';
import { CheckIcon, EyeIcon, PlusIcon } from 'lucide-react';
import { formatPeso, type OwnerItem } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { ItemPic } from '@/app/pro/photo';
import { cn } from 'cn';
import { optionPrice, pickText, type ChoiceSet } from './sets.js';

// Before the shop has an item, the preview uses a plain one for ₱100.
const SAMPLE_PRICE = 10_000;

/**
 * What a customer sees when they open the item, drawn with one of the owner's own items. The owner can tap it:
 * the price under it moves the way it will in the app, so "Must pick 1" and "+₱20" explain themselves.
 */
export function TryIt({ set, sample }: { set: ChoiceSet; sample: OwnerItem | undefined }) {
  const item = set.items[0] ?? sample;
  const open = set.options.filter((o) => !o.soldOut);
  const [picked, setPicked] = React.useState<readonly string[]>(() =>
    open.slice(0, Math.max(set.min, 1)).map((o) => o.id),
  );
  const variant = set.options.every((o) => o.plus === null);
  const start = item ? Math.min(...item.variants.map((v) => v.price)) : SAMPLE_PRICE;
  const total = variant
    ? (set.options
        .filter((o) => picked.includes(o.id))
        .map((o) => optionPrice(set, o, set.items[0]))[0] ?? start)
    : start +
      set.options.filter((o) => picked.includes(o.id)).reduce((sum, o) => sum + (o.plus ?? 0), 0);
  const missing = set.min - picked.length;
  return (
    <section aria-label="What customers see" className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
        <EyeIcon aria-hidden="true" className="size-4" />
        Customers see this. Tap to try it
      </h3>
      <div className="flex flex-col gap-3 rounded-3xl border bg-background p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <ItemPic
            name={item?.name ?? 'Your item'}
            photo={item?.photos[0] ?? null}
            width={128}
            className="size-14 rounded-2xl"
          />
          <div className="min-w-0">
            <p className="truncate font-bold">{item?.name ?? 'Your item'}</p>
            <p className="text-sm text-muted-foreground tabular-nums">{formatPeso(start)}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-extrabold">{set.name}</p>
          <span
            className={cn(
              'shrink-0 rounded-md px-2 py-0.5 text-xs font-bold',
              set.min > 0 ? 'bg-primary-soft text-primary' : 'bg-muted text-muted-foreground',
            )}
          >
            {pickText(set)}
          </span>
        </div>
        <ToggleGroup
          aria-label={set.name}
          multiple={set.max > 1}
          value={[...picked]}
          onValueChange={(next) => {
            // The newest tap wins over the limit, as in the shop's app.
            const kept = next.length > set.max ? next.slice(next.length - set.max) : next;
            if (kept.length === 0 && set.min > 0) return;
            setPicked(kept);
          }}
          spacing={1.5}
          className="flex w-full flex-col"
        >
          {set.options.map((o) => {
            const on = picked.includes(o.id);
            const price = optionPrice(set, o, set.items[0]);
            return (
              <ToggleGroupItem
                key={o.id}
                value={o.id}
                disabled={o.soldOut}
                className="h-11 w-full justify-start gap-3 rounded-xl border border-border bg-card px-3 text-left aria-pressed:border-primary aria-pressed:bg-primary-soft"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center border-2',
                    set.max > 1 ? 'rounded-sm' : 'rounded-full',
                    on
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card',
                  )}
                >
                  {on ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{o.name}</span>
                <span className="shrink-0 text-sm font-normal text-muted-foreground tabular-nums">
                  {o.soldOut
                    ? 'Sold out'
                    : price === null
                      ? null
                      : variant
                        ? formatPeso(price)
                        : price > 0
                          ? `+${formatPeso(price)}`
                          : 'Free'}
                </span>
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <p
          aria-live="polite"
          className={cn(
            'flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold tabular-nums',
            missing > 0 ? 'bg-muted text-muted-foreground' : 'bg-foreground text-background',
          )}
        >
          <PlusIcon aria-hidden="true" className="size-4" />
          {missing > 0 ? `Pick ${missing} more` : `Add to basket · ${formatPeso(total)}`}
        </p>
      </div>
    </section>
  );
}
