import { UsersIcon } from 'lucide-react';
import { errorWords, homeWords, salesWords } from '@smartapp/core';
import { errorCodeOf, useHomeTrends } from '@smartapp/data';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { weekdayText } from './numbers.js';

const W = salesWords.busy;
// Monday first, like the goal's week.
const ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
// Four steps of one colour: the darker, the busier.
const STEPS = [
  'bg-muted',
  'bg-chart-1/20',
  'bg-chart-1/45',
  'bg-chart-1/70',
  'bg-chart-1',
] as const;

/** When the shop is busy, day by hour over the last 4 weeks, and when to have more hands. */
export function BusyHours({ className }: { className?: string | undefined }) {
  const { data: trends, error } = useHomeTrends('30d');
  if (!trends && !error) return <Skeleton className={cn('h-80 rounded-2xl', className)} />;
  if (!trends || !trends.heat.some((day) => day.some((n) => n > 0)))
    return (
      <HomeCard id="busy" title={W.title} hint={W.hint} className={cn('rounded-2xl', className)}>
        <p className="flex min-h-40 flex-1 items-center justify-center text-center text-sm text-balance text-muted-foreground">
          {error ? errorWords(errorCodeOf(error)) : W.none}
        </p>
      </HomeCard>
    );
  const most = Math.max(0.1, ...trends.heat.flat());
  // One stray order at 3 AM doesn't open a column for it.
  const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) =>
    trends.heat.some((day) => (day[h] ?? 0) > most * 0.12),
  );
  const first = hours[0] ?? 9;
  const last = hours.at(-1) ?? 20;
  const shown = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  let peak = { day: 6, hour: 18, n: 0 };
  trends.heat.forEach((row, day) =>
    row.forEach((n, hour) => {
      if (n > peak.n) peak = { day, hour, n };
    }),
  );
  const from = Math.max(0, peak.hour - 1);
  const step = (n: number) =>
    n === 0 ? 0 : Math.max(1, Math.ceil((n / Math.max(0.1, peak.n)) * 4));
  return (
    <HomeCard id="busy" title={W.title} hint={W.hint} className={cn('rounded-2xl', className)}>
      <div
        role="img"
        aria-label={W.aria(weekdayText(peak.day), homeWords.hours.hour(peak.hour))}
        className="flex flex-1 flex-col gap-1"
      >
        {ORDER.map((day) => (
          <div key={day} className="flex min-h-6 flex-1 items-stretch gap-1">
            <span className="flex w-8 shrink-0 items-center text-xs font-semibold text-muted-foreground">
              {weekdayText(day).slice(0, 3)}
            </span>
            {shown.map((h) => (
              <span
                key={h}
                className={cn(
                  'flex-1 rounded-md',
                  STEPS[step(trends.heat[day]?.[h] ?? 0)],
                  day === peak.day && h === peak.hour && 'ring-2 ring-foreground',
                )}
              />
            ))}
          </div>
        ))}
        <div className="flex gap-1 pt-0.5 pl-9">
          {shown.map((h, i) => (
            <span key={h} className="relative h-4 flex-1 text-xs text-muted-foreground">
              {i % 3 === 0 ? (
                <span className="absolute left-0 whitespace-nowrap">
                  {homeWords.hours.hourShort(h)}
                </span>
              ) : null}
            </span>
          ))}
        </div>
      </div>
      <p className="flex items-center gap-2.5 rounded-xl bg-muted/60 p-2.5 text-sm">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-1/15 text-chart-1"
        >
          <UsersIcon className="size-4.5" />
        </span>
        <span>
          <span className="font-bold">{W.hands(weekdayText(peak.day))}</span>
          <span className="text-muted-foreground">
            {W.span(homeWords.hours.hour(from), homeWords.hours.hour(Math.min(23, from + 2)))}
          </span>
        </span>
      </p>
    </HomeCard>
  );
}
