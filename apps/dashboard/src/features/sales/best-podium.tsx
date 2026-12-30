import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, CrownIcon } from 'lucide-react';
import { formatPeso, salesWords, type SalesItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { ItemPic } from '@/app/item-pic';
import { LinePhoto } from '@/app/orders/item-photo';
import type { SalesSearch } from './search.js';

const W = salesWords.best;

/** The best sellers with their photos: the first three big, the next ones as rows. Tap one to open it. */
export function BestPodium({
  items,
  className,
}: {
  items: readonly SalesItem[];
  className?: string | undefined;
}) {
  const sold = items.filter((r) => r.qty > 0);
  const top = sold.slice(0, 3);
  const next = sold.slice(3, 6);
  const most = Math.max(1, sold[0]?.qty ?? 1);
  return (
    <HomeCard
      id="best"
      title={W.title}
      className={cn('rounded-2xl', className)}
      action={
        <Button
          variant="ghost"
          size="sm"
          className="-my-1.5 -mr-2 h-11 gap-1 font-bold text-primary md:h-8"
          nativeButton={false}
          render={<Link to="/sales/items" search={(s: SalesSearch) => s} preload="intent" />}
        >
          {W.all}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      }
    >
      {top.length === 0 ? (
        <p className="flex min-h-40 flex-1 items-center justify-center text-sm text-muted-foreground">
          {W.none}
        </p>
      ) : (
        <>
          <ol className="grid grid-cols-3 gap-2.5">
            {top.map((r, i) => (
              <li key={r.itemId} className="min-w-0">
                <Link
                  to="/sales/items"
                  search={(s: SalesSearch) => ({ ...s, item: r.itemId })}
                  className="group flex flex-col gap-1.5 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ItemPic
                    name={r.name}
                    photo={r.photo}
                    width={320}
                    className="aspect-square size-auto w-full rounded-2xl"
                  >
                    <span
                      className={cn(
                        'absolute top-1.5 left-1.5 flex h-7 items-center gap-1 rounded-full px-2 text-xs font-extrabold',
                        i === 0
                          ? 'bg-highlight text-highlight-foreground'
                          : 'bg-card text-foreground shadow-xs',
                      )}
                    >
                      {i === 0 ? <CrownIcon className="size-3.5" /> : null}
                      {i + 1}
                    </span>
                  </ItemPic>
                  <span className="flex flex-col px-0.5">
                    <span className="truncate text-sm font-bold group-hover:underline">
                      {r.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground tabular-nums">
                      <span className="font-bold text-foreground">{W.sold(r.qty)}</span>
                      <span className="max-sm:hidden"> · {formatPeso(r.sales)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            {/* A young shop sees the places its next items will take. */}
            {[1, 2, 3].slice(top.length).map((place) => (
              <li
                key={place}
                aria-hidden="true"
                className="flex aspect-square items-center justify-center rounded-2xl border border-dashed border-border-strong text-lg font-extrabold text-muted-foreground"
              >
                {place}
              </li>
            ))}
          </ol>
          <ol start={4} className="flex flex-col gap-1 border-t pt-2 empty:hidden">
            {next.map((r, i) => (
              <li key={r.itemId}>
                <Link
                  to="/sales/items"
                  search={(s: SalesSearch) => ({ ...s, item: r.itemId })}
                  className="-mx-1.5 flex min-h-11 items-center gap-3 rounded-xl px-1.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="w-3 text-center text-sm font-bold text-muted-foreground tabular-nums">
                    {i + 4}
                  </span>
                  <LinePhoto line={r} className="size-9 rounded-lg" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-sm font-semibold">{r.name}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <span
                        style={cssVars({ '--share': `${Math.round((r.qty / most) * 100)}%` })}
                        className="block h-full w-(--share) rounded-full bg-chart-1"
                      />
                    </span>
                  </span>
                  <span className="text-sm font-bold tabular-nums">{r.qty}</span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </HomeCard>
  );
}
