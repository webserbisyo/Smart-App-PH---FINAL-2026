import * as React from 'react';
import { CoffeeIcon, MinusIcon, PlusIcon, XIcon } from 'lucide-react';
import {
  WEEKDAYS,
  addBreak,
  hoursProblems,
  settingsWords,
  stepClock,
  weekdayName,
  type DayTimes,
  type Weekday,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { TimeField } from '@/app/hours/time-field';
import { WEEK, clockText, dayName } from '@/app/hours/week';

const W = settingsWords.hours;
const MAX_TIMES = 4;
const WEEKDAY_SET = WEEK.slice(0, 5);
const WEEKEND_SET = WEEK.slice(5);

export interface HoursEditorProps {
  days: readonly Weekday[];
  times: readonly DayTimes[];
  onDays: (days: Weekday[]) => void;
  onPick: (day: Weekday) => void;
  onTimes: (times: DayTimes[]) => void;
  onSet: () => void;
  onClose: () => void;
  look: 'card' | 'sheet';
}

/** Which days, their hours, and one button that sets them all (T204). */
export function HoursEditor({
  days,
  times,
  onDays,
  onPick,
  onTimes,
  onSet,
  onClose,
  look,
}: HoursEditorProps) {
  // The same checks as the week's own, as if these hours were one day.
  const problems = hoursProblems(times.map((t) => ({ day: WEEKDAYS[0], ...t })));
  const withBreak = times.length < MAX_TIMES ? addBreak(times) : null;
  const update = (index: number, patch: Partial<DayTimes>) =>
    onTimes(times.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  const names = days.map((d) => weekdayName(d)).join(', ');
  const nothing = days.length === 0;

  const quick = [
    { label: W.weekdays, days: WEEKDAY_SET },
    { label: W.weekend, days: WEEKEND_SET },
    { label: W.everyDay, days: WEEK },
  ];

  const fields = (
    <div className={cn('flex flex-col gap-4', look === 'card' && 'px-4 pb-4')}>
      <div className="flex flex-col gap-2.5">
        <p id="which-days" className="text-sm font-semibold text-muted-foreground">
          {W.whichDays}
        </p>
        <ToggleGroup
          multiple
          value={days.map(String)}
          onValueChange={(next) => {
            const changed = WEEK.find((d) => days.includes(d) !== next.includes(String(d)));
            if (changed !== undefined) onPick(changed);
          }}
          aria-labelledby="which-days"
          spacing={2}
          className="grid w-full grid-cols-7 gap-1.5"
        >
          {WEEK.map((day) => (
            <ToggleGroupItem
              key={day}
              value={String(day)}
              aria-label={dayName(day)}
              className="h-11 min-w-0 rounded-xl border border-border bg-card px-0 text-sm font-bold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {weekdayName(day)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => (
            <Button
              key={q.label}
              type="button"
              variant="secondary"
              className="h-11 rounded-xl px-1 text-sm font-semibold"
              onClick={() => onDays([...q.days])}
            >
              {q.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <p className="text-sm font-semibold text-muted-foreground">{W.times}</p>
        {times.map((t, index) => {
          const problem = problems.get(index);
          return (
            <div key={index} className="flex flex-col gap-2">
              {index > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 self-start px-2 font-semibold text-muted-foreground"
                  onClick={() => {
                    // Taking a break out joins the hours on both sides of it.
                    const before = times[index - 1];
                    if (!before) return;
                    onTimes([
                      ...times.slice(0, index - 1),
                      { open: before.open, close: t.close },
                      ...times.slice(index + 1),
                    ]);
                  }}
                >
                  <XIcon aria-hidden="true" />
                  {W.removeBreak}
                </Button>
              ) : null}
              <TimeStep
                label={index > 0 ? W.opensAgain : W.opens}
                value={t.open}
                invalid={problem !== undefined}
                onChange={(open) => update(index, { open })}
              />
              <TimeStep
                label={W.closes}
                value={t.close}
                isClose
                invalid={problem !== undefined}
                onChange={(close) => update(index, { close })}
              />
              {problem ? (
                <p role="alert" className="text-xs font-medium text-destructive-text">
                  {W.problems[problem]}
                </p>
              ) : null}
            </div>
          );
        })}
        {withBreak ? (
          <Button
            type="button"
            variant="ghost"
            className="h-11 gap-2 self-start px-1 font-semibold text-primary hover:text-primary"
            onClick={() => onTimes(withBreak)}
          >
            <CoffeeIcon aria-hidden="true" />
            {W.addBreak}
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">{W.lateHint}</p>
      </div>
    </div>
  );

  const buttons = (
    <div className="flex gap-2.5">
      <Button
        type="button"
        variant="outline"
        className="h-12 shrink-0 rounded-xl px-4 font-semibold"
        disabled={nothing}
        onClick={onClose}
      >
        {W.closed}
      </Button>
      <Button
        type="button"
        className="h-12 min-w-0 flex-1 rounded-xl font-semibold"
        disabled={nothing || problems.size > 0}
        onClick={onSet}
      >
        <span className="truncate">
          {nothing ? W.pickFirst : days.length === WEEK.length ? W.setEveryDay : W.setFor(names)}
        </span>
      </Button>
    </div>
  );

  return look === 'sheet' ? (
    <>
      {fields}
      <ResponsiveDialogFooter>{buttons}</ResponsiveDialogFooter>
    </>
  ) : (
    <>
      {fields}
      <div className="border-t border-border px-4 py-3">{buttons}</div>
    </>
  );
}

/** Opens or Closes: half an hour less or more; a tap on the time types the exact one. */
function TimeStep({
  label,
  value,
  isClose = false,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  isClose?: boolean;
  invalid: boolean;
  onChange: (clock: string) => void;
}) {
  const [exact, setExact] = React.useState(false);
  const less = stepClock(value, 'earlier');
  const more = stepClock(value, 'later');
  const step = (clock: string) => onChange(clock);
  const button = 'size-12 shrink-0 rounded-xl';
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-sm font-semibold text-muted-foreground">{label}</span>
      <Button
        type="button"
        variant="outline"
        className={button}
        aria-label={W.earlier(label)}
        disabled={less === value}
        onClick={() => step(less)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <div className="flex min-w-0 flex-1 justify-center">
        {exact ? (
          <TimeField
            label={label}
            value={value}
            isClose={isClose}
            invalid={invalid}
            onChange={onChange}
          />
        ) : (
          <Button
            type="button"
            variant="ghost"
            aria-label={W.exact(label, clockText(value))}
            className={cn(
              'h-12 w-full rounded-xl px-1 text-xl font-extrabold tabular-nums',
              invalid && 'text-destructive-text',
            )}
            onClick={() => setExact(true)}
          >
            {clockText(value)}
          </Button>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        className={button}
        aria-label={W.later(label)}
        // Opening at the very end of the day would leave nothing to close.
        disabled={more === value || (!isClose && more === '24:00')}
        onClick={() => step(more)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
