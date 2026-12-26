import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  LinkIcon,
  PackageXIcon,
  SendIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WandSparklesIcon,
  XIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  manilaToDate,
  sharePercent,
  type HomeSlot,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Slider } from '@smartapp/ui/components/slider';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { LinePhoto } from '@/app/orders/item-photo';
import { ItemPic } from '@/app/pro/photo';
import type { ItemRow } from './numbers.js';

/** "18 more than before" with its arrow; the words carry it, not a red or green number (T198). */
export function ChangeTag({ row }: { row: ItemRow }) {
  const gap = row.qty - row.before;
  if (row.qty === 0)
    return (
      <Badge variant="secondary" radius="full" size="lg">
        <PackageXIcon aria-hidden="true" />
        Not selling
      </Badge>
    );
  if (gap === 0)
    return (
      <Badge variant="secondary" radius="full" size="lg">
        Same as before
      </Badge>
    );
  const Icon = gap > 0 ? TrendingUpIcon : TrendingDownIcon;
  return (
    <Badge
      variant="outline"
      radius="full"
      size="lg"
      className={cn(gap > 0 ? 'text-chart-1' : 'text-muted-foreground')}
    >
      <Icon aria-hidden="true" />
      {Math.abs(gap)} {gap > 0 ? 'more' : 'less'}
    </Badge>
  );
}

function MoneyCell({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-2.5',
        strong ? 'bg-chart-2/15' : 'bg-muted/60',
      )}
    >
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}

/** "What if it cost ₱5 more?" answered with the shop's own numbers, before any price is changed. */
function WhatIf({ row, days }: { row: ItemRow; days: number }) {
  const [more, setMore] = React.useState(0);
  const lowest = -Math.floor((row.price - row.cost) / 200 / 5) * 5;
  const gain = Math.round((more * 100 * row.qty * 7) / Math.max(1, days) / 100) * 100;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <WandSparklesIcon aria-hidden="true" className="size-4 text-highlight" />
          What if it cost
        </h3>
        <span className="text-lg font-extrabold tabular-nums">
          {formatPeso(row.price + more * 100)}
        </span>
      </div>
      <Slider
        aria-label={`Try a price for ${row.name}`}
        value={[more]}
        min={Math.min(-5, lowest)}
        max={30}
        step={5}
        onValueChange={(v) => setMore(typeof v === 'number' ? v : (v[0] ?? 0))}
        className="py-2"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {more === 0 ? (
          'Slide to try a price. Nothing changes in your shop.'
        ) : (
          <>
            About{' '}
            <span className="font-extrabold text-foreground tabular-nums">
              {formatPeso(Math.abs(gain))} {gain > 0 ? 'more' : 'less'} a week
            </span>{' '}
            if the same people buy it.
          </>
        )}
      </p>
    </div>
  );
}

/** One item's story: its photo, how it sold day by day, what it earns and what to do with it. */
export function ItemDock({
  row,
  rows,
  slots,
  total,
  onClose,
}: {
  row: ItemRow;
  rows: readonly ItemRow[];
  slots: readonly HomeSlot[];
  total: number;
  // Left out where the panel stays beside the list.
  onClose?: (() => void) | undefined;
}) {
  const most = Math.max(1, ...row.days);
  const pairs = row.pairIds.flatMap((id) => rows.find((r) => r.id === id) ?? []).slice(0, 3);
  const earns = row.price - row.cost;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative shrink-0">
        <ItemPic
          name={row.name}
          photo={row.photo}
          width={640}
          className="aspect-video size-auto w-full rounded-none text-3xl"
        />
        {onClose ? (
          <Button
            variant="secondary"
            size="icon"
            className="absolute top-3 right-3 size-11 rounded-full shadow-md"
            aria-label="Close"
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <ScrollHint className="px-4">
        <div className="flex flex-col gap-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <h2 className="text-lg leading-snug font-extrabold">{row.name}</h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                {row.qty} sold · {formatPeso(row.sales)} · {sharePercent(row.sales, total)}% of
                sales
              </p>
            </div>
            <ChangeTag row={row} />
          </div>

          {row.qty > 0 ? (
            <div
              role="img"
              aria-label={`Sold each day: ${row.days.join(', ')}`}
              className="flex h-28 items-end gap-1"
            >
              {row.days.map((n, i) => {
                const slot = slots[i];
                const best = n === most;
                return (
                  <span
                    key={i}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                  >
                    {row.days.length <= 8 ? (
                      <span
                        className={cn(
                          'text-xs font-bold tabular-nums',
                          !best && 'text-muted-foreground',
                        )}
                      >
                        {n}
                      </span>
                    ) : null}
                    <span className="flex w-full flex-1 items-end">
                      <span
                        style={cssVars({ '--bar': `${Math.round((n / most) * 100)}%` })}
                        className={cn(
                          'h-(--bar) min-h-1 w-full rounded-t-md bg-chart-1',
                          !best && 'opacity-45',
                        )}
                      />
                    </span>
                    {row.days.length <= 8 && slot && slot.hour === null ? (
                      <span className="text-xs text-muted-foreground">
                        {formatManila(manilaToDate(slot.date, '12:00'), 'day').slice(0, 2)}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
              Nobody ordered this on these days. Try a new photo, a lower price or pair it with a
              best seller.
            </p>
          )}

          <dl className="flex items-center gap-1.5">
            <MoneyCell label="Price" value={formatPeso(row.price)} />
            <span aria-hidden="true" className="text-muted-foreground">
              −
            </span>
            <MoneyCell label="Costs you" value={formatPeso(row.cost)} />
            <span aria-hidden="true" className="text-muted-foreground">
              =
            </span>
            <MoneyCell label="You earn" value={formatPeso(earns)} strong />
          </dl>

          {row.qty > 0 ? <WhatIf key={row.id} row={row} days={slots.length} /> : null}

          {pairs.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <LinkIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                Goes well with
              </h3>
              <ul className="flex flex-wrap gap-2">
                {pairs.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm font-semibold"
                  >
                    <LinePhoto line={p} className="size-7 rounded-full" />
                    {p.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </ScrollHint>
      <div className="flex shrink-0 gap-2 border-t p-3">
        <Button
          variant="outline"
          className="h-11 flex-1 gap-1.5 font-bold"
          nativeButton={false}
          render={<Link to="/members/news/new" />}
        >
          <SendIcon aria-hidden="true" />
          Send News
        </Button>
        <Button
          className="h-11 flex-1 gap-1.5 font-bold"
          nativeButton={false}
          render={<Link to="/catalog/$itemId" params={{ itemId: row.id }} />}
        >
          Open item
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
