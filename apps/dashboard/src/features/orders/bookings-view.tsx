import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  CalendarSearchIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InfoIcon,
  MoveIcon,
  SquareIcon,
} from 'lucide-react';
import {
  addDays,
  errorWords,
  formatPeso,
  ordersWords,
  type BoardOrder,
  type ShopKind,
} from '@smartapp/core';
import { errorCodeOf, useScheduledOrders } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Calendar } from '@smartapp/ui/components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Toggle } from '@smartapp/ui/components/toggle';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { dateFromKey, keyFromDate } from '@/app/day-key';
import { CustomerLegend } from '@/app/orders/customer-kind';
import { PageError } from '@/app/page-state';
import { DayView } from './calendar-day.js';
import {
  RANGE_DAYS,
  WEEK_DAYS,
  clampDay,
  dayFacts,
  monthKey,
  monthStart,
  rangeLabel,
  weekDays,
  weekStartOf,
  type ScheduleRules,
} from './calendar-facts.js';
import { MonthView, monthTotals } from './calendar-month.js';
import { WhatToMakeDialog } from './calendar-order.js';
import { CalendarKey } from './calendar-signals.js';
import { WeekBoard, WeekList } from './calendar-week.js';
import { CALENDAR_VIEWS, type CalendarMode } from './search.js';

const W = ordersWords.bookings;
const VIEW_ICON = { week: CalendarRangeIcon, day: SquareIcon, month: CalendarDaysIcon } as const;

export interface CalendarPlace {
  view?: CalendarMode | undefined;
  date?: string | undefined;
}

/**
 * The Calendar (T86, replaces T85's hour grid; T95): every order from 60 days back to 60 days ahead as a
 * week board, one day or a month, with the same switch on every screen. Past days are read only. A laptop opens on Week and drags a card to another day; a
 * phone opens on Day, shows Week as one list, and changes times from the order's panel.
 */
export default function BookingsView({
  slug,
  kind,
  today,
  now,
  rules,
  online,
  matches,
  view: viewParam,
  date: dateParam,
  onNavigate,
  onOpen,
  onChangeTime,
}: {
  slug: string;
  kind: ShopKind;
  today: string;
  now: Date;
  rules: ScheduleRules;
  online: boolean;
  matches: (o: BoardOrder) => boolean;
  // Where the calendar is, from the address; undefined opens on this screen's own view, on today.
  view: CalendarMode | undefined;
  date: string | undefined;
  // `replace` for small steps (arrows, the strip), so Back returns to the view before.
  onNavigate: (place: CalendarPlace, options?: { replace?: boolean }) => void;
  onOpen: (order: BoardOrder) => void;
  onChangeTime: (order: BoardOrder, date: string) => void;
}) {
  const formFactor = useFormFactor();
  const navigate = useNavigate();
  const isPhone = formFactor === 'phone';
  const lastDay = addDays(today, RANGE_DAYS);
  // Past days are open to look back at (T95), read only.
  const firstDay = addDays(today, -RANGE_DAYS);
  const query = useScheduledOrders(slug, firstDay, lastDay);
  // Every order counts on its day (T95); Booked only shows the ones customers booked ahead.
  const [bookedOnly, setBookedOnly] = React.useState(false);
  const orders = React.useMemo(
    () =>
      (query.data?.orders ?? []).filter(
        (o) => matches(o) && (!bookedOnly || o.scheduledAt !== null),
      ),
    [query.data, matches, bookedOnly],
  );
  const facts = React.useMemo(
    () => dayFacts(orders, rules.slotMinutes),
    [orders, rules.slotMinutes],
  );
  const [whatDay, setWhatDay] = React.useState<string | null>(null);

  const view: CalendarMode = viewParam ?? (isPhone ? 'day' : 'week');
  const date = clampDay(dateParam ?? today, firstDay, lastDay);
  const start = weekStartOf(date, today);
  // The React Compiler keeps one list per page of days, so a dropped card stays put until the server answers.
  const days = weekDays(start, lastDay);

  if (query.isPending) return <Skeleton className="h-160 w-full rounded-xl md:h-176" />;
  if (query.isError) {
    return (
      <PageError
        title={ordersWords.states.errorBoard}
        message={errorWords(errorCodeOf(query.error))}
        retryLabel={ordersWords.states.tryAgain}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const step = (dir: -1 | 1): string => {
    if (view === 'day') return addDays(date, dir);
    if (view === 'month') return dir === 1 ? monthStart(date, 1) : monthStart(date, -1);
    return addDays(start, dir * WEEK_DAYS);
  };
  const canEarlier =
    view === 'day'
      ? date > firstDay
      : view === 'month'
        ? monthKey(date) > monthKey(firstDay)
        : start > firstDay;
  const canLater =
    view === 'day'
      ? date < lastDay
      : view === 'month'
        ? monthKey(date) < monthKey(lastDay)
        : addDays(start, WEEK_DAYS) <= lastDay;
  const go = (next: string) =>
    onNavigate({ date: clampDay(next, firstDay, lastDay) }, { replace: true });
  const openDay = (d: string) => onNavigate({ view: 'day', date: d });

  // Booked only sits in the bar on every screen (T190); a phone also keeps How to read beside it.
  const bookedToggle = (
    <Toggle
      pressed={bookedOnly}
      onPressedChange={setBookedOnly}
      variant="outline"
      aria-label={W.bookedOnly}
      aria-describedby="calendar-booked-only-hint"
      className="h-11 shrink-0 gap-1.5 rounded-xl px-2.5 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary md:h-9 md:rounded-full"
    >
      <CalendarCheckIcon aria-hidden="true" />
      {W.bookedShort}
      <span id="calendar-booked-only-hint" className="sr-only">
        {W.bookedOnlyHint}
      </span>
    </Toggle>
  );
  const tools = (
    <>
      {bookedToggle}
      {isPhone ? (
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={W.tips}
                className="size-11 shrink-0 text-muted-foreground"
              />
            }
          >
            <InfoIcon aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 gap-3 p-3">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <MoveIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {view === 'month' ? W.hintMonth : W.hintPhone}
            </p>
            {view === 'month' ? null : <CalendarKey />}
            {view === 'month' ? null : <CustomerLegend />}
          </PopoverContent>
        </Popover>
      ) : null}
    </>
  );
  const totals = view === 'month' ? monthTotals(date, facts, firstDay, lastDay) : null;
  const schedule = (day: string) => void navigate({ to: '/orders/new', search: { day } });

  return (
    <div className="flex flex-col gap-3">
      <CalendarBar
        view={view}
        label={rangeLabel(view, date, days)}
        date={date}
        today={today}
        firstDay={firstDay}
        lastDay={lastDay}
        isPhone={isPhone}
        canEarlier={canEarlier}
        canLater={canLater}
        onViewChange={(next) => onNavigate({ view: next })}
        onEarlier={() => go(step(-1))}
        onLater={() => go(step(1))}
        onToday={() => go(today)}
        onPickDate={go}
        trailing={tools}
        summary={
          totals && !isPhone
            ? W.monthLine(totals.orders, totals.booked, formatPeso(totals.pesos))
            : undefined
        }
      />

      {isPhone ? null : (
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <MoveIcon aria-hidden="true" className="size-4 shrink-0" />
            {view === 'month'
              ? W.hintMonth
              : isPhone
                ? W.hintPhone
                : view === 'day'
                  ? W.hintDay
                  : formFactor === 'tablet'
                    ? W.hintTablet
                    : W.hint}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {view === 'month' ? null : <CustomerLegend />}
          </div>
        </div>
      )}

      {view === 'month' ? (
        <MonthView
          kind={kind}
          date={date}
          facts={facts}
          rules={rules}
          today={today}
          now={now}
          firstDay={firstDay}
          lastDay={lastDay}
          compact={isPhone}
          onPickDay={go}
          onOpenDay={openDay}
          onOpen={onOpen}
          onWhatToMake={setWhatDay}
          onSchedule={schedule}
        />
      ) : view === 'day' ? (
        <DayView
          kind={kind}
          date={date}
          days={days}
          facts={facts}
          rules={rules}
          today={today}
          now={now}
          onOpen={onOpen}
          onPickDay={go}
        />
      ) : isPhone ? (
        <WeekList
          kind={kind}
          days={days}
          facts={facts}
          rules={rules}
          today={today}
          now={now}
          onOpen={onOpen}
          onOpenDay={openDay}
          onWhatToMake={setWhatDay}
        />
      ) : (
        <WeekBoard
          slug={slug}
          kind={kind}
          days={days}
          facts={facts}
          rules={rules}
          today={today}
          now={now}
          online={online}
          picked={dateParam && dateParam !== start ? date : undefined}
          onOpen={onOpen}
          onOpenDay={openDay}
          onChangeTime={onChangeTime}
          onWhatToMake={setWhatDay}
        />
      )}

      <WhatToMakeDialog
        date={whatDay}
        orders={whatDay ? (facts.byDay.get(whatDay) ?? []) : []}
        onOpenChange={(open) => {
          if (!open) setWhatDay(null);
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- The top bar

/**
 * One bar above every view (T86): Today, arrows that stop at today and at day 60, what is on screen,
 * Go to date, and the Week / Day / Month switch in plain sight.
 */
function CalendarBar({
  view,
  label,
  date,
  today,
  firstDay,
  lastDay,
  isPhone,
  canEarlier,
  canLater,
  onViewChange,
  onEarlier,
  onLater,
  onToday,
  onPickDate,
  trailing,
  summary,
}: {
  view: CalendarMode;
  label: string;
  date: string;
  today: string;
  firstDay: string;
  lastDay: string;
  isPhone: boolean;
  canEarlier: boolean;
  canLater: boolean;
  onViewChange: (view: CalendarMode) => void;
  onEarlier: () => void;
  onLater: () => void;
  onToday: () => void;
  onPickDate: (date: string) => void;
  // Beside the Week / Day / Month switch (T189, T190).
  trailing?: React.ReactNode;
  // Laptop Month (T190): the month's orders, booked and sales in one line beside its name.
  summary?: string | undefined;
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const goToDate = (
    <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={isPhone ? 'ghost' : 'outline'}
            aria-label={isPhone ? W.goToDate : undefined}
            className={cn(
              'h-11 shrink-0 gap-1.5 font-semibold md:h-9',
              isPhone
                ? 'w-11 px-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground'
                : 'px-3',
            )}
          >
            <CalendarSearchIcon aria-hidden="true" />
            {isPhone ? null : W.goToDate}
          </Button>
        }
      />
      {/* Below its button, lined up with its left edge (T95), so the legend and day list stay in view. */}
      <PopoverContent side="bottom" align={isPhone ? 'end' : 'start'} className="w-auto p-0">
        <Calendar
          mode="single"
          selected={dateFromKey(date)}
          defaultMonth={dateFromKey(date)}
          startMonth={dateFromKey(firstDay)}
          endMonth={dateFromKey(lastDay)}
          disabled={{ before: dateFromKey(firstDay), after: dateFromKey(lastDay) }}
          onSelect={(d) => {
            if (!d) return;
            onPickDate(keyFromDate(d));
            setPickerOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
  // Phone (T190, CakeDino-clear): the month name between its arrows on a brand band, Today and Go to
  // date at its end.
  const onBand =
    'size-11 shrink-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground disabled:opacity-40';
  return (
    <div
      data-slot="calendar-bar"
      className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3"
    >
      {isPhone ? (
        <div className="flex min-w-0 items-center gap-0.5 rounded-xl bg-primary p-1 text-primary-foreground shadow-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={W.earlier[view]}
            disabled={!canEarlier}
            onClick={onEarlier}
            className={onBand}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <h2
            aria-live="polite"
            className="min-w-0 flex-1 truncate text-center text-sm font-bold tabular-nums"
          >
            {label}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={W.later[view]}
            disabled={!canLater}
            onClick={onLater}
            className={onBand}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onToday}
            disabled={date === today}
            className="h-11 shrink-0 px-2.5 font-semibold disabled:opacity-60"
          >
            {W.calendar.today}
          </Button>
          {goToDate}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            onClick={onToday}
            disabled={date === today}
            className="h-11 shrink-0 px-3 font-semibold md:h-9"
          >
            {W.calendar.today}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={W.earlier[view]}
            disabled={!canEarlier}
            onClick={onEarlier}
            className="size-11 shrink-0 md:size-9"
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={W.later[view]}
            disabled={!canLater}
            onClick={onLater}
            className="size-11 shrink-0 md:size-9"
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <div className="flex min-w-0 flex-1 flex-col px-1">
            <h2 aria-live="polite" className="text-lg leading-tight font-bold tabular-nums">
              {label}
            </h2>
            {summary ? (
              <p className="truncate text-xs text-muted-foreground tabular-nums">{summary}</p>
            ) : null}
          </div>
          {goToDate}
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1.5 md:contents">
        <ToggleGroup
          value={[view]}
          onValueChange={(value) => {
            const next = CALENDAR_VIEWS.find((v) => v === value[0]);
            if (next) onViewChange(next);
          }}
          aria-label={W.viewLabel}
          spacing={1}
          className="grid min-w-0 flex-1 grid-cols-3 rounded-xl border border-border/60 bg-muted/60 p-1 md:order-last md:w-auto md:flex-none"
        >
          {CALENDAR_VIEWS.map((v) => {
            const Icon = VIEW_ICON[v];
            return (
              <ToggleGroupItem
                key={v}
                value={v}
                className="h-10 min-w-0 gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs sm:px-3 md:h-7"
              >
                <Icon
                  aria-hidden="true"
                  className={cn(trailing ? 'hidden' : undefined, 'sm:inline')}
                />
                {W.views[v]}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        {trailing}
      </div>
    </div>
  );
}
