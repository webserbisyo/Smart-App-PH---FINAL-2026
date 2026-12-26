import * as React from 'react';
import { ArrowDownRightIcon, ArrowUpRightIcon, EqualIcon, SunIcon } from 'lucide-react';
import {
  formatManila,
  formatPeso,
  homeWords,
  manilaToDate,
  type HomePeriodData,
} from '@smartapp/core';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { Tiles, type Tile } from '@/app/pro/tiles';
import { BestPodium } from '../best-podium.js';
import { BusyHours } from '../busy-hours.js';
import { DayBars, slotKey } from '../day-bars.js';
import { DayStrip } from '../day-strip.js';
import { SalesFrame, salesPeriodLabel } from '../frame.js';
import { HowOrdered } from '../how-ordered.js';
import { METRIC_LOOK } from '../metric-look.js';
import { NextMoves } from '../next-moves.js';
import { METRICS, metricOf, type Metric } from '../numbers.js';
import { useSales, type Sales } from '../use-sales.js';
import { WeekGoal } from '../week-goal.js';

/** The numbers of one period, whole. */
function totals(data: HomePeriodData, leftShare: number): Record<Metric, number> {
  const { sales, orders } = data.money;
  return {
    sales,
    orders,
    average: orders === 0 ? 0 : Math.round(sales / orders / 100) * 100,
    left: Math.round((sales * leftShare) / 100) * 100,
  };
}

/** Sales › Overview: the numbers, the days behind them, this week's goal and what to do next. */
export function SalesOverviewScreen() {
  const sales = useSales();
  return (
    <SalesFrame sales={sales} title="Sales">
      {sales.data && sales.path ? <Overview sales={sales} data={sales.data} /> : null}
    </SalesFrame>
  );
}

function Overview({ sales, data }: { sales: Sales; data: HomePeriodData }) {
  const [metric, setMetric] = React.useState<Metric>('sales');
  const { before, path, rows, today } = sales;
  const leftShare = path && path.sales > 0 ? path.left / path.sales : 0.55;
  const now = totals(data, leftShare);
  const was = before ? totals(before, leftShare) : null;
  const look = METRIC_LOOK[metric];
  const live = data.to === today;
  const oneDay = data.from === data.to;
  const values = data.slots.map((s) => metricOf(metric, s, leftShare));
  const bestSlot = data.slots[values.indexOf(Math.max(...values))];
  const [picked, setPicked] = React.useState<string | null>(null);
  const shown = data.slots.find((s) => slotKey(s) === picked) ?? bestSlot;

  const tiles: Tile<Metric>[] = METRICS.map((m) => ({
    id: m,
    icon: METRIC_LOOK[m].icon,
    tone: METRIC_LOOK[m].tile,
    label: m === 'left' ? 'Left for you, about' : METRIC_LOOK[m].label,
    value: METRIC_LOOK[m].full(now[m]),
  }));

  // The period in one sentence: against the days before it, in words, never red or green (T198).
  const gap = was ? now[metric] - was[metric] : 0;
  const Arrow =
    oneDay && live
      ? SunIcon
      : gap > 0
        ? ArrowUpRightIcon
        : gap < 0
          ? ArrowDownRightIcon
          : EqualIcon;
  const headline =
    oneDay && live
      ? 'Today so far'
      : !was || was[metric] === 0
        ? salesPeriodLabel(sales)
        : gap === 0
          ? 'The same as before'
          : `${look.full(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${oneDay ? 'the day before' : `the ${data.slots.length} days before`}`;
  const bestName = bestSlot
    ? bestSlot.hour === null
      ? formatManila(manilaToDate(bestSlot.date, '12:00'), 'date')
      : homeWords.hours.hour(bestSlot.hour)
    : null;

  return (
    <>
      <Tiles tiles={tiles} value={metric} onChange={setMetric} label="Pick a number" />
      <div className="grid gap-3 md:gap-4 lg:grid-cols-12">
        <section
          aria-labelledby="days-title"
          className={cn(CARD, 'rounded-2xl lg:col-span-8 lg:max-xl:col-span-7')}
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                look.tile,
              )}
            >
              <Arrow className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id="days-title" className="text-lg leading-snug font-extrabold text-balance">
                {headline}
              </h2>
              {bestName && now[metric] > 0 ? (
                <p className="text-sm text-muted-foreground">
                  Best {bestSlot?.hour === null ? 'day' : 'hour'}: {bestName},{' '}
                  {look.full(Math.max(...values))}
                </p>
              ) : null}
            </div>
            <p className="flex shrink-0 items-center gap-1.5 pt-1 text-xs text-muted-foreground max-sm:hidden">
              <span className="h-3 w-4 rounded-t border border-b-0 border-dashed border-border-strong bg-muted/40" />
              Before
            </p>
          </div>
          <DayBars
            slots={data.slots}
            before={before?.slots ?? []}
            metric={metric}
            leftShare={leftShare}
            today={today}
            picked={shown ? slotKey(shown) : null}
            onPick={setPicked}
          />
          {shown ? <DayStrip day={shown.date} today={today} /> : null}
        </section>
        <WeekGoal today={today} className="lg:col-span-4 lg:max-xl:col-span-5" />
      </div>
      <NextMoves data={data} rows={rows} today={today} />
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-12">
        <BestPodium rows={rows} className="xl:col-span-5" />
        <HowOrdered data={data} className="xl:col-span-3" />
        <BusyHours className="md:max-xl:col-span-2 xl:col-span-4" />
      </div>
      <p className="pb-2 text-center text-xs text-muted-foreground">
        About {formatPeso(now.left)} is left for you: sales minus what your items cost. Rent, pay
        and bills are not in it.
      </p>
    </>
  );
}
