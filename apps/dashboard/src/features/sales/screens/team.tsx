import {
  ChefHatIcon,
  ClockIcon,
  ReceiptTextIcon,
  RocketIcon,
  SparklesIcon,
  StampIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  formatPesoShort,
  manilaToDate,
  sharePercent,
  type HomePeriodData,
} from '@smartapp/core';
import { Scroller } from '@smartapp/ui/components/scroller';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import type { StaffPerson } from '@/app/pro/people';
import { RoleTag, StaffFace } from '@/app/pro/staff-face';
import { usePeople } from '@/app/pro/use-pro';
import { useShop } from '@/app/shop';
import { SalesFrame } from '../frame.js';
import { useSales } from '../use-sales.js';

// How the sample shop's orders split between the people who took them; the rest came in through the app.
const PART: Readonly<Record<string, number>> = {
  jen: 0.38,
  rey: 0.21,
  mika: 0.09,
  lia: 0.46,
  ines: 0.14,
};
const FILL = ['bg-chart-1', 'bg-chart-4', 'bg-chart-3', 'bg-chart-2', 'bg-chart-5'] as const;

interface Seller {
  key: string;
  person: StaffPerson | null;
  name: string;
  sales: number;
  orders: number;
  fill: string;
}

/** Sales › Team: who took the money, with faces, and what each person did well. */
export function SalesTeamScreen() {
  const sales = useSales();
  return (
    <SalesFrame sales={sales} title="Sales, team">
      {sales.data ? <Team data={sales.data} /> : null}
    </SalesFrame>
  );
}

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl bg-muted/60 px-1 py-2.5 text-center">
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      <span className="text-sm font-extrabold tabular-nums">{value}</span>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
    </li>
  );
}

function Team({ data }: { data: HomePeriodData }) {
  const shop = useShop();
  const people = usePeople();
  const total = data.money.sales;
  const count = data.money.orders;
  const sellers: Seller[] = people
    .filter((p) => PART[p.id] !== undefined)
    .map((p) => ({ p, part: PART[p.id] ?? 0 }))
    .sort((a, b) => b.part - a.part)
    .map(({ p, part }, i) => ({
      key: p.id,
      person: p,
      name: p.first,
      sales: Math.round((total * part) / 100) * 100,
      orders: Math.round(count * part),
      fill: FILL[i] ?? 'bg-chart-6',
    }));
  const taken = sellers.reduce((sum, s) => sum + s.sales, 0);
  const takenOrders = sellers.reduce((sum, s) => sum + s.orders, 0);
  const all: Seller[] = [
    ...sellers,
    {
      key: 'app',
      person: null,
      name: 'Your app',
      sales: total - taken,
      orders: count - takenOrders,
      fill: 'bg-chart-6',
    },
  ];
  const kitchen = people.find((p) => p.role === 'kitchen');
  const top = sellers[0];

  return (
    <>
      <section aria-labelledby="who-title" className={cn(CARD, 'gap-4 rounded-2xl')}>
        <div className="flex flex-col">
          <h2 id="who-title" className="text-lg font-extrabold">
            {top ? `${top.name} took the most: ${formatPeso(top.sales)}` : 'Who took the money'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {formatPeso(total - taken)} came in through your app, with nobody at the counter.
          </p>
        </div>
        <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">
          {all.map((s) => (
            <span
              key={s.key}
              aria-hidden="true"
              style={cssVars({ '--part': `${(s.sales / Math.max(1, total)) * 100}%` })}
              className={cn('w-(--part)', s.fill)}
            />
          ))}
        </div>
        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-4">
          {all.map((s) => (
            <li key={s.key} className="flex min-h-14 items-center gap-3">
              {s.person ? (
                <StaffFace person={s.person} badge={false} />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                >
                  <RocketIcon className="size-5" />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span aria-hidden="true" className={cn('size-2.5 rounded-full', s.fill)} />
                  {s.name}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  <span className="font-bold text-foreground">{formatPeso(s.sales)}</span> ·{' '}
                  {sharePercent(s.sales, total)}%
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-4">
        {[
          ...sellers.flatMap((s) => (s.person ? [{ s, p: s.person }] : [])),
          ...(kitchen ? [{ s: null, p: kitchen }] : []),
        ].map(({ s, p }, i) => (
          <li key={p.id} className={cn(CARD, 'rounded-2xl', staggerIn(i))}>
            <div className="flex items-center gap-3">
              <StaffFace person={p} size="lg" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-base font-extrabold">{p.name}</span>
                <RoleTag person={p} kind={shop.kind} />
              </span>
            </div>
            <ul className="flex gap-2">
              {s ? (
                <>
                  <Fact icon={ReceiptTextIcon} value={String(s.orders)} label="orders" />
                  <Fact icon={ClockIcon} value={`${p.minutes} min`} label="each" />
                  <Fact
                    icon={StampIcon}
                    value={String(Math.round(s.orders * 0.55))}
                    label="stamps"
                  />
                </>
              ) : (
                <>
                  <Fact icon={ChefHatIcon} value={String(count)} label="made" />
                  <Fact icon={ClockIcon} value={`${p.minutes} min`} label="to ready" />
                </>
              )}
            </ul>
            <p className="mt-auto flex items-start gap-2 text-sm">
              <SparklesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-highlight" />
              <span className="font-semibold">{p.best}</span>
            </p>
          </li>
        ))}
      </ul>
      <DayGrid sellers={all} data={data} />
    </>
  );
}

/** The same sales by person and day: who was at the counter, and how strong each day was. */
function DayGrid({ sellers, data }: { sellers: readonly Seller[]; data: HomePeriodData }) {
  const slots = data.slots.filter((s) => s.hour === null).slice(-14);
  if (slots.length < 2) return null;
  const total = Math.max(1, data.money.sales);
  // The sample shop: a cashier has one day off a week, so the others take a little more that day.
  const cell = (seller: Seller, day: number, i: number) => {
    const off = seller.person?.role === 'cashier' && (i + seller.key.length + day) % 6 === 0;
    return off ? 0 : (day * seller.sales) / total;
  };
  const rows = sellers.map((s) => ({
    seller: s,
    days: slots.map((slot, i) => Math.round(cell(s, slot.sales, i) / 100) * 100),
  }));
  const most = Math.max(1, ...rows.flatMap((r) => r.days));
  return (
    <section aria-labelledby="days-title" className={cn(CARD, 'rounded-2xl')}>
      <div className="flex flex-col">
        <h2 id="days-title" className="text-base font-bold">
          Day by day
        </h2>
        <p className="text-xs text-muted-foreground">The darker the box, the more they sold</p>
      </div>
      <Scroller orientation="horizontal" hideScrollbar>
        <ul className="flex w-full min-w-max flex-col gap-1.5">
          <li aria-hidden="true" className="flex items-center gap-1.5 pl-28">
            {slots.map((s) => (
              <span
                key={s.date}
                className="w-14 flex-1 text-center text-xs font-semibold text-muted-foreground"
              >
                {formatManila(manilaToDate(s.date, '12:00'), 'day').slice(0, 3)}
              </span>
            ))}
          </li>
          {rows.map(({ seller, days }) => (
            <li key={seller.key} className="flex items-center gap-1.5">
              <span className="flex w-26 shrink-0 items-center gap-2 text-sm font-bold">
                {seller.person ? (
                  <StaffFace person={seller.person} size="sm" badge={false} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground"
                  >
                    <RocketIcon className="size-4" />
                  </span>
                )}
                <span className="truncate">{seller.name}</span>
              </span>
              {days.map((n, i) => (
                <span
                  key={slots[i]?.date ?? i}
                  className={cn(
                    'relative flex h-11 w-14 flex-1 items-center justify-center overflow-hidden rounded-lg text-xs font-bold tabular-nums',
                    n === 0 ? 'bg-muted/60 font-normal text-muted-foreground' : 'bg-muted/60',
                  )}
                >
                  {n > 0 ? (
                    <span
                      aria-hidden="true"
                      style={cssVars({ '--strong': `${0.12 + (n / most) * 0.48}` })}
                      className="absolute inset-0 bg-chart-1 opacity-(--strong)"
                    />
                  ) : null}
                  <span className="relative">{n > 0 ? formatPesoShort(n) : 'Off'}</span>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </Scroller>
    </section>
  );
}
