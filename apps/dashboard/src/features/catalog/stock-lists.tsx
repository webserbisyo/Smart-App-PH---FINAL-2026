import * as React from 'react';
import {
  CheckIcon,
  ClockIcon,
  CopyIcon,
  FlameIcon,
  PackageXIcon,
  PlusIcon,
  ShoppingBasketIcon,
  TrendingDownIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  formatClock,
  formatManila,
  stockShare,
  stockWords,
  type StockLevel,
  type StockSize,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { notify } from '@smartapp/ui/compositions/notify';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';
import { useShop } from '@/app/shop';
import type { StockRow } from './stock-rows.js';

const W = stockWords;

// Green = enough, amber = buy soon, red = none left: icon, word and colour together.
const LOOK: Readonly<
  Record<StockLevel, { icon: LucideIcon; bar: string; text: string; tint: string }>
> = {
  ok: { icon: ClockIcon, bar: 'bg-success', text: 'text-foreground', tint: 'text-success-text' },
  low: {
    icon: TrendingDownIcon,
    bar: 'bg-warning',
    text: 'text-warning-text',
    tint: 'text-warning-text',
  },
  out: {
    icon: PackageXIcon,
    bar: 'bg-destructive',
    text: 'text-destructive-text',
    tint: 'text-destructive-text',
  },
};

function lastsText({ left, shelf, lasts }: StockSize): string {
  if (left < 0 && shelf < 0) return W.lasts.over(-shelf);
  if (left <= 0) return W.lasts.out;
  if (lasts === null) return W.lasts.unknown;
  if (lasts.kind === 'today') return W.lasts.today;
  return lasts.kind === 'days' ? W.lasts.days(lasts.days) : W.lasts.until(formatClock(lasts.at));
}

/** One size: how full its shelf is, how long it lasts, and one button to add what came in. */
export function StockLine({
  row,
  index,
  onFill,
}: {
  row: StockRow;
  index: number;
  onFill: (row: StockRow) => void;
}) {
  const { size, level, name } = row;
  const look = LOOK[level];
  const promised = size.shelf - size.left;
  return (
    <li
      className={cn('flex items-center gap-3 px-3 py-2.5 sm:gap-3.5 sm:px-3.5', staggerIn(index))}
    >
      <ItemPic
        name={name}
        photo={row.photo}
        width={128}
        className={cn('size-12 sm:size-14', level === 'out' && 'opacity-50 grayscale')}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 text-sm leading-snug font-bold">{name}</span>
        <span
          aria-hidden="true"
          className="h-2 w-full max-w-md overflow-hidden rounded-full bg-muted"
        >
          <span
            style={cssVars({ '--left': `${stockShare(size)}%` })}
            className={cn(
              'block h-full w-(--left) rounded-full transition-all duration-slow',
              look.bar,
            )}
          />
        </span>
        <span
          className={cn(
            'flex min-w-0 items-start gap-1.5 text-xs',
            level === 'ok' ? 'text-muted-foreground' : cn('font-semibold', look.text),
          )}
        >
          <look.icon aria-hidden="true" className={cn('mt-px size-3.5 shrink-0', look.tint)} />
          <span className="line-clamp-2">
            {lastsText(size)}
            {promised > 0 ? (
              <span className="font-normal text-muted-foreground"> · {W.promised(promised)}</span>
            ) : null}
          </span>
        </span>
      </span>
      <span className="flex min-w-9 flex-col items-end sm:min-w-14">
        <span className={cn('text-xl leading-tight font-extrabold tabular-nums', look.text)}>
          {Math.max(0, size.left)}
        </span>
        <span className="text-xs text-muted-foreground">{W.left}</span>
      </span>
      <Button
        variant="outline"
        className={cn(
          'size-11 gap-1.5 font-bold sm:w-auto sm:px-3.5 md:h-10',
          level !== 'ok' &&
            'border-primary/30 bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary dark:border-primary/50 dark:bg-primary-soft dark:hover:bg-primary-soft',
        )}
        aria-label={W.addTo(name)}
        onClick={() => onFill(row)}
      >
        <PlusIcon aria-hidden="true" />
        <span className="max-sm:hidden">{W.add}</span>
      </Button>
    </li>
  );
}

function CardHead({
  id,
  icon: Icon,
  tone,
  title,
  line,
}: {
  id: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  line: string;
}) {
  return (
    <div className="flex items-center gap-3 border-b p-4">
      <span
        aria-hidden="true"
        className={cn('flex size-11 items-center justify-center rounded-xl', tone)}
      >
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col">
        <h2 id={id} className="text-base font-extrabold">
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{line}</p>
      </div>
    </div>
  );
}

/** What to buy, written by itself from what is low. Tick it off when it is bought, or copy it for someone. */
export function BuyList({
  rows,
  onFill,
  fill = false,
}: {
  rows: readonly StockRow[];
  onFill: (row: StockRow) => void;
  fill?: boolean;
}) {
  const shop = useShop();
  const titleId = React.useId();
  const [got, setGot] = React.useState<ReadonlySet<string>>(new Set());
  const copy = () => {
    const lines = rows.filter((r) => !got.has(r.variantId)).map((r) => W.buy.row(r.name, r.buy));
    const text = [W.buy.head(shop.name, formatManila(new Date(), 'date')), ...lines].join('\n');
    // Some browsers have no clipboard at all outside https.
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => notify({ title: W.buy.copied, tone: 'success' }))
      .catch(() => notify({ title: W.buy.cantCopy, tone: 'error' }));
  };
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col rounded-2xl border bg-card shadow-xs', fill && 'min-h-48')}
    >
      <CardHead
        id={titleId}
        icon={ShoppingBasketIcon}
        tone="bg-highlight/20 text-warning-text"
        title={W.buy.title}
        line={W.buy.line}
      />
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <CheckIcon aria-hidden="true" className="size-8 text-success-text" />
          <p className="text-sm font-bold">{W.buy.noneTitle}</p>
          <p className="max-w-56 text-sm text-muted-foreground">{W.buy.none}</p>
        </div>
      ) : (
        <ScrollHint>
          <ul className="divide-y px-4">
            {rows.map((r) => {
              const id = `${titleId}-${r.variantId}`;
              const has = got.has(r.variantId);
              return (
                <li key={r.variantId}>
                  <label
                    htmlFor={id}
                    className="flex min-h-14 cursor-pointer items-center gap-3 py-2"
                  >
                    <Checkbox
                      id={id}
                      checked={has}
                      onCheckedChange={(on) => {
                        setGot((b) => {
                          const next = new Set(b);
                          if (on) next.add(r.variantId);
                          else next.delete(r.variantId);
                          return next;
                        });
                        if (on) onFill(r);
                      }}
                      className="size-6 rounded-sm"
                    />
                    <ItemPic name={r.name} photo={r.photo} width={128} className="size-10" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={cn(
                          'truncate text-sm font-semibold',
                          has && 'text-muted-foreground line-through',
                        )}
                      >
                        {r.name}
                      </span>
                      <span className={cn('text-xs font-semibold', LOOK[r.level].text)}>
                        {r.size.left <= 0 ? W.buy.noneLeft : W.buy.someLeft(r.size.left)}
                      </span>
                    </span>
                    <span className="flex flex-col items-end">
                      <span className="text-xs text-muted-foreground">{W.buy.buy}</span>
                      <span className="text-base leading-tight font-extrabold tabular-nums">
                        {r.buy}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </ScrollHint>
      )}
      {rows.length > 0 ? (
        <div className="border-t p-3">
          <Button variant="outline" className="h-11 w-full gap-2 font-bold" onClick={copy}>
            <CopyIcon aria-hidden="true" />
            {W.buy.send}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** What leaves the shelf fastest, so the owner knows what to never run out of. */
export function FastList({ rows }: { rows: readonly StockRow[] }) {
  const titleId = React.useId();
  const top = rows
    .filter((r) => r.size.perDay > 0)
    .sort((a, b) => b.size.perDay - a.size.perDay)
    .slice(0, 6);
  const most = top[0]?.size.perDay ?? 1;
  if (top.length === 0) return null;
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-h-48 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <CardHead
        id={titleId}
        icon={FlameIcon}
        tone="bg-chart-2/15 text-chart-2"
        title={W.fast.title}
        line={W.fast.line}
      />
      <ScrollHint>
        <ul className="flex flex-col gap-3 p-4">
          {top.map((r) => (
            <li key={r.variantId} className="flex items-center gap-3">
              <ItemPic name={r.name} photo={r.photo} width={128} className="size-10" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-sm font-semibold">{r.name}</span>
                <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    style={cssVars({ '--speed': `${(r.size.perDay / most) * 100}%` })}
                    className="block h-full w-(--speed) rounded-full bg-chart-2"
                  />
                </span>
              </span>
              <span className="text-sm font-extrabold tabular-nums">
                {Math.max(1, Math.round(r.size.perDay))}
                <span className="pl-1 text-xs font-normal text-muted-foreground">
                  {W.fast.aDay}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </ScrollHint>
    </section>
  );
}
