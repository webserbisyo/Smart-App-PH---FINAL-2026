import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CalendarHeartIcon,
  LightbulbIcon,
  MoonStarIcon,
  PiggyBankIcon,
  StampIcon,
  TrendingUpIcon,
} from 'lucide-react';
import { formatPesoShort, salesWords, type SalesData, type SalesItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';
import { useCan } from '@/app/me';
import { useShareShop } from '@/app/shell/share-shop';
import { inGroup, slowestDay, weekdayText } from './numbers.js';
import type { SalesSearch } from './search.js';

const W = salesWords.moves;
const MOVES_MAX = 4;
// One to four cards always fill the row.
const GRID = ['', 'xl:grid-cols-2', 'xl:grid-cols-3', 'xl:grid-cols-4'] as const;

interface Move {
  id: string;
  art: React.ReactNode;
  title: string;
  why: string;
  action: React.ReactNode;
}

const ART = 'flex size-14 shrink-0 items-center justify-center rounded-2xl *:size-7';
const ACTION = 'h-11 w-full gap-1.5 font-bold md:h-9';

function PhotoArt({
  item,
  badge,
  tone,
}: {
  item: SalesItem;
  badge: React.ReactNode;
  tone: string;
}) {
  return (
    <span aria-hidden="true" className="relative shrink-0">
      <ItemPic name={item.name} photo={item.photo} width={128} className="size-14 rounded-2xl" />
      <span
        className={cn(
          'absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full ring-2 ring-card *:size-3.5',
          tone,
        )}
      >
        {badge}
      </span>
    </span>
  );
}

function MoveLink({ to, children }: { to: React.ReactElement; children: React.ReactNode }) {
  return (
    <Button variant="outline" className={ACTION} nativeButton={false} render={to}>
      {children}
    </Button>
  );
}

/**
 * What to do with these numbers: at most four cards, each one finding in plain words and one button that does it. A
 * card is only there for a login that may do it. A swipeable line on a phone.
 */
export function NextMoves({
  data,
  today,
  onCosts,
}: {
  data: SalesData;
  today: string;
  onCosts: () => void;
}) {
  const share = useShareShop();
  const scroller = useScrollerRecheck<HTMLDivElement>();
  const mayMenu = useCan('menu:manage');
  const mayNews = useCan('members:manage');
  const moves: Move[] = [];

  if (data.costs && data.costs.missing > 0 && data.numbers.left === null)
    moves.push({
      id: 'costs',
      art: (
        <span aria-hidden="true" className={cn(ART, 'bg-chart-2/15 text-chart-2')}>
          <PiggyBankIcon />
        </span>
      ),
      title: W.costs(data.costs.missing),
      why: W.costsWhy,
      action: (
        <Button variant="outline" className={ACTION} onClick={onCosts}>
          {W.costsDo}
        </Button>
      ),
    });

  const slow = mayNews ? slowestDay(data, today) : null;
  if (slow)
    moves.push({
      id: 'slow',
      art: (
        <span aria-hidden="true" className={cn(ART, 'bg-chart-4/15 text-chart-4')}>
          <CalendarHeartIcon />
        </span>
      ),
      title: W.slow(weekdayText(slow.weekday)),
      why: W.slowWhy(formatPesoShort(slow.sales)),
      action: <MoveLink to={<Link to="/members/news/new" />}>{W.slowDo}</MoveLink>,
    });

  const rising = inGroup(data.items, 'rising').find((i) => i.active);
  if (rising)
    moves.push({
      id: 'rising',
      art: <PhotoArt item={rising} badge={<TrendingUpIcon />} tone="bg-chart-3 text-card" />,
      title: W.rising(rising.name),
      why: W.risingWhy(rising.qty - rising.before),
      action: (
        <MoveLink
          to={
            <Link
              to="/sales/items"
              search={(s: SalesSearch) => ({ ...s, group: undefined, item: rising.itemId })}
            />
          }
        >
          {W.risingDo}
        </MoveLink>
      ),
    });

  // Not a new item, which needs time, and not one that already stands next to the best seller.
  const best = data.items.find((i) => i.active && i.qty > 0);
  const still = data.items.find(
    (i) => i.active && i.trend === 'none' && !i.soldOut && !best?.pairIds.includes(i.itemId),
  );
  if (mayMenu && still && best)
    moves.push({
      id: 'still',
      art: <PhotoArt item={still} badge={<MoonStarIcon />} tone="bg-muted-foreground text-card" />,
      title: W.still(still.name),
      why: W.stillWhy(best.name),
      action: (
        <MoveLink to={<Link to="/catalog/$itemId" params={{ itemId: best.itemId }} />}>
          {W.stillDo}
        </MoveLink>
      ),
    });

  const guests = data.mix.buyers.find((b) => b.buyer === 'guest');
  if (guests && guests.orders > 0)
    moves.push({
      id: 'guests',
      art: (
        <span aria-hidden="true" className={cn(ART, 'bg-member-soft text-member-text')}>
          <StampIcon />
        </span>
      ),
      title: W.guests(guests.orders),
      why: W.guestsWhy,
      action: (
        <Button variant="outline" className={ACTION} onClick={() => share('join')}>
          {W.guestsDo}
        </Button>
      ),
    });

  const shown = moves.slice(0, MOVES_MAX);
  if (shown.length === 0) return null;
  return (
    <section aria-labelledby="moves-title" className="flex flex-col gap-2.5">
      <h2 id="moves-title" className="flex items-center gap-2 text-base font-bold">
        <LightbulbIcon aria-hidden="true" className="size-5 text-highlight" />
        {W.title}
      </h2>
      <Scroller
        ref={scroller}
        orientation="horizontal"
        hideScrollbar
        className="-mx-4 px-4 md:-mx-6 md:px-6 xl:mx-0 xl:px-0"
      >
        <ul
          className={cn(
            'flex w-max min-w-full gap-3 pb-1 xl:grid xl:w-full xl:gap-4',
            GRID[shown.length - 1],
          )}
        >
          {shown.map((m) => (
            <li
              key={m.id}
              className={cn(
                'flex w-68 grow flex-col gap-3 rounded-2xl border bg-card p-3.5 shadow-xs xl:w-auto',
                // One finding alone is one line, with its button at the end.
                shown.length === 1 && 'md:flex-row md:items-center',
              )}
            >
              <div className="flex flex-1 items-start gap-3">
                {m.art}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h3 className="line-clamp-2 text-sm leading-snug font-bold">{m.title}</h3>
                  <p className="text-xs text-muted-foreground">{m.why}</p>
                </div>
              </div>
              <div className={cn('mt-auto', shown.length === 1 && 'md:mt-0 md:w-48')}>
                {m.action}
              </div>
            </li>
          ))}
        </ul>
      </Scroller>
    </section>
  );
}
