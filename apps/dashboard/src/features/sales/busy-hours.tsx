import { UsersIcon } from 'lucide-react';
import { homeWords } from '@smartapp/core';
import { useHomeTrends } from '@smartapp/data';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { hourSpan } from './next-moves.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const LONG = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
] as const;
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
  const trends = useHomeTrends('30d').data;
  if (!trends) return <Skeleton className={cn('h-80 rounded-2xl', className)} />;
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
  const step = (n: number) =>
    n === 0 ? 0 : Math.max(1, Math.ceil((n / Math.max(0.1, peak.n)) * 4));
  return (
    <HomeCard
      id="busy"
      title="Busy hours"
      hint="Orders in the last 4 weeks"
      className={cn('rounded-2xl', className)}
    >
      <div
        role="img"
        aria-label={`Busiest on ${LONG[peak.day]} at ${homeWords.hours.hour(peak.hour)}`}
        className="flex flex-1 flex-col gap-1"
      >
        {ORDER.map((day) => (
          <div key={day} className="flex min-h-6 flex-1 items-stretch gap-1">
            <span className="flex w-8 shrink-0 items-center text-xs font-semibold text-muted-foreground">
              {DAYS[day]}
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
          <span className="font-bold">Have more hands on {LONG[peak.day]}</span>
          <span className="text-muted-foreground">, {hourSpan(Math.max(0, peak.hour - 1))}.</span>
        </span>
      </p>
    </HomeCard>
  );
}
