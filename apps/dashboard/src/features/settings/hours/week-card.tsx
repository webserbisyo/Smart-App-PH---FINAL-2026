import { CalendarDaysIcon, ChevronRightIcon } from 'lucide-react';
import {
  barSpan,
  dayTimes,
  settingsWords,
  weekScale,
  type HoursProblem,
  type OpeningRange,
  type Weekday,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { RowsCard } from '../settings-row.js';
import { WEEK, clockText, dayName, timesText } from '@/app/hours/week';

const W = settingsWords.hours;

/**
 * The seven days: open or closed, a bar of when it is open (where the card has room for it) and the hours in
 * words. A phone keeps the name and
 * the hours, and a tap opens the panel. `onMany` adds the button that sets several days at once.
 */
export function WeekCard({
  hours,
  problems,
  today,
  picked,
  phone,
  onDay,
  onOpenDay,
  onMany,
}: {
  hours: readonly OpeningRange[];
  problems: ReadonlyMap<number, HoursProblem>;
  today: Weekday;
  picked: readonly Weekday[];
  phone: boolean;
  onDay: (day: Weekday) => void;
  onOpenDay: (day: Weekday, open: boolean) => void;
  onMany: (() => void) | undefined;
}) {
  const scale = weekScale(hours);
  const last = scale.ticks.length - 1;
  return (
    <RowsCard title={W.card} line={phone ? undefined : W.cardLine} className="@container">
      {phone ? null : (
        <div
          aria-hidden="true"
          className="hidden gap-3 px-4 pb-1.5 text-xs text-muted-foreground @lg:flex"
        >
          <span className="w-39 shrink-0" />
          <span className="flex min-w-0 flex-1 justify-between">
            {scale.ticks.map((tick, i) => (
              <span key={tick} className={cn('w-0', i === last ? 'text-right' : null)}>
                <span
                  className={cn(
                    'inline-flex whitespace-nowrap',
                    i === 0 ? null : i === last ? '-translate-x-full' : '-translate-x-1/2',
                  )}
                >
                  {clockText(tick)}
                </span>
              </span>
            ))}
          </span>
          <span className="w-36 shrink-0" />
        </div>
      )}
      <ul className="flex flex-col">
        {WEEK.map((day) => {
          const times = dayTimes(hours, day);
          const open = times.length > 0;
          const name = dayName(day);
          const on = picked.includes(day);
          const problem = hours
            .map((h, i) => (h.day === day ? problems.get(i) : undefined))
            .find((p) => p !== undefined);
          const text = timesText(times);
          return (
            <li key={day} className={cn('border-t border-border', on && 'bg-primary-soft')}>
              <div className="flex min-h-14 items-center gap-3 px-4">
                {phone ? null : (
                  <Switch
                    id={`day-${day}`}
                    checked={open}
                    onCheckedChange={(next) => onOpenDay(day, next)}
                    aria-label={W.open(name)}
                  />
                )}
                <button
                  type="button"
                  aria-pressed={phone ? undefined : on}
                  onClick={() => onDay(day)}
                  className="-mx-1 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="sr-only">{phone ? W.changeDay(name) : W.pickDay(name)}</span>
                  <span
                    className={cn(
                      'flex items-baseline gap-x-2 text-sm font-semibold text-foreground',
                      phone ? 'min-w-0 flex-1' : 'min-w-0 flex-1 flex-col @lg:w-24 @lg:flex-none',
                    )}
                  >
                    {name}
                    {day === today ? (
                      <span className="text-xs font-semibold text-primary">{W.today}</span>
                    ) : null}
                  </span>
                  {phone ? null : (
                    <span
                      aria-hidden="true"
                      className="relative hidden h-3.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted @lg:block"
                    >
                      {times.map((t) => {
                        const span = barSpan(t, scale);
                        return (
                          <span
                            key={t.open}
                            className="absolute inset-y-0 left-(--from) w-(--long) rounded-full bg-primary"
                            style={cssVars({
                              '--from': `${span.left}%`,
                              '--long': `${span.width}%`,
                            })}
                          />
                        );
                      })}
                    </span>
                  )}
                  <span
                    className={cn(
                      'text-right text-sm font-semibold tabular-nums',
                      open ? 'text-foreground' : 'text-muted-foreground',
                      phone ? null : 'w-36 shrink-0',
                    )}
                  >
                    {text}
                  </span>
                  {phone ? (
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  ) : null}
                </button>
              </div>
              {problem ? (
                <p role="alert" className="px-4 pb-2.5 text-xs font-medium text-destructive-text">
                  {W.problems[problem]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {onMany ? (
        <div className="border-t border-border p-3">
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full gap-2 rounded-xl bg-primary-soft font-semibold text-primary hover:bg-primary-soft/80 hover:text-primary"
            onClick={onMany}
          >
            <CalendarDaysIcon aria-hidden="true" />
            {W.setMany}
          </Button>
        </div>
      ) : null}
    </RowsCard>
  );
}
