import * as React from 'react';
import {
  ChevronRightIcon,
  MoonStarIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TrophyIcon,
} from 'lucide-react';
import { formatPeso, salesWords, type SalesData, type SalesItem } from '@smartapp/core';
import { Drawer, DrawerContent, DrawerTitle } from '@smartapp/ui/components/drawer';
import { Sheet, SheetContent, SheetTitle } from '@smartapp/ui/components/sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { PageEmpty } from '@/app/page-state';
import { ItemPic } from '@/app/item-pic';
import { Tiles, type Tile } from '@/app/number-tiles';
import { useCostsSheet } from '@/app/sales/costs-sheet';
import { useMediaQuery } from '@/app/use-media-query';
import { SalesTabPage } from '../frame.js';
import { ChangeTag, ItemDock } from '../item-dock.js';
import { aboutPeso, inGroup } from '../numbers.js';
import { SALES_GROUPS, useSalesSearch, useSetSalesSearch, type SalesGroup } from '../search.js';

const W = salesWords.items;

const LOOK: Readonly<Record<SalesGroup, { icon: Tile<SalesGroup>['icon']; tone: string }>> = {
  best: { icon: TrophyIcon, tone: 'bg-highlight/20 text-warning-text' },
  rising: { icon: TrendingUpIcon, tone: 'bg-chart-1/15 text-chart-1' },
  slowing: { icon: TrendingDownIcon, tone: 'bg-chart-2/15 text-chart-2' },
  still: { icon: MoonStarIcon, tone: 'bg-muted text-muted-foreground' },
};

/** Sales › Items: the menu by how it sells, four groups on top and the picked item's story beside the list. */
export function SalesItemsScreen() {
  const wide = useMediaQuery('(min-width: 1280px)');
  return (
    <SalesTabPage tab="items" pane={wide}>
      {({ data }) => <Items data={data} wide={wide} />}
    </SalesTabPage>
  );
}

/** What the item's sales left, when its cost is known and may be seen. */
function earnText(item: SalesItem): string | null {
  if (item.left === null || item.qty === 0) return null;
  return item.left < 0 ? W.lose(aboutPeso(-item.left)) : W.earn(aboutPeso(item.left));
}

function Items({ data, wide }: { data: SalesData; wide: boolean }) {
  const search = useSalesSearch();
  const setSearch = useSetSalesSearch();
  const phone = useFormFactor() === 'phone';
  const group = search.group ?? 'best';
  const costs = useCostsSheet();
  const { items } = data;
  const list = inGroup(items, group);
  const open = items.find((i) => i.itemId === search.item) ?? (wide ? list[0] : undefined);
  // Keep the last item while the sheet slides away.
  const [last, setLast] = React.useState(open);
  if (open && open !== last) setLast(open);
  const most = Math.max(1, ...list.map((r) => r.qty));
  const close = () => setSearch({ item: undefined });

  const tiles: Tile<SalesGroup>[] = SALES_GROUPS.map((g) => ({
    id: g,
    icon: LOOK[g].icon,
    tone: LOOK[g].tone,
    label: W.groups[g],
    value: String(inGroup(items, g).length),
  }));

  const table = (
    <ol className="divide-y">
      {list.map((r, i) => (
        <li key={r.itemId} className={i < 6 ? staggerIn(i) : undefined}>
          <button
            type="button"
            aria-current={wide && open?.itemId === r.itemId ? 'true' : undefined}
            onClick={() => setSearch({ item: r.itemId })}
            className="group flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-current:bg-primary-soft"
          >
            <span className="w-5 shrink-0 text-center text-sm font-bold text-muted-foreground tabular-nums">
              {i + 1}
            </span>
            <ItemPic name={r.name} photo={r.photo} width={128} className="size-13 rounded-xl" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="line-clamp-2 text-sm leading-snug font-bold md:text-base">
                {r.name}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-muted">
                <span
                  style={cssVars({ '--share': `${Math.round((r.qty / most) * 100)}%` })}
                  className="block h-full w-(--share) rounded-full bg-chart-1"
                />
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatPeso(r.sales)}
                {earnText(r) ? (
                  <span className="max-sm:block">
                    <span className="max-sm:hidden"> · </span>
                    {earnText(r)}
                  </span>
                ) : null}
              </span>
            </span>
            {/* One width for every row, so the bars start and end at the same place and can be compared. */}
            <span className="flex w-20 shrink-0 flex-col items-end gap-1">
              <span className="text-base font-extrabold tabular-nums">
                {r.qty}
                <span className="text-xs font-medium text-muted-foreground"> {W.sold}</span>
              </span>
              <ChangeTag item={r} />
            </span>
            {wide ? null : (
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground max-sm:hidden"
              />
            )}
          </button>
        </li>
      ))}
    </ol>
  );

  const body =
    list.length === 0 ? (
      <PageEmpty
        icon={<MoonStarIcon className="size-8 text-muted-foreground" />}
        title={W.empty}
        description={W.emptyLine}
      />
    ) : (
      table
    );

  return (
    <>
      <div className={cn('flex gap-4', wide && 'min-h-0 flex-1')}>
        <div className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0')}>
          <Tiles
            tiles={tiles}
            value={group}
            onChange={(g) => setSearch({ group: g === 'best' ? undefined : g, item: undefined })}
            label={W.groupsLabel}
          />
          <section
            aria-label={W.groups[group]}
            className={cn(
              'overflow-hidden rounded-2xl border bg-card shadow-xs',
              wide && 'flex min-h-0 flex-1 flex-col',
            )}
          >
            {wide ? <ScrollHint>{body}</ScrollHint> : body}
          </section>
        </div>
        {wide ? (
          <aside
            aria-label={W.picked}
            className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
          >
            {open ? (
              <ItemDock item={open} data={data} onCosts={() => costs.open(open.itemId)} />
            ) : null}
          </aside>
        ) : null}
      </div>
      {wide ? null : phone ? (
        <Drawer open={open !== undefined} onOpenChange={(o) => (o ? undefined : close())}>
          <DrawerContent className="max-h-vh-92 overflow-hidden pb-safe">
            <DrawerTitle className="sr-only">{last?.name}</DrawerTitle>
            {last ? (
              <ItemDock
                item={last}
                data={data}
                onCosts={() => costs.open(last.itemId)}
                onClose={close}
              />
            ) : null}
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={open !== undefined} onOpenChange={(o) => (o ? undefined : close())}>
          <SheetContent side="right" showCloseButton={false} className="gap-0 overflow-hidden p-0">
            <SheetTitle className="sr-only">{last?.name}</SheetTitle>
            {last ? (
              <ItemDock
                item={last}
                data={data}
                onCosts={() => costs.open(last.itemId)}
                onClose={close}
              />
            ) : null}
          </SheetContent>
        </Sheet>
      )}
      {costs.sheet}
    </>
  );
}
