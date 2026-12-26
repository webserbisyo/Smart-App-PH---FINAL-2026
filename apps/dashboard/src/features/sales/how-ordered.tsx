import { StampIcon, UserIcon, type LucideIcon } from 'lucide-react';
import {
  formatPeso,
  ORDER_TYPES,
  ordersWords,
  sharePercent,
  type HomePeriodData,
  type OrderType,
} from '@smartapp/core';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';

const FILL: Readonly<Record<OrderType, string>> = {
  walk_in: 'bg-type-walk',
  pickup: 'bg-type-pickup',
  delivery: 'bg-type-delivery',
};

function Row({
  icon: Icon,
  tone,
  fill,
  label,
  orders,
  sales,
  percent,
}: {
  icon: LucideIcon;
  tone: string;
  fill: string;
  label: string;
  orders: number;
  sales: number;
  percent: number;
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', tone)}
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-bold">{label}</span>
          <span className="text-sm font-extrabold tabular-nums">{percent}%</span>
        </span>
        <span className="h-2 overflow-hidden rounded-full bg-muted">
          <span
            style={cssVars({ '--share': `${percent}%` })}
            className={cn('block h-full w-(--share) min-w-1 rounded-full', fill)}
          />
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatPeso(sales)} from {orders} {orders === 1 ? 'order' : 'orders'}
        </span>
      </span>
    </li>
  );
}

/** How people ordered, in the same colours and icons as every order card, then members against guests. */
export function HowOrdered({
  data,
  className,
}: {
  data: HomePeriodData;
  className?: string | undefined;
}) {
  const total = data.money.sales;
  const types = ORDER_TYPES.flatMap((type) => {
    const t = data.mix.types.find((x) => x.type === type);
    return t && t.orders > 0 ? [t] : [];
  }).sort((a, b) => b.sales - a.sales);
  return (
    <HomeCard id="ordered" title="How they ordered" className={cn('rounded-2xl', className)}>
      <ul className="flex flex-1 flex-col justify-between gap-3">
        {types.map((t) => (
          <Row
            key={t.type}
            icon={ORDER_TYPE_ICON[t.type]}
            tone={TYPE_LOOK[t.type].soft}
            fill={FILL[t.type]}
            label={ordersWords.types[t.type]}
            orders={t.orders}
            sales={t.sales}
            percent={sharePercent(t.sales, total)}
          />
        ))}
        <li aria-hidden="true" className="border-t" />
        {data.mix.buyers.map((b) => (
          <Row
            key={b.buyer}
            icon={b.buyer === 'member' ? StampIcon : UserIcon}
            tone={
              b.buyer === 'member'
                ? 'bg-member-soft text-member-text'
                : 'bg-muted text-muted-foreground'
            }
            fill={b.buyer === 'member' ? 'bg-member' : 'bg-muted-foreground/50'}
            label={b.buyer === 'member' ? 'Members' : 'Guests'}
            orders={b.orders}
            sales={b.sales}
            percent={sharePercent(b.sales, total)}
          />
        ))}
      </ul>
    </HomeCard>
  );
}
