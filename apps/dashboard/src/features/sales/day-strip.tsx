import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, ClockIcon, StampIcon } from 'lucide-react';
import {
  formatManila,
  formatPeso,
  homeWords,
  manilaToDate,
  ordersWords,
  sharePercent,
} from '@smartapp/core';
import { useHomePeriod } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { ItemPic } from '@/app/pro/photo';

function Fact({ icon, small, big }: { icon: React.ReactNode; small: string; big: string }) {
  return (
    <li className="flex min-w-0 items-center gap-2.5">
      {icon}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-xs text-muted-foreground">{small}</span>
        <span className="truncate text-sm font-bold">{big}</span>
      </span>
    </li>
  );
}

const TILE = 'flex size-11 shrink-0 items-center justify-center rounded-xl *:size-5';

/** What made the picked day: its best seller, busiest hour, how most people ordered and members. */
export function DayStrip({ day, today }: { day: string; today: string }) {
  const { data, isPlaceholderData } = useHomePeriod({ from: day, to: day }, today);
  const name = formatManila(manilaToDate(day, '12:00'), 'date');
  if (!data) return <Skeleton className="h-28 rounded-2xl" />;
  const best = data.best[0];
  const type = [...data.mix.types].sort((a, b) => b.sales - a.sales)[0];
  const TypeIcon = type ? ORDER_TYPE_ICON[type.type] : null;
  const members = data.mix.buyers.find((b) => b.buyer === 'member')?.sales ?? 0;
  return (
    <div
      className={cn(
        '@container flex flex-col gap-3 rounded-2xl bg-muted/60 p-3 transition-opacity md:p-3.5',
        isPlaceholderData && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="font-extrabold">{day === today ? 'Today so far' : name}</span>
          <span className="text-muted-foreground">
            {' · '}
            {formatPeso(data.money.sales)} from {data.money.orders}{' '}
            {data.money.orders === 1 ? 'order' : 'orders'}
          </span>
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
          See orders
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
      {data.money.orders === 0 ? (
        <p className="text-sm text-muted-foreground">No orders on this day.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
          {best ? (
            <Fact
              icon={<ItemPic name={best.name} photo={best.photo} width={96} />}
              small={`${best.qty} sold`}
              big={best.name}
            />
          ) : null}
          {data.busiestHour !== null ? (
            <Fact
              icon={
                <span aria-hidden="true" className={cn(TILE, 'bg-chart-1/15 text-chart-1')}>
                  <ClockIcon />
                </span>
              }
              small="Busiest at"
              big={homeWords.hours.hour(data.busiestHour)}
            />
          ) : null}
          {type && TypeIcon ? (
            <Fact
              icon={
                <span aria-hidden="true" className={cn(TILE, TYPE_LOOK[type.type].soft)}>
                  <TypeIcon />
                </span>
              }
              small="Most ordered by"
              big={`${ordersWords.types[type.type]} · ${sharePercent(type.sales, data.money.sales)}%`}
            />
          ) : null}
          <Fact
            icon={
              <span aria-hidden="true" className={cn(TILE, 'bg-member-soft text-member-text')}>
                <StampIcon />
              </span>
            }
            small="Members spent"
            big={`${formatPeso(members)} · ${sharePercent(members, data.money.sales)}%`}
          />
        </ul>
      )}
    </div>
  );
}
