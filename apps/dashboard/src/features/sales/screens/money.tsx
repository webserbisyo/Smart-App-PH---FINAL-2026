import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  FileSpreadsheetIcon,
  PiggyBankIcon,
  ShieldCheckIcon,
  ShoppingBasketIcon,
  TagIcon,
  TicketPercentIcon,
  Undo2Icon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, sharePercent, type HomePeriodData, type HomePlace } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { notify } from '@smartapp/ui/compositions/notify';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { PLACE_ICON, placeName } from '@/app/pay-place';
import { DrawerRow } from '@/app/pro/drawer-row';
import { usePro } from '@/app/pro/store';
import { usePeople } from '@/app/pro/use-pro';
import { SalesFrame } from '../frame.js';
import type { MoneyPath } from '../numbers.js';
import { useSales } from '../use-sales.js';

/** Sales › Money: from the menu price to what is left, where the money is now, and the drawers. */
export function SalesMoneyScreen() {
  const sales = useSales();
  return (
    <SalesFrame sales={sales} title="Sales, money">
      {sales.data && sales.path ? <Money data={sales.data} path={sales.path} /> : null}
    </SalesFrame>
  );
}

interface Step {
  id: string;
  icon: LucideIcon;
  tone: string;
  fill: string;
  label: string;
  note: string;
  amount: number;
  // Where the bar starts and ends, in centavos.
  from: number;
  to: number;
  minus?: boolean;
  big?: boolean;
}

function Path({ path }: { path: MoneyPath }) {
  const afterDiscount = path.menu - path.discounts;
  const steps: Step[] = [
    {
      id: 'menu',
      icon: TagIcon,
      tone: 'bg-muted text-muted-foreground',
      fill: 'bg-muted-foreground/40',
      label: 'Menu price',
      note: 'What the orders were worth',
      amount: path.menu,
      from: 0,
      to: path.menu,
    },
    {
      id: 'discounts',
      icon: TicketPercentIcon,
      tone: 'bg-chart-5/15 text-chart-5',
      fill: 'bg-chart-5',
      label: 'Discounts',
      note: 'Senior, PWD, vouchers and rewards',
      amount: path.discounts,
      from: afterDiscount,
      to: path.menu,
      minus: true,
    },
    {
      id: 'back',
      icon: Undo2Icon,
      tone: 'bg-chart-4/15 text-chart-4',
      fill: 'bg-chart-4',
      label: 'Given back',
      note: 'Every one had a yes',
      amount: path.givenBack,
      from: path.sales,
      to: afterDiscount,
      minus: true,
    },
    {
      id: 'sales',
      icon: WalletIcon,
      tone: 'bg-chart-1/15 text-chart-1',
      fill: 'bg-chart-1',
      label: 'Sales',
      note: 'The same total as Home',
      amount: path.sales,
      from: 0,
      to: path.sales,
      big: true,
    },
    {
      id: 'cost',
      icon: ShoppingBasketIcon,
      tone: 'bg-muted text-muted-foreground',
      fill: 'bg-muted-foreground/40',
      label: 'Cost of the items',
      note: 'From the cost you typed on each item',
      amount: path.cost,
      from: path.left,
      to: path.sales,
      minus: true,
    },
    {
      id: 'left',
      icon: PiggyBankIcon,
      tone: 'bg-chart-2/15 text-chart-2',
      fill: 'bg-chart-2',
      label: 'Left for you, about',
      note: 'Before rent, pay and bills',
      amount: path.left,
      from: 0,
      to: path.left,
      big: true,
    },
  ];
  const max = Math.max(1, path.menu);
  return (
    <ol className="flex flex-1 flex-col justify-between gap-3">
      {steps.map((s) => (
        <li key={s.id} className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', s.tone)}
          >
            <s.icon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm">
                <span className="font-bold">{s.label}</span>
                <span className="text-muted-foreground max-sm:hidden"> · {s.note}</span>
              </span>
              <span
                className={cn(
                  'shrink-0 font-extrabold tabular-nums',
                  s.big ? 'text-lg' : 'text-sm',
                )}
              >
                {s.minus ? '−' : ''}
                {formatPeso(s.amount)}
              </span>
            </span>
            <span aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-muted/60">
              <span
                style={cssVars({ '--skip': `${(s.from / max) * 100}%` })}
                className="w-(--skip) shrink-0"
              />
              <span
                style={cssVars({ '--part': `${((s.to - s.from) / max) * 100}%` })}
                className={cn('w-(--part) min-w-1.5 shrink-0 rounded-full', s.fill)}
              />
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function PlaceMark({ place }: { place: HomePlace }) {
  if (place.kind === 'gcash' || place.kind === 'maya')
    return (
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-card">
        <BrandMark name={place.kind} className={place.kind === 'maya' ? 'h-2.5 w-8' : 'size-6'} />
      </span>
    );
  const Icon = PLACE_ICON[place.kind];
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-text">
      <Icon aria-hidden="true" className="size-5" />
    </span>
  );
}

function Money({ data, path }: { data: HomePeriodData; path: MoneyPath }) {
  const people = usePeople();
  const drawers = usePro((s) => s.drawers);
  const sorted = [...drawers].sort((a, b) => Number(a.looked) - Number(b.looked)).slice(0, 4);
  const places = data.money.places.filter((p) => p.sales > 0);
  const { toCheck, toCheckOrders } = data.money;
  return (
    <>
      <div className="grid gap-3 md:gap-4 lg:grid-cols-12">
        <HomeCard
          id="path"
          title="From menu price to your pocket"
          className="rounded-2xl lg:col-span-7"
        >
          <Path path={path} />
        </HomeCard>
        <HomeCard id="places" title="Where the money is" className="rounded-2xl lg:col-span-5">
          <ul className="flex flex-1 flex-col gap-1">
            {places.map((p) => (
              <li key={p.key} className="flex min-h-14 items-center gap-3">
                <PlaceMark place={p} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold">
                    {placeName(p.kind, p.bank)}
                    {p.ending ? (
                      <span className="font-medium text-muted-foreground"> ···{p.ending}</span>
                    ) : null}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {p.orders} {p.orders === 1 ? 'order' : 'orders'} ·{' '}
                    {sharePercent(p.sales, path.sales)}%
                  </span>
                </span>
                <span className="text-base font-extrabold tabular-nums">{formatPeso(p.sales)}</span>
              </li>
            ))}
          </ul>
          {toCheck > 0 ? (
            <Link
              to="/messages"
              className="flex min-h-14 items-center gap-3 rounded-xl bg-warning-soft p-2.5 text-warning-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ShieldCheckIcon aria-hidden="true" className="size-5 shrink-0" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-bold">{formatPeso(toCheck)} to check</span>
                {' · '}
                {toCheckOrders} {toCheckOrders === 1 ? 'photo' : 'photos'} waiting
              </span>
              <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
            </Link>
          ) : null}
        </HomeCard>
      </div>
      <section
        aria-labelledby="drawers-title"
        className="overflow-hidden rounded-2xl border bg-card shadow-xs"
      >
        <div className="flex items-center justify-between gap-3 px-3.5 pt-3">
          <h2 id="drawers-title" className="text-base font-bold">
            Cash drawers
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 h-11 gap-1 font-bold text-primary md:h-8"
            nativeButton={false}
            render={<Link to="/team/drawers" preload="intent" />}
          >
            All drawers
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </div>
        <ul className="divide-y">
          {sorted.map((d) => (
            <DrawerRow key={d.id} drawer={d} people={people} />
          ))}
        </ul>
      </section>
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-xs">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
        >
          <FileSpreadsheetIcon className="size-5" />
        </span>
        <p className="min-w-0 flex-1 text-sm">
          <span className="block font-bold">For your bookkeeper</span>
          <span className="text-muted-foreground">
            These days as an Excel file: orders, items, discounts and drawers.
          </span>
        </p>
        <Button
          variant="outline"
          className="h-11 font-bold max-sm:w-full md:h-10"
          onClick={() => notify({ title: 'The Excel file is ready', tone: 'success' })}
        >
          Download
        </Button>
      </section>
    </>
  );
}
