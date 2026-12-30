import type { MakeCount, ShopKind } from '@smartapp/core';
import { boardWords } from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';

const W = boardWords;

/** Everything still to make across all the orders: a side rail on a tablet, one swipeable line on a phone. */
export function MakeRail({ counts, kind }: { counts: readonly MakeCount[]; kind: ShopKind }) {
  const title = W.kind[kind].now;
  return (
    <aside
      aria-label={title}
      className="shrink-0 border-b bg-card md:flex md:w-52 md:flex-col md:border-r md:border-b-0 xl:w-60"
    >
      <h2 className="px-4 pt-3 text-sm font-bold text-muted-foreground max-md:sr-only">{title}</h2>
      <Scroller
        orientation="horizontal"
        hideScrollbar
        className="md:min-h-0 md:flex-1 md:overflow-y-auto"
      >
        <ul className="flex w-max gap-2 p-3 md:w-full md:flex-col">
          {counts.map((c, i) => (
            <li
              key={c.itemId}
              className={cn(
                staggerIn(i),
                'flex items-center gap-3 rounded-2xl border bg-background p-1.5 pr-3.5',
              )}
            >
              <ItemPic name={c.name} photo={c.photo} width={128} className="size-14" />
              <span className="flex min-w-0 flex-col gap-0.5 max-md:max-w-36">
                <span className="text-2xl leading-none font-extrabold tabular-nums">{c.qty}</span>
                <span className="line-clamp-2 text-xs leading-tight font-semibold text-muted-foreground">
                  {c.name}
                </span>
                {/* One size only says nothing the tickets don't. */}
                {c.sizes.length > 1 ? (
                  <span className="text-xs leading-tight font-bold">
                    {c.sizes.map((s) => W.sizeCount(s.qty, s.label)).join(' · ')}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Scroller>
    </aside>
  );
}
