import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  EyeOffIcon,
  LinkIcon,
  PackageXIcon,
  PencilIcon,
  PiggyBankIcon,
  SendIcon,
  SparklesIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  XIcon,
} from 'lucide-react';
import {
  formatPeso,
  salesWords,
  sharePercent,
  type SalesData,
  type SalesItem,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';
import { useCan } from '@/app/me';
import { LinePhoto } from '@/app/orders/item-photo';
import { dayShort } from './numbers.js';
import { WhatIf } from './what-if.js';

const W = salesWords.items;
// Fewer days than a week say too little about a price.
const WHAT_IF_DAYS = 7;

/** "18 more" with its arrow; the words carry it, not a red or green number (T198). */
export function ChangeTag({ item }: { item: SalesItem }) {
  if (!item.active)
    return (
      <Badge variant="secondary" radius="full" size="lg">
        <EyeOffIcon aria-hidden="true" />
        {W.off}
      </Badge>
    );
  switch (item.trend) {
    case 'new':
      return (
        <Badge variant="outline" radius="full" size="lg">
          <SparklesIcon aria-hidden="true" />
          {W.new}
        </Badge>
      );
    case 'none':
      return (
        <Badge variant="secondary" radius="full" size="lg">
          <PackageXIcon aria-hidden="true" />
          {W.none}
        </Badge>
      );
    case 'same':
      return (
        <Badge variant="secondary" radius="full" size="lg">
          {W.same}
        </Badge>
      );
    case 'up':
      return (
        <Badge variant="outline" radius="full" size="lg" className="text-chart-1">
          <TrendingUpIcon aria-hidden="true" />
          {W.more(item.qty - item.before)}
        </Badge>
      );
    case 'down':
      return (
        <Badge variant="outline" radius="full" size="lg" className="text-muted-foreground">
          <TrendingDownIcon aria-hidden="true" />
          {W.less(item.before - item.qty)}
        </Badge>
      );
  }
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

/** Price less cost is what one piece earns; a button asks for the cost while there is none. */
function Earning({ item, onCosts }: { item: SalesItem; onCosts: () => void }) {
  if (item.cost === null)
    return (
      <Button
        variant="outline"
        className="h-auto min-h-16 justify-start gap-3 rounded-2xl p-3 text-left whitespace-normal"
        onClick={onCosts}
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-chart-2/15 text-chart-2"
        >
          <PiggyBankIcon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-bold">{W.addCost}</span>
          <span className="text-xs font-normal text-muted-foreground">{W.addCostLine}</span>
        </span>
        <ArrowRightIcon aria-hidden="true" className="text-muted-foreground" />
      </Button>
    );
  return (
    <div className="flex flex-col gap-1.5">
      <dl className="flex items-center gap-1.5">
        <MoneyCell label={W.price} value={formatPeso(item.price)} />
        <span aria-hidden="true" className="text-muted-foreground">
          −
        </span>
        <MoneyCell label={W.costs} value={formatPeso(item.cost)} />
        <span aria-hidden="true" className="text-muted-foreground">
          =
        </span>
        <MoneyCell label={W.earns} value={formatPeso(item.price - item.cost)} strong />
      </dl>
      <div className="flex min-h-8 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{item.size === null ? null : W.size(item.size)}</span>
        <Button
          variant="ghost"
          size="sm"
          className="-mr-2 h-11 shrink-0 gap-1 font-bold text-primary md:h-8"
          onClick={onCosts}
        >
          <PencilIcon aria-hidden="true" />
          {W.change}
        </Button>
      </div>
    </div>
  );
}

/** How many were sold in each hour or day, the best one solid. */
function SoldBars({ item, slots }: { item: SalesItem; slots: SalesData['slots'] }) {
  const most = Math.max(1, ...item.perSlot);
  const few = item.perSlot.length <= 8;
  const days = slots[0]?.hour === null;
  return (
    <div
      role="img"
      aria-label={(days ? W.eachDay : W.eachHour)(item.perSlot.join(', '))}
      className={cn(
        'flex h-28 items-end',
        few ? 'gap-1' : item.perSlot.length > 31 ? 'gap-px' : 'gap-0.5',
      )}
    >
      {item.perSlot.map((n, i) => {
        const slot = slots[i];
        const best = n === most;
        return (
          <span
            key={i}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            {few ? (
              <span
                className={cn('text-xs font-bold tabular-nums', !best && 'text-muted-foreground')}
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
            {few && slot && slot.hour === null ? (
              <span className="text-xs text-muted-foreground">
                {dayShort(slot.date).slice(0, 2)}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

/** One item's story: its photo, how it sold day by day, what it earns and what to do with it. */
export function ItemDock({
  item,
  data,
  onCosts,
  onClose,
}: {
  item: SalesItem;
  data: SalesData;
  onCosts: () => void;
  // Left out where the panel stays beside the list.
  onClose?: (() => void) | undefined;
}) {
  const mayMenu = useCan('menu:manage');
  const mayNews = useCan('members:manage');
  const pairs = item.pairIds
    .flatMap((id) => data.items.find((i) => i.itemId === id) ?? [])
    .slice(0, 3);
  const all = data.items.reduce((n, i) => n + i.sales, 0);
  const days = data.step === 'day' ? data.slots.length : 1;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative shrink-0">
        <ItemPic
          name={item.name}
          photo={item.photo}
          width={640}
          className="aspect-video size-auto w-full rounded-none text-3xl"
        />
        {onClose ? (
          <Button
            variant="secondary"
            size="icon"
            className="absolute top-3 right-3 size-11 rounded-full shadow-md"
            aria-label={W.close}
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
              <h2 className="text-lg leading-snug font-extrabold">{item.name}</h2>
              <p className="text-sm text-muted-foreground tabular-nums">
                {W.facts(item.qty, formatPeso(item.sales), sharePercent(item.sales, all))}
              </p>
            </div>
            <ChangeTag item={item} />
          </div>

          {item.qty > 0 ? (
            <SoldBars item={item} slots={data.slots} />
          ) : (
            <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
              {item.trend === 'new' ? W.nobodyNew : W.nobody}
            </p>
          )}

          {data.costs && item.active ? <Earning item={item} onCosts={onCosts} /> : null}

          {mayMenu && item.active && item.qty > 0 && days >= WHAT_IF_DAYS ? (
            <WhatIf key={item.itemId} item={item} days={days} />
          ) : null}

          {pairs.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <LinkIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                {W.pairs}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {pairs.map((p) => (
                  <li
                    key={p.itemId}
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
      {item.active && (mayNews || mayMenu) ? (
        <div className="flex shrink-0 gap-2 border-t p-3">
          {mayNews ? (
            <Button
              variant="outline"
              className="h-11 flex-1 gap-1.5 font-bold"
              nativeButton={false}
              render={<Link to="/members/news/new" />}
            >
              <SendIcon aria-hidden="true" />
              {W.news}
            </Button>
          ) : null}
          {mayMenu ? (
            <Button
              className="h-11 flex-1 gap-1.5 font-bold"
              nativeButton={false}
              render={<Link to="/catalog/$itemId" params={{ itemId: item.itemId }} />}
            >
              {W.open}
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
