import { CheckIcon, FlameIcon, MinusIcon, PlusIcon, TargetIcon } from 'lucide-react';
import { formatManila, formatPeso, formatPesoShort, manilaToDate } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
  CircularProgressValueText,
} from '@smartapp/ui/components/circular-progress';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { usePro } from '@/app/pro/store';
import { GOAL_STEP, useWeekGoal } from '@/app/pro/use-week-goal';

/** This week, Monday to Sunday, against a goal the owner sets: a ring, one circle per day and what is left. */
export function WeekGoal({ today, className }: { today: string; className?: string | undefined }) {
  const week = useWeekGoal(today);
  const setGoal = usePro((s) => s.setGoal);
  if (!week) return <Skeleton className={cn('h-96 rounded-2xl', className)} />;
  const { goal, sales, left, percent, days, hits, daysLeft } = week;
  const done = left === 0;

  return (
    <HomeCard
      id="goal"
      title="This week’s goal"
      hint="Monday to Sunday"
      className={cn('rounded-2xl', className)}
      action={
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-chart-1/15 text-chart-1"
        >
          <TargetIcon className="size-5" />
        </span>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-4 sm:max-lg:flex-row sm:max-lg:gap-6">
        <CircularProgress
          value={percent}
          size={156}
          thickness={14}
          getValueText={() => `${percent}% of ${formatPeso(goal)}`}
          aria-label="This week’s goal"
          className="shrink-0"
        >
          <CircularProgressIndicator>
            <CircularProgressTrack className="text-muted" />
            <CircularProgressRange
              className={cn('duration-slow', done ? 'text-success' : 'text-chart-1')}
            />
          </CircularProgressIndicator>
          <CircularProgressValueText className="flex-col text-foreground">
            <span className="text-3xl leading-none font-extrabold tabular-nums">{percent}%</span>
            <span className="mt-1 text-xs font-semibold text-muted-foreground tabular-nums">
              {formatPesoShort(sales)} of {formatPesoShort(goal)}
            </span>
          </CircularProgressValueText>
        </CircularProgress>
        <div className="flex w-full flex-col gap-4">
          <p className="text-center text-sm text-balance sm:max-lg:text-left">
            {done ? (
              <span className="font-bold">Goal reached. Great week!</span>
            ) : (
              <>
                <span className="font-bold">{formatPeso(left)} to go. </span>
                <span className="text-muted-foreground">
                  {daysLeft <= 1
                    ? 'Today is the last day.'
                    : `About ${formatPesoShort(Math.ceil(left / daysLeft / 100) * 100)} a day for ${daysLeft} days.`}
                </span>
              </>
            )}
          </p>
          <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3">
            <ul className="flex justify-between gap-1">
              {days.map((d) => (
                <li key={d.date} className="flex flex-col items-center gap-1">
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full',
                      d.hit
                        ? 'bg-chart-1 text-primary-foreground'
                        : d.now
                          ? 'border-2 border-chart-1 bg-card text-chart-1'
                          : d.over
                            ? 'border border-dashed border-border-strong'
                            : 'bg-border',
                    )}
                  >
                    {d.hit ? (
                      <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} />
                    ) : d.now ? (
                      <FlameIcon aria-hidden="true" className="size-4" />
                    ) : null}
                    <span className="sr-only">
                      {d.hit ? 'Reached' : d.over ? 'Still to come' : d.now ? 'Today' : 'Missed'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      d.now ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {formatManila(manilaToDate(d.date, '12:00'), 'day').slice(0, 1)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-muted-foreground">
              {hits === 0
                ? 'A check means you beat the same day last week'
                : `${hits} ${hits === 1 ? 'day' : 'days'} better than last week`}
            </p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <span className="text-sm font-semibold text-muted-foreground">Weekly goal</span>
        <span className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-full md:size-9"
            aria-label="Lower the goal by ₱1,000"
            disabled={goal <= GOAL_STEP}
            onClick={() => setGoal(goal - GOAL_STEP)}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
          <span className="w-20 text-center text-sm font-extrabold tabular-nums">
            {formatPeso(goal)}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-full md:size-9"
            aria-label="Raise the goal by ₱1,000"
            onClick={() => setGoal(goal + GOAL_STEP)}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </span>
      </div>
    </HomeCard>
  );
}
