import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  CalendarDaysIcon,
  CalendarRangeIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InfoIcon,
  MoveIcon,
  SquareIcon,
} from 'lucide-react';
import {
  addDays,
  errorWords,
  manilaDate,
  needsProofCheck,
  ordersWords,
  type BoardOrder,
  type OrderType,
  type ShopKind,
} from '@smartapp/core';
import { errorCodeOf, useScheduledOrders } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Calendar } from '@smartapp/ui/components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@smartapp/ui/components/popover';
import { Toggle } from '@smartapp/ui/components/toggle';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { dateFromKey, keyFromDate } from '@/app/day-key';
import { useTotalText } from '@/app/me';
import { CustomerLegend } from '@/app/orders/customer-kind';
import { TypeLegend } from '@/app/orders/type-legend';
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
import { PART_STARTS, type DayPart } from './week-parts.js';
import { MonthView, monthTotals } from './calendar-month.js';
import { CalendarSkeleton } from './calendar-skeleton.js';
import { WhatToMakeDialog } from './calendar-order.js';
import { CalendarKey } from './calendar-signals.js';
import { WeekBoard, WeekList } from './calendar-week.js';
import { countTypes, matchesFilter } from './list-groups.js';
import { CALENDAR_VIEWS, type CalendarMode, type OrderFilter } from './search.js';
import { TypePills } from './type-cards.js';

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
  types,
  filter,
  onFilterChange,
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
  types: readonly OrderType[];
  filter: OrderFilter | undefined;
  onFilterChange: (filter: OrderFilter | undefined) => void;
  // Everything the address narrows the page to, except the type filter (its pills count the rest).
  matches: (o: BoardOrder) => boolean;
  // Where the calendar is, from the address; undefined opens on this screen's own view, on today.
  view: CalendarMode | undefined;
  date: string | undefined;
  // `replace` for small steps (arrows, the strip), so Back returns to the view before.
  onNavigate: (place: CalendarPlace, options?: { replace?: boolean }) => void;
  onOpen: (order: BoardOrder) => void;
  onChangeTime: (order: BoardOrder, date: string) => void;
}) {
  const totalText = useTotalText();
  const formFactor = useFormFactor();
  const navigate = useNavigate();
  const isPhone = formFactor === 'phone';
  const lastDay = addDays(today, RANGE_DAYS);
  // Past days are open to look back at (T95), read only.
  const firstDay = addDays(today, -RANGE_DAYS);
  const query = useScheduledOrders(slug, firstDay, lastDay);
  // Every order counts on its day (T95); Booked only shows the ones customers booked ahead.
  const [bookedOnly, setBookedOnly] = React.useState(false);
  const every = React.useMemo(
    () =>
      (query.data?.orders ?? []).filter(
        (o) => matches(o) && (!bookedOnly || o.scheduledAt !== null),
      ),
    [query.data, matches, bookedOnly],
  );
  const orders = React.useMemo(
    () => every.filter((o) => matchesFilter(o, filter)),
    [every, filter],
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
  // This week on a laptop starts with yesterday as one line (T193), so what is left from it is not lost.
  const yesterday = addDays(today, -1);
  const weekRows =
    start === today && (facts.byDay.get(yesterday) ?? []).length > 0 ? [yesterday, ...days] : days;

  if (query.isPending) return <CalendarSkeleton />;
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
      className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary md:h-9"
    >
      {bookedOnly ? W.bookedOnly : W.allOrders}
      <span id="calendar-booked-only-hint" className="sr-only">
        {W.bookedOnlyHint}
      </span>
    </Toggle>
  );
  const hint = isPhone
    ? W.hintPhone
    : view === 'week'
      ? formFactor === 'tablet'
        ? W.hintTablet
        : W.hintWeek
      : view === 'day'
        ? W.hintDay
        : W.hintMonth;
  const howToRead = (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size={isPhone ? 'icon' : 'default'}
            aria-label={W.tips}
            className={cn(
              'shrink-0 text-muted-foreground',
              isPhone ? 'size-11' : 'h-11 gap-1.5 px-2 font-semibold md:h-9',
            )}
          />
        }
      >
        <InfoIcon aria-hidden="true" />
        {isPhone ? null : W.tips}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 gap-3 p-3">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <MoveIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {hint}
        </p>
        <CalendarKey />
        <TypeLegend />
        <CustomerLegend />
      </PopoverContent>
    </Popover>
  );
  const tools = isPhone ? (
    <>
      {bookedToggle}
      {view === 'month' ? null : howToRead}
    </>
  ) : undefined;
  // What the pills count: the orders of the days on screen.
  const inView = every.filter((o) => {
    const day = manilaDate(o.dueAt);
    return view === 'day'
      ? day === date
      : view === 'month'
        ? monthKey(day) === monthKey(date)
        : weekRows.includes(day);
  });
  const totals = view === 'month' ? monthTotals(date, facts, firstDay, lastDay) : null;
  // The + of a part of the day also says from when, so the time sheet opens on its first free time.
  const schedule = (day: string, part?: DayPart) =>
    void navigate({
      to: '/orders/new',
      search: part ? { day, from: PART_STARTS[part] } : { day },
    });

  const bar = (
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
        isPhone
          ? undefined
          : totals
            ? W.monthLine(totals.orders, totals.booked, totalText(totals.pesos))
            : hint
      }
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Phone (T190, the approved board): the band, the switches and the month's days are one card. */}
      {!isPhone ? (
        bar
      ) : view === 'month' ? null : (
        <div className="overflow-hidden rounded-2xl border bg-card pb-2 text-card-foreground shadow-xs">
          {bar}
        </div>
      )}

      {/* One row for what shows (T193): how it goes out, booked or all, and what the marks mean. */}
      {isPhone ? null : (
        <div className="flex min-w-0 items-center gap-3">
          <TypePills
            types={types}
            counts={countTypes(inView)}
            toCheck={inView.filter(needsProofCheck).length}
            value={filter}
            onChange={onFilterChange}
          />
          <span className="flex-1" />
          {bookedToggle}
          {howToRead}
        </div>
      )}

      {view === 'month' ? (
        <MonthView
          kind={kind}
          date={date}
          facts={facts}
          rules={rules}
          today={today}
          firstDay={firstDay}
          lastDay={lastDay}
          compact={isPhone}
          onPickDay={go}
          onOpenDay={openDay}
          onOpen={onOpen}
          onSchedule={schedule}
          onWhatToMake={setWhatDay}
          header={isPhone ? bar : undefined}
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
          onSchedule={schedule}
          onPickDay={go}
          onWhatToMake={setWhatDay}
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
          days={weekRows}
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
          onSchedule={schedule}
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
 * One bar above every view (T86, T190 to the approved board). Laptop: Today, ‹ ›, the month name (it opens
 * Go to date), the month line, then All orders and Week / Day / Month. Phone: a blue band with ‹ month ›
 * (the name opens Go to date, Today on top), and Week / Day / Month with All orders under it.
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
  // All orders (and on a phone, How to read for Week and Day).
  trailing?: React.ReactNode;
  // Laptop: the month's orders, booked and sales beside its name (T190), or the view's hint.
  summary?: string | undefined;
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const picker = (
    <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            aria-label={`${label}. ${W.goToDate}`}
            className={cn(
              'h-11 min-w-0 gap-1 font-extrabold tabular-nums',
              isPhone
                ? 'flex-1 px-1 text-base text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground'
                : 'shrink-0 px-1.5 text-xl md:h-9',
            )}
          >
            <span aria-live="polite" className="truncate">
              {label}
            </span>
            <ChevronDownIcon aria-hidden="true" className="size-4 opacity-70" />
          </Button>
        }
      />
      <PopoverContent
        side="bottom"
        align={isPhone ? 'center' : 'start'}
        className="w-auto gap-0 p-0"
      >
        {isPhone ? (
          <div className="flex justify-end border-b p-2">
            <Button
              type="button"
              variant="outline"
              disabled={date === today}
              onClick={() => {
                onToday();
                setPickerOpen(false);
              }}
              className="h-11 px-3 font-semibold"
            >
              {W.calendar.today}
            </Button>
          </div>
        ) : null}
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
  const views = (
    <ToggleGroup
      value={[view]}
      onValueChange={(value) => {
        const next = CALENDAR_VIEWS.find((v) => v === value[0]);
        if (next) onViewChange(next);
      }}
      aria-label={W.viewLabel}
      spacing={1}
      className="shrink-0 rounded-xl bg-muted p-1"
    >
      {CALENDAR_VIEWS.map((v) => {
        const Icon = VIEW_ICON[v];
        return (
          <ToggleGroupItem
            key={v}
            value={v}
            className="relative h-9 min-w-0 rounded-lg px-2 text-sm font-semibold text-muted-foreground after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-transparent hover:text-foreground aria-pressed:bg-card aria-pressed:font-bold aria-pressed:text-primary aria-pressed:shadow-xs md:h-8 md:px-3"
          >
            {isPhone ? null : <Icon aria-hidden="true" />}
            {W.views[v]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
  const onBand =
    'size-11 shrink-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground disabled:opacity-40';
  if (isPhone) {
    return (
      <div data-slot="calendar-bar" className="flex flex-col gap-2">
        <div className="flex min-w-0 items-center gap-1 bg-primary p-1.5 text-primary-foreground">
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
          {picker}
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
        </div>
        <div className="flex min-w-0 items-center justify-between gap-1 ps-2.5 pe-1">
          {views}
          <div className="flex shrink-0 items-center">{trailing}</div>
        </div>
      </div>
    );
  }
  return (
    <div data-slot="calendar-bar" className="flex min-w-0 flex-wrap items-center gap-2.5">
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
      {picker}
      {summary ? (
        <p className="min-w-0 truncate text-sm text-muted-foreground tabular-nums">{summary}</p>
      ) : null}
      <span className="flex-1" />
      {trailing}
      {views}
    </div>
  );
}
