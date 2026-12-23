import * as React from 'react';
import {
  AlertTriangleIcon,
  CalendarDaysIcon,
  CalendarIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  MAX_CLOSURES,
  addClosures,
  closedDaysWords,
  datesBetween,
  formatManila,
  groupClosures,
  manilaDate,
  manilaToDate,
  settingsWords,
  upcomingHolidays,
  weekdayOf,
  type Closure,
  type OpeningRange,
  type OrderStatus,
} from '@smartapp/core';
import { useScheduledOrders } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Calendar } from '@smartapp/ui/components/calendar';
import { Card } from '@smartapp/ui/components/card';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Toggle } from '@smartapp/ui/components/toggle';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { CardHead } from '../settings-row.js';

const W = settingsWords.hours;
const CD = closedDaysWords;
// Orders still to make: a booked one on a day being closed needs the owner (T129).
const OPEN_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  'placed',
  'preparing',
  'ready',
  'out_for_delivery',
]);
// One row of tiles on a laptop, three rows of two on a phone.
const TILES = 5;
const PHONE_TILES = 6;

function dateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDate(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const label = (key: string) => formatManila(manilaToDate(key, '12:00'), 'date');

/**
 * Days off (T204): the next holidays, closed or open in one tap, and Other date for any day or days in a row
 * (T129). Closing a day that already has orders booked says so before it is saved.
 */
export function DaysOffCard({
  slug,
  hours,
  closures,
  saved,
  today,
  phone,
  onChange,
}: {
  slug: string;
  hours: readonly OpeningRange[];
  closures: Closure[];
  // What is saved now: only days closed since then can surprise a customer.
  saved: readonly Closure[];
  today: string;
  phone: boolean;
  onChange: (closures: Closure[]) => void;
}) {
  const [adding, setAdding] = React.useState(false);
  // One day, or several in a row (T129): a range is still one closures row per day.
  const [length, setLength] = React.useState<'one' | 'several'>('one');
  const [range, setRange] = React.useState<{ from: string; to: string | null } | null>(null);
  const [reason, setReason] = React.useState('');
  const [pickerOpen, setPickerOpen] = React.useState(false);

  const holidays = upcomingHolidays(today, phone ? PHONE_TILES : TILES);
  const onTile = new Set(holidays.map((h) => h.date));
  const closed = new Set(closures.map((c) => c.date));
  const groups = groupClosures(closures.filter((c) => c.date >= today && !onTile.has(c.date)));

  const from = range?.from ?? null;
  const to = range ? (range.to ?? range.from) : null;
  const picked = from && to ? datesBetween(from, to) : [];
  const result = from && to ? addClosures(closures, from, to, reason, today) : null;
  const problem =
    result && !result.ok
      ? result.problem === 'past'
        ? W.closurePast
        : result.problem === 'too_many'
          ? CD.tooMany(MAX_CLOSURES)
          : picked.length > 1
            ? CD.allTaken
            : W.closureTaken
      : null;
  const full = closures.filter((c) => c.date >= today).length >= MAX_CLOSURES;

  // Orders already booked on the days being closed, so closing them is never a surprise (T129).
  const before = new Set(saved.map((c) => c.date));
  const closing = [
    ...closures.map((c) => c.date).filter((d) => d >= today && !before.has(d)),
    ...(result?.ok ? picked : []),
  ].sort();
  const first = closing[0] ?? '';
  const booked = useScheduledOrders(slug, first, closing.at(-1) ?? '');
  const bookedCount = (booked.data?.orders ?? []).filter(
    (o) => OPEN_STATUSES.has(o.status) && closing.includes(manilaDate(o.dueAt)),
  ).length;

  const add = () => {
    if (!result?.ok) return;
    onChange(result.closures);
    setRange(null);
    setReason('');
    setAdding(false);
  };

  const flip = (date: string, name: string) => {
    if (closed.has(date)) {
      onChange(closures.filter((c) => c.date !== date));
      return;
    }
    const next = addClosures(closures, date, date, name, today);
    if (next.ok) onChange(next.closures);
  };

  const groupLabel = (g: { from: string; to: string }) =>
    g.from === g.to ? label(g.from) : CD.range(label(g.from), label(g.to));
  const pickedLabel =
    from && to
      ? from === to
        ? label(from)
        : `${CD.range(label(from), label(to))} · ${CD.dayCount(picked.length)}`
      : null;
  const disabledDays = [{ before: localDate(today) }, ...closures.map((c) => localDate(c.date))];

  return (
    <Card className="gap-3.5 p-4">
      <CardHead
        title={W.closuresCard}
        line={W.closuresLine}
        action={
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 gap-2 rounded-xl px-3.5 font-semibold"
            aria-expanded={adding}
            onClick={() => {
              setAdding(!adding);
              setRange(null);
            }}
          >
            <CalendarDaysIcon aria-hidden="true" />
            {adding ? settingsWords.row.done : W.otherDate}
          </Button>
        }
      />
      <div className="@container">
        <ul className="grid grid-cols-2 gap-2 @md:grid-cols-3 @lg:grid-cols-5">
          {holidays.map((holiday) => {
            const name = W.holidays[holiday.id];
            const off = closed.has(holiday.date);
            const closedAnyway = !hours.some((h) => h.day === weekdayOf(holiday.date));
            return (
              <li key={holiday.date} className="flex">
                <Toggle
                  pressed={off}
                  disabled={!off && full}
                  onPressedChange={() => flip(holiday.date, name)}
                  className="h-auto min-h-18 w-full flex-col items-start justify-center gap-0.5 rounded-xl border border-border px-3 py-2 text-left font-normal whitespace-normal hover:bg-muted/60 aria-pressed:border-destructive/40 aria-pressed:bg-destructive-soft aria-pressed:text-destructive-text"
                >
                  <span className="text-sm leading-tight font-bold">{name}</span>
                  <span className={cn('text-xs', !off && 'text-muted-foreground')}>
                    {label(holiday.date)}
                  </span>
                  <span className="text-xs font-semibold">
                    {off ? W.closed : closedAnyway ? W.closedAnyway : W.openAsUsual}
                  </span>
                </Toggle>
              </li>
            );
          })}
        </ul>
      </div>
      {groups.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-muted-foreground">{W.otherClosed}</h3>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
            {groups.map((g) => (
              <li key={g.from} className="flex min-h-12 items-center gap-3 pr-1 pl-3">
                <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold text-foreground">{groupLabel(g)}</span>
                  {g.dates.length > 1 ? (
                    <span className="text-muted-foreground"> · {CD.dayCount(g.dates.length)}</span>
                  ) : null}
                  {g.reason ? <span className="text-muted-foreground"> · {g.reason}</span> : null}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground"
                  aria-label={
                    g.dates.length > 1
                      ? CD.removeRange(groupLabel(g))
                      : W.removeClosure(groupLabel(g))
                  }
                  onClick={() => {
                    const drop = new Set(g.dates);
                    onChange(closures.filter((x) => !drop.has(x.date)));
                  }}
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {adding ? (
        <div className="@container flex flex-col gap-3 border-t border-border pt-3.5">
          <ChoiceChips
            label={CD.howMany}
            look="segments"
            className="sm:w-72"
            choices={[
              { value: 'one', label: CD.oneDay },
              { value: 'several', label: CD.severalDays },
            ]}
            value={length}
            onChange={(next) => {
              setLength(next);
              setRange(null);
            }}
          />
          <div className="flex flex-col gap-3 @xl:flex-row @xl:items-end">
            <Field className="min-w-0 @xl:w-64" data-invalid={problem ? true : undefined}>
              <FieldLabel htmlFor="closure-date">{length === 'one' ? W.date : CD.days}</FieldLabel>
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      id="closure-date"
                      variant="outline"
                      className="h-11 min-w-0 justify-start font-normal md:h-10"
                    />
                  }
                >
                  <CalendarIcon />
                  <span className="truncate">
                    {pickedLabel ?? (length === 'one' ? W.pickDate : CD.pickDays)}
                  </span>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  {length === 'one' ? (
                    <Calendar
                      mode="single"
                      selected={from ? localDate(from) : undefined}
                      disabled={disabledDays}
                      onSelect={(day) => {
                        setRange(day ? { from: dateKey(day), to: null } : null);
                        setPickerOpen(false);
                      }}
                    />
                  ) : (
                    <div className="flex flex-col gap-2 pb-3">
                      <Calendar
                        mode="range"
                        selected={
                          from
                            ? {
                                from: localDate(from),
                                to: range?.to ? localDate(range.to) : undefined,
                              }
                            : undefined
                        }
                        disabled={{ before: localDate(today) }}
                        // First tap starts the days, the second ends them (either order).
                        onSelect={(_, day) => {
                          const key = dateKey(day);
                          if (!range || range.to) {
                            setRange({ from: key, to: null });
                            return;
                          }
                          setRange(
                            key < range.from
                              ? { from: key, to: range.from }
                              : { from: range.from, to: key },
                          );
                          setPickerOpen(false);
                        }}
                      />
                      <p aria-live="polite" className="px-3 text-xs text-muted-foreground">
                        {range && !range.to ? pickedLabel : CD.pickDays}
                      </p>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </Field>
            <Field className="min-w-0 flex-1">
              <FieldLabel htmlFor="closure-reason">{W.reason}</FieldLabel>
              <Input
                className="h-11 md:h-10"
                id="closure-reason"
                value={reason}
                maxLength={80}
                placeholder={W.reasonPlaceholder}
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add();
                  }
                }}
              />
            </Field>
            <Button variant="outline" className="h-11 md:h-10" disabled={!result?.ok} onClick={add}>
              <PlusIcon />
              {CD.add(result?.ok ? result.added : 1)}
            </Button>
          </div>
        </div>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      {bookedCount > 0 ? (
        <Alert variant="warning" role="status">
          <AlertTriangleIcon aria-hidden="true" />
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{CD.booked(bookedCount)}</span>
            <Button
              variant="outline"
              size="sm"
              className="h-11 md:h-9"
              nativeButton={false}
              render={
                <Link
                  to="/orders"
                  search={{ view: 'bookings', cal: 'day', calDay: first || undefined }}
                />
              }
            >
              {CD.openOrders}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
    </Card>
  );
}
