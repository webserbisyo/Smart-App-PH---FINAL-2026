import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, ClockIcon, StampIcon } from 'lucide-react';
import { formatPeso, homeWords, ordersWords, salesWords, sharePercent } from '@smartapp/core';
import { useSales } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { dayText } from './numbers.js';

const W = salesWords.day;

function Fact({ icon, small, big }: { icon: React.ReactNode; small: string; big: string }) {
  return (
    <li className="flex min-w-0 items-center gap-2.5">
      {icon}
      <span className="flex min-w-0 flex-1 items-center justify-between gap-3 @md:flex-col @md:items-start @md:justify-start @md:gap-0">
        <span className="shrink-0 text-xs text-muted-foreground @md:max-w-full @md:shrink @md:truncate">
          {small}
        </span>
        <span className="max-w-full truncate text-sm font-bold">{big}</span>
      </span>
    </li>
  );
}

const TILE =
  'flex size-9 shrink-0 items-center justify-center rounded-xl *:size-4.5 @md:size-11 @md:*:size-5';

/** What made the picked day: its best seller, busiest hour, how most people ordered and members. */
export function DayStrip({ day, today }: { day: string; today: string }) {
  const { data, isError, isPlaceholderData } = useSales({ from: day, to: day }, today);
  // The bar above already says how much; without the details the strip is simply left out.
  if (isError && !data) return null;
  if (!data) return <Skeleton className="h-28 rounded-2xl" />;
  const best = data.items.find((i) => i.qty > 0);
  const busiest = data.slots.reduce<{ hour: number | null; orders: number }>(
    (most, s) => (s.orders > most.orders ? s : most),
    { hour: null, orders: 0 },
  );
  const type = data.mix.types.reduce<(typeof data.mix.types)[number] | null>(
    (most, t) => (t.orders > (most?.orders ?? 0) ? t : most),
    null,
  );
  const TypeIcon = type ? ORDER_TYPE_ICON[type.type] : null;
  const members = data.mix.buyers.find((b) => b.buyer === 'member')?.sales ?? 0;
  const { sales, orders } = data.numbers;
  return (
    <div
      className={cn(
        '@container flex flex-col gap-3 rounded-2xl bg-muted/60 p-3 transition-opacity md:p-3.5',
        isPlaceholderData && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="font-extrabold">
            {data.to === today ? W.todaySoFar : dayText(data.to)}
          </span>
          <span className="text-muted-foreground"> · {W.from(formatPeso(sales), orders)}</span>
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="-my-1.5 -mr-2 h-11 shrink-0 gap-1 font-bold text-primary md:h-8"
          nativeButton={false}
          render={
            <Link
              to="/orders"
              search={{ view: 'list', ...(day === today ? {} : { day }) }}
              preload="intent"
            />
          }
        >
          {W.seeOrders}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
      {orders === 0 ? (
        <p className="text-sm text-muted-foreground">{W.none}</p>
      ) : (
        <ul className="grid gap-2 @md:grid-cols-2 @md:gap-3 @2xl:grid-cols-4">
          {best ? (
            <Fact
              icon={
                <ItemPic
                  name={best.name}
                  photo={best.photo}
                  width={96}
                  className="size-9 @md:size-11"
                />
              }
              small={W.sold(best.qty)}
              big={best.name}
            />
          ) : null}
          {busiest.hour !== null ? (
            <Fact
              icon={
                <span aria-hidden="true" className={cn(TILE, 'bg-chart-1/15 text-chart-1')}>
                  <ClockIcon />
                </span>
              }
              small={W.busiest}
              big={homeWords.hours.hour(busiest.hour)}
            />
          ) : null}
          {type && TypeIcon ? (
            <Fact
              icon={
                <span aria-hidden="true" className={cn(TILE, TYPE_LOOK[type.type].soft)}>
                  <TypeIcon />
                </span>
              }
              small={W.mostBy}
              big={W.share(ordersWords.types[type.type], sharePercent(type.orders, orders))}
            />
          ) : null}
          <Fact
            icon={
              <span aria-hidden="true" className={cn(TILE, 'bg-member-soft text-member-text')}>
                <StampIcon />
              </span>
            }
            small={W.members}
            big={W.share(formatPeso(members), sharePercent(members, sales))}
          />
        </ul>
      )}
    </div>
  );
}
