import * as React from 'react';
import { ArrowDownRightIcon, ArrowUpRightIcon, EqualIcon, SunIcon } from 'lucide-react';
import { salesWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { Tiles, type Tile } from '@/app/number-tiles';
import { useCostsSheet } from '@/app/sales/costs-sheet';
import { BestPodium } from '../best-podium.js';
import { BusyHours } from '../busy-hours.js';
import { DayBars } from '../day-bars.js';
import { DayStrip } from '../day-strip.js';
import { salesPeriodLabel, SalesTabPage } from '../frame.js';
import { HowOrdered } from '../how-ordered.js';
import { METRIC_LOOK } from '../metric-look.js';
import { NextMoves } from '../next-moves.js';
import {
  METRICS,
  aboutPeso,
  metricOf,
  slotKey,
  slotText,
  thanText,
  totalOf,
  type Metric,
} from '../numbers.js';
import type { SalesPage } from '../use-sales-page.js';
import { WeekGoal } from '../week-goal.js';

const W = salesWords;

/** Sales › Overview: the numbers, the days behind them, this week's goal and what to do next. */
export function SalesOverviewScreen() {
  return <SalesTabPage tab="overview">{(page) => <Overview {...page} />}</SalesTabPage>;
}

function Overview({
  data,
  today,
  period,
  dates,
}: SalesPage & { data: NonNullable<SalesPage['data']> }) {
  const [metric, setMetric] = React.useState<Metric>('sales');
  const [picked, setPicked] = React.useState<string | null>(null);
  const costs = useCostsSheet();
  const { slots, before, numbers } = data;
  const look = METRIC_LOOK[metric];
  const now = totalOf(metric, numbers) ?? 0;
  const was = totalOf(metric, before.numbers) ?? 0;
  const values = slots.map((s) => metricOf(metric, s));
  const best = slots[values.indexOf(Math.max(...values))];
  const shown = slots.find((s) => slotKey(s) === picked) ?? best;

  // Costs are the owner's: another login has three numbers. Without enough costs typed, the fourth one asks for them.
  const tiles: Tile<Metric>[] = METRICS.filter((m) => m !== 'left' || data.costs !== null).map(
    (m) => {
      const total = totalOf(m, numbers);
      return {
        id: m,
        icon: METRIC_LOOK[m].icon,
        tone: METRIC_LOOK[m].tile,
        label: METRIC_LOOK[m].label,
        value: total !== null ? METRIC_LOOK[m].full(total) : m === 'left' ? W.moves.costsDo : '–',
      };
    },
  );

  // The period in one sentence: against the days before it, in words, never red or green (T198).
  const gap = now - was;
  const than = thanText(data, today, slots.length);
  const early = data.from === today && numbers.orders === 0;
  const Arrow =
    was === 0 ? SunIcon : gap > 0 ? ArrowUpRightIcon : gap < 0 ? ArrowDownRightIcon : EqualIcon;
  const headline =
    was === 0 || early
      ? salesPeriodLabel({ period, dates })
      : gap === 0
        ? W.overview.same(than)
        : W.overview.gap(look.full(Math.abs(gap)), gap > 0, than);

  return (
    <>
      <Tiles
        tiles={tiles}
        value={metric}
        onChange={(m) =>
          totalOf(m, numbers) === null && m === 'left' ? costs.open() : setMetric(m)
        }
        label={W.pickMetric}
      />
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
              {best && now > 0 ? (
                <p className="text-sm text-muted-foreground">
                  {(best.hour === null ? W.overview.bestDay : W.overview.bestHour)(
                    slotText(best),
                    look.full(Math.max(...values)),
                  )}
                </p>
              ) : null}
            </div>
            <p className="flex shrink-0 items-center gap-1.5 pt-1 text-xs text-muted-foreground max-sm:hidden">
              <span className="h-3 w-4 rounded-t border border-b-0 border-dashed border-border-strong bg-muted/40" />
              {W.overview.before}
            </p>
          </div>
          <DayBars
            slots={slots}
            before={before.slots}
            metric={metric}
            today={today}
            picked={shown ? slotKey(shown) : null}
            onPick={setPicked}
          />
          {shown ? <DayStrip day={shown.date} today={today} /> : null}
        </section>
        <WeekGoal today={today} className="lg:col-span-4 lg:max-xl:col-span-5" />
      </div>
      <NextMoves data={data} today={today} onCosts={() => costs.open()} />
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-12">
        <BestPodium items={data.items} className="xl:col-span-5" />
        <HowOrdered data={data} className="xl:col-span-3" />
        <BusyHours className="md:max-xl:col-span-2 xl:col-span-4" />
      </div>
      {numbers.left !== null ? (
        <p className="pb-2 text-center text-xs text-balance text-muted-foreground">
          {W.overview.leftNote(aboutPeso(numbers.left))}
          {data.costs && data.costs.missing > 0 ? (
            <>
              {' '}
              {W.overview.leftGuess(data.costs.missing)}{' '}
              <Button
                variant="link"
                className="h-11 px-1 text-xs font-bold md:h-6"
                onClick={() => costs.open()}
              >
                {W.moves.costsDo}
              </Button>
            </>
          ) : null}
        </p>
      ) : null}
      {costs.sheet}
    </>
  );
}
