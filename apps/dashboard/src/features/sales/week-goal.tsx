import { CheckIcon, FlameIcon, MinusIcon, PlusIcon, TargetIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  formatPesoShort,
  GOAL_MAX,
  goalStep,
  salesWords,
  settingsWords,
  weekView,
} from '@smartapp/core';
import { errorCodeOf, useSalesWeek, useSaveGoal } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { useCan } from '@/app/me';
import { PageError } from '@/app/page-state';
import { GoalRing } from '@/app/sales/goal-ring';
import { dayShort } from './numbers.js';

const W = salesWords.goal;
// The smallest goal, the same as the server's.
const GOAL_MIN = 100_000;

/** This week, Monday to Sunday, against a goal the owner sets: a ring, one circle per day and what is left. */
export function WeekGoal({ today, className }: { today: string; className?: string | undefined }) {
  const query = useSalesWeek();
  const save = useSaveGoal();
  const may = useCan('settings:manage');
  const card = cn('rounded-2xl', className);
  if (query.isError && !query.data)
    return (
      <HomeCard id="goal" title={W.title} className={card}>
        <PageError
          className="flex-1 py-6 md:py-6"
          title={salesWords.states.errorTitle}
          message={errorWords(errorCodeOf(query.error))}
          retryLabel={settingsWords.tryAgain}
          onRetry={() => void query.refetch()}
        />
      </HomeCard>
    );
  if (!query.data) return <Skeleton className={cn('h-96 rounded-2xl', className)} />;

  const week = query.data;
  const view = weekView(week, today);
  const { goal, sales, toGo, percent, daysLeft, aDay } = view;
  const step = goalStep(goal);
  // Going down from a round number uses the smaller step under it.
  const down = goalStep(Math.max(0, goal - 1));
  const change = (next: number | null) =>
    save.mutate(
      { goal: next },
      {
        onError: (error) =>
          notify({ title: W.failed, description: errorWords(errorCodeOf(error)), tone: 'error' }),
      },
    );

  return (
    <HomeCard
      id="goal"
      title={W.title}
      hint={W.hint}
      className={card}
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
        <GoalRing view={view} size={156} thickness={14}>
          <span className="text-3xl leading-none font-extrabold tabular-nums">{percent}%</span>
          <span className="mt-1 text-xs font-semibold text-muted-foreground tabular-nums">
            {W.of(formatPesoShort(sales), formatPesoShort(goal))}
          </span>
        </GoalRing>
        <div className="flex w-full flex-col gap-4">
          <p className="text-center text-sm text-balance sm:max-lg:text-left">
            {aDay === null ? (
              <span className="font-bold">{W.reached}</span>
            ) : (
              <>
                <span className="font-bold">{W.toGo(formatPeso(toGo))}. </span>
                <span className="text-muted-foreground">
                  {daysLeft <= 1 ? W.lastDay : W.aDay(formatPesoShort(aDay), daysLeft)}
                </span>
              </>
            )}
          </p>
          <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3">
            <ul className="flex justify-between gap-1">
              {view.days.map(({ date, state }) => (
                <li key={date} className="flex flex-col items-center gap-1">
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full *:size-4',
                      state === 'hit' && 'bg-chart-1 text-primary-foreground',
                      state === 'today' && 'border-2 border-chart-1 bg-card text-chart-1',
                      state === 'later' && 'border border-dashed border-border-strong',
                      state === 'missed' && 'bg-border',
                      state === 'none' && 'bg-border text-muted-foreground',
                    )}
                  >
                    {state === 'hit' ? (
                      <CheckIcon aria-hidden="true" strokeWidth={3} />
                    ) : state === 'today' ? (
                      <FlameIcon aria-hidden="true" />
                    ) : state === 'none' ? (
                      <MinusIcon aria-hidden="true" />
                    ) : null}
                    <span className="sr-only">{W.states[state]}</span>
                  </span>
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      date === today ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    <span aria-hidden="true">{dayShort(date).slice(0, 1)}</span>
                    <span className="sr-only">{dayShort(date)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-muted-foreground">{W.hits(view.hits)}</p>
          </div>
        </div>
      </div>
      <div className="flex min-h-11 items-center justify-between gap-2 border-t pt-3">
        <span className="flex flex-col text-sm font-semibold text-muted-foreground">
          {W.weekly}
          {week.goal === null ? (
            <span className="text-xs font-normal">{W.suggested}</span>
          ) : may && week.goal !== week.suggested ? (
            <Button
              variant="link"
              className="h-8 justify-start px-0 text-xs font-semibold md:h-5"
              onClick={() => change(null)}
            >
              {W.takeSuggested(formatPesoShort(week.suggested))}
            </Button>
          ) : null}
        </span>
        <span className="flex items-center gap-1.5">
          {may ? (
            <Button
              variant="outline"
              size="icon"
              className="size-11 rounded-full md:size-9"
              aria-label={W.lower(formatPeso(down))}
              disabled={goal - down < GOAL_MIN}
              onClick={() => change(goal - down)}
            >
              <MinusIcon aria-hidden="true" />
            </Button>
          ) : null}
          <span className="min-w-20 text-center text-sm font-extrabold tabular-nums">
            {formatPeso(goal)}
          </span>
          {may ? (
            <Button
              variant="outline"
              size="icon"
              className="size-11 rounded-full md:size-9"
              aria-label={W.raise(formatPeso(step))}
              disabled={goal + step > GOAL_MAX}
              onClick={() => change(goal + step)}
            >
              <PlusIcon aria-hidden="true" />
            </Button>
          ) : null}
        </span>
      </div>
    </HomeCard>
  );
}
