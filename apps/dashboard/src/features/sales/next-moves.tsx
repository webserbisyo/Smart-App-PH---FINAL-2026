import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CalendarHeartIcon,
  LightbulbIcon,
  MoonStarIcon,
  StampIcon,
  TrendingUpIcon,
} from 'lucide-react';
import { formatPesoShort, homeWords, weekdayOf, type HomePeriodData } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { cn } from 'cn';
import { ItemPic } from '@/app/pro/photo';
import { useShareShop } from '@/app/shell/share-shop';
import type { ItemRow } from './numbers.js';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

interface Move {
  id: string;
  art: React.ReactNode;
  title: string;
  why: string;
  action: React.ReactNode;
}

const ART = 'flex size-14 shrink-0 items-center justify-center rounded-2xl *:size-7';
const ACTION = 'h-11 w-full gap-1.5 font-bold md:h-9';

function PhotoArt({ row, badge, tone }: { row: ItemRow; badge: React.ReactNode; tone: string }) {
  return (
    <span aria-hidden="true" className="relative shrink-0">
      <ItemPic name={row.name} photo={row.photo} width={128} className="size-14 rounded-2xl" />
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

/**
 * What to do with these numbers: at most four cards, each one finding in plain words and one button that does
 * it. A swipeable line on a phone.
 */
export function NextMoves({
  data,
  rows,
  today,
}: {
  data: HomePeriodData;
  rows: readonly ItemRow[];
  today: string;
}) {
  const share = useShareShop();
  const scroller = useScrollerRecheck<HTMLDivElement>();
  const moves: Move[] = [];

  const past = data.slots.filter((s) => s.hour === null && s.date !== today && s.orders > 0);
  const slow = [...past].sort((a, b) => a.sales - b.sales)[0];
  if (slow && past.length > 3) {
    const day = DAY[weekdayOf(slow.date)] ?? 'That day';
    moves.push({
      id: 'slow',
      art: (
        <span aria-hidden="true" className={cn(ART, 'bg-chart-4/15 text-chart-4')}>
          <CalendarHeartIcon />
        </span>
      ),
      title: `Wake up ${day}s`,
      why: `Your slowest day: ${formatPesoShort(slow.sales)}. Send News to your members the night before.`,
      action: (
        <Button
          variant="outline"
          className={ACTION}
          nativeButton={false}
          render={<Link to="/members/news/new" />}
        >
          Write News
        </Button>
      ),
    });
  }

  const rising = [...rows]
    .filter((r) => r.group === 'rising')
    .sort((a, b) => b.qty - b.before - (a.qty - a.before))[0];
  if (rising) {
    moves.push({
      id: 'rising',
      art: <PhotoArt row={rising} badge={<TrendingUpIcon />} tone="bg-chart-3 text-card" />,
      title: `${rising.name} is rising`,
      why: `${rising.qty - rising.before} more sold than before. Check that you have enough.`,
      action: (
        <Button
          variant="outline"
          className={ACTION}
          nativeButton={false}
          render={<Link to="/catalog/stock" />}
        >
          Check stock
        </Button>
      ),
    });
  }

  const still = rows.find((r) => r.group === 'still');
  const best = rows[0];
  if (still && best) {
    moves.push({
      id: 'still',
      art: <PhotoArt row={still} badge={<MoonStarIcon />} tone="bg-muted-foreground text-card" />,
      title: `${still.name} is not selling`,
      why: `Show it next to ${best.name}, your best seller.`,
      action: (
        <Button
          variant="outline"
          className={ACTION}
          nativeButton={false}
          render={<Link to="/catalog/$itemId" params={{ itemId: best.id }} />}
        >
          Pair them
        </Button>
      ),
    });
  }

  const guests = data.mix.buyers.find((b) => b.buyer === 'guest');
  if (guests && guests.orders > 0) {
    moves.push({
      id: 'guests',
      art: (
        <span aria-hidden="true" className={cn(ART, 'bg-member-soft text-member-text')}>
          <StampIcon />
        </span>
      ),
      title: `${guests.orders} orders had no stamp card`,
      why: 'Put your QR on the counter so they join and come back.',
      action: (
        <Button variant="outline" className={ACTION} onClick={() => share('join')}>
          Show my QR
        </Button>
      ),
    });
  }

  if (moves.length === 0) return null;
  return (
    <section aria-labelledby="moves-title" className="flex flex-col gap-2.5">
      <h2 id="moves-title" className="flex items-center gap-2 text-base font-bold">
        <LightbulbIcon aria-hidden="true" className="size-5 text-highlight" />
        What to do next
      </h2>
      <Scroller
        ref={scroller}
        orientation="horizontal"
        hideScrollbar
        className="-mx-4 px-4 md:-mx-6 md:px-6 xl:mx-0 xl:px-0"
      >
        <ul
          className={cn(
            'flex w-max gap-3 pb-1 xl:grid xl:w-full xl:gap-4',
            moves.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
          )}
        >
          {moves.map((m) => (
            <li
              key={m.id}
              className="flex w-68 flex-col gap-3 rounded-2xl border bg-card p-3.5 shadow-xs xl:w-auto"
            >
              <div className="flex items-start gap-3">
                {m.art}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <h3 className="line-clamp-2 text-sm leading-snug font-bold">{m.title}</h3>
                  <p className="text-xs text-muted-foreground">{m.why}</p>
                </div>
              </div>
              <div className="mt-auto">{m.action}</div>
            </li>
          ))}
        </ul>
      </Scroller>
    </section>
  );
}

export function hourSpan(from: number): string {
  return `${homeWords.hours.hour(from)} to ${homeWords.hours.hour(Math.min(23, from + 2))}`;
}
