import {
  BanIcon,
  CalendarClockIcon,
  CalendarX2Icon,
  ChevronRightIcon,
  ClockIcon,
  PlusIcon,
  ReceiptTextIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  addDays,
  formatPeso,
  ordersWords,
  weekdayOf,
  type BoardOrder,
  type ShopKind,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { dayChipLabel, dayLong } from '@/app/orders/calendar-days';
import {
  busyLevel,
  closedWords,
  dayBusy,
  dayCapacity,
  dayLabel,
  daySummary,
  isClosedDay,
  isFullDay,
  monthStart,
  sumOf,
  timeGroups,
  WEEK_DAYS,
  type DayFacts,
  type ScheduleRules,
} from './calendar-facts.js';
import { CalendarOrderRow, NowLine, TimeLabel, WhatToMakeButton } from './calendar-order.js';
import {
  BusyBar,
  BusyLine,
  CalendarKey,
  OrderCount,
  StillOpenMark,
  stillOpenCount,
} from './calendar-signals.js';

const W = ordersWords.bookings;

// A day box (T159): white, with the order count, a 3-step busy bar and an amber clock for orders still
// open, each in its own place. Full is red (bar, icon, word); Closed is striped. Blue is only today (a
// circle on the date) and the picked day (an outline), so it never clashes with the busy signal.
const FULL_LOOK = 'border-destructive/50';
const CLOSED_LOOK = 'bg-stripes text-muted-foreground aria-pressed:bg-stripes';

/** The weeks on screen, Sunday first: from the month's first (or the first day the Calendar reaches) to its last. */
function monthWeeks(date: string, firstDay: string): (string | null)[][] {
  const first = monthStart(date, 0);
  const last = addDays(monthStart(date, 1), -1);
  const from = firstDay > first ? firstDay : first;
  let day = addDays(from, -weekdayOf(from));
  const weeks: (string | null)[][] = [];
  while (day <= last) {
    const week: (string | null)[] = [];
    for (let i = 0; i < WEEK_DAYS; i += 1) {
      week.push(day >= first && day <= last ? day : null);
      day = addDays(day, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** The month's orders, booked orders and sales (T190), for the laptop bar and the phone's cards. */
export function monthTotals(
  date: string,
  facts: DayFacts,
  firstDay: string,
  lastDay: string,
): { orders: number; booked: number; pesos: number; all: BoardOrder[] } {
  const all = monthWeeks(date, firstDay)
    .flat()
    .filter((d): d is string => d !== null && d >= firstDay && d <= lastDay)
    .flatMap((d) => facts.byDay.get(d) ?? []);
  return {
    orders: all.length,
    booked: all.filter((o) => o.scheduledAt !== null).length,
    pesos: sumOf(all),
    all,
  };
}

/**
 * The month (T93, replaces T86's Event Calendar month): tiles from this week on, each with its order count
 * on a solid chip and a tint that darkens as the day fills. Tapping a day picks it and lists its orders
 * beside the month (laptop) or under it (phone), so the owner stays on Month.
 */
export function MonthView({
  kind,
  date,
  facts,
  rules,
  today,
  now,
  firstDay,
  lastDay,
  compact,
  onPickDay,
  onOpenDay,
  onOpen,
  onWhatToMake,
  onSchedule,
}: {
  kind: ShopKind;
  // The picked day; its month is on screen.
  date: string;
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  now: Date;
  firstDay: string;
  lastDay: string;
  compact: boolean;
  onPickDay: (date: string) => void;
  onOpenDay: (date: string) => void;
  onOpen: (order: BoardOrder) => void;
  onWhatToMake: (date: string) => void;
  onSchedule: (date: string) => void;
}) {
  const weeks = monthWeeks(date, firstDay);
  const shown = weeks
    .flat()
    .filter((d): d is string => d !== null && d >= firstDay && d <= lastDay);
  const counts = shown.map((d) => facts.byDay.get(d)?.length ?? 0);
  const busiest = Math.max(0, ...counts);
  const totals = monthTotals(date, facts, firstDay, lastDay);

  // The month's 3 numbers under the day's orders on a phone (T189); a laptop shows them in one line in
  // the bar (T190).
  const summary = (
    <dl data-slot="month-summary" className="grid grid-cols-3 gap-2">
      <MonthStat
        icon={ReceiptTextIcon}
        tone="bg-primary/10 text-primary"
        label={W.monthOrders}
        value={W.dayCount(totals.orders)}
      />
      <MonthStat
        icon={CalendarClockIcon}
        tone="bg-info-soft text-info-text"
        label={W.monthBooked}
        value={W.dayCount(totals.booked)}
      />
      <MonthStat
        icon={WalletIcon}
        tone="bg-success-soft text-success-text"
        label={W.monthPesos}
        value={formatPeso(totals.pesos)}
      />
    </dl>
  );

  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-5 lg:items-start lg:gap-4">
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-3">
        <div
          data-slot="orders-calendar"
          className="flex flex-col gap-1 rounded-xl border bg-card p-2 text-card-foreground shadow-xs"
        >
          <div aria-hidden="true" className="grid grid-cols-7 gap-1">
            {W.weekdayShort.map((name) => (
              <span
                key={name}
                className="py-1 text-center text-xs font-semibold text-muted-foreground"
              >
                {compact ? name.slice(0, 1) : name}
              </span>
            ))}
          </div>
          <ToggleGroup
            value={[date]}
            onValueChange={(value) => {
              const next = value[0];
              if (typeof next === 'string') onPickDay(next);
            }}
            aria-label={W.monthDays}
            spacing={1}
            className="grid w-full grid-cols-7 items-stretch gap-1"
          >
            {weeks
              .flat()
              .map((d, i) =>
                d === null ? (
                  <span key={`gap-${i}`} aria-hidden="true" />
                ) : (
                  <DayTile
                    key={d}
                    day={d}
                    facts={facts}
                    rules={rules}
                    today={today}
                    firstDay={firstDay}
                    lastDay={lastDay}
                    busiest={busiest}
                    compact={compact}
                  />
                ),
              )}
          </ToggleGroup>
          {/* The key under the days (T190, CakeDino-clear): read after the days, not before them. */}
          <CalendarKey className="mt-1 border-t px-1 pt-2" />
        </div>
      </div>

      <MonthDayList
        kind={kind}
        day={date}
        busiest={busiest}
        facts={facts}
        rules={rules}
        today={today}
        now={now}
        onOpenDay={onOpenDay}
        onOpen={onOpen}
        onWhatToMake={onWhatToMake}
        onSchedule={onSchedule}
        className="lg:col-span-2"
      />
      {compact ? summary : null}
    </div>
  );
}

/** One of the month's 3 numbers (T159): its icon in a soft square beside the label, the value under. */
function MonthStat({
  icon: Icon,
  tone,
  label,
  value,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-2 shadow-xs md:px-3">
      <dt className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden="true"
          className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', tone)}
        >
          <Icon className="size-3.5" />
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd className="truncate text-sm font-bold tabular-nums md:text-base">{value}</dd>
    </div>
  );
}

function DayTile({
  day,
  facts,
  rules,
  today,
  firstDay,
  lastDay,
  busiest,
  compact,
}: {
  day: string;
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  firstDay: string;
  lastDay: string;
  busiest: number;
  compact: boolean;
}) {
  const list = facts.byDay.get(day) ?? [];
  const closed = isClosedDay(rules, day);
  const full = isFullDay(rules, facts, day);
  const isToday = day === today;
  const out = day < firstDay || day > lastDay;
  const past = day < today;
  const open = stillOpenCount(list, today);
  const level = busyLevel(list.length, dayCapacity(rules, day), busiest);
  const extra = [
    ...(closed ? [] : full ? [W.full] : level > 0 ? [W.busyLevels[level]] : []),
    ...(open > 0 ? [W.stillOpenCount(open)] : []),
  ];
  return (
    <ToggleGroupItem
      value={day}
      disabled={out}
      aria-label={W.dayTileAria(dayLong(day), daySummary(rules, facts, day), isToday, extra)}
      className={cn(
        'relative flex h-auto min-h-16 min-w-0 flex-col items-stretch justify-between gap-1 overflow-hidden rounded-lg border border-border/70 bg-card p-1 text-left whitespace-normal hover:bg-muted aria-pressed:border-transparent aria-pressed:bg-card aria-pressed:ring-2 aria-pressed:ring-primary md:min-h-20 md:p-1.5',
        past && !closed && 'bg-muted/50 aria-pressed:bg-muted/50',
        closed ? CLOSED_LOOK : full && FULL_LOOK,
      )}
    >
      <span className="flex min-w-0 items-start justify-between gap-0.5">
        <span
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
            past && 'text-muted-foreground',
            isToday && 'bg-primary font-bold text-primary-foreground',
          )}
        >
          {Number(day.slice(8))}
        </span>
        {open > 0 ? (
          <StillOpenMark count={open} showCount={!compact} className="mt-0.5" />
        ) : closed ? (
          <BanIcon aria-hidden="true" className="mt-1 size-3 shrink-0" />
        ) : full ? (
          <CalendarX2Icon aria-hidden="true" className="mt-1 size-3 shrink-0 text-destructive" />
        ) : null}
      </span>
      {list.length > 0 ? (
        <span className="flex min-w-0 flex-col items-stretch gap-1">
          {full && !compact ? (
            <span className="truncate text-xs font-bold text-destructive">{W.full}</span>
          ) : null}
          <OrderCount count={list.length} />
          <BusyBar level={level} full={full} />
        </span>
      ) : closed && !compact ? (
        <span className="truncate text-xs">{W.closed}</span>
      ) : null}
    </ToggleGroupItem>
  );
}

/** The picked day's orders under their times, with What to make and a way into the Day view. */
function MonthDayList({
  kind,
  day,
  busiest,
  facts,
  rules,
  today,
  now,
  onOpenDay,
  onOpen,
  onWhatToMake,
  onSchedule,
  className,
}: {
  kind: ShopKind;
  day: string;
  busiest: number;
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  now: Date;
  onOpenDay: (date: string) => void;
  onOpen: (order: BoardOrder) => void;
  onWhatToMake: (date: string) => void;
  onSchedule: (date: string) => void;
  className?: string | undefined;
}) {
  const list = facts.byDay.get(day) ?? [];
  const open = stillOpenCount(list, today);
  const canSchedule = day >= today && !isClosedDay(rules, day);
  const long = dayLong(day);
  const isToday = day === today;
  // T190 (CakeDino-clear): the first 4 orders, then See all opens the Day view, so a busy day doesn't
  // turn the Month into a long page.
  const SHOW = 4;
  let left = SHOW;
  const groups = timeGroups(list, rules, facts)
    .map((g) => {
      const orders = g.orders.slice(0, Math.max(0, left));
      left -= orders.length;
      return { ...g, orders };
    })
    .filter((g) => g.orders.length > 0);
  const more = list.length > SHOW;
  return (
    <section
      data-slot="month-day-list"
      aria-label={W.orderList(long)}
      aria-live="polite"
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 basis-40 flex-col">
          <h3 className={cn('truncate text-base font-bold', isToday && 'text-primary')}>
            {isToday ? `${dayChipLabel(day, today)} · ${long}` : long}
          </h3>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums">
            {daySummary(rules, facts, day)}
            {more ? <span>· {W.showingFirst(SHOW)}</span> : null}
            {list.length > 0 ? <BusyLine {...dayBusy(rules, facts, day, busiest)} /> : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {list.length > 0 ? (
            <WhatToMakeButton compact onClick={() => onWhatToMake(day)} className="shrink-0" />
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenDay(day)}
            className="h-11 shrink-0 gap-1 rounded-full font-semibold md:h-8"
          >
            {W.openDayButton}
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          {canSchedule ? (
            <Button
              type="button"
              variant="outline"
              aria-label={W.scheduleDayAria(long)}
              onClick={() => onSchedule(day)}
              className="h-11 shrink-0 gap-1 rounded-full border-primary font-semibold text-primary hover:text-primary md:h-8"
            >
              <PlusIcon aria-hidden="true" />
              {W.scheduleDay}
            </Button>
          ) : null}
        </div>
      </div>
      {open > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning-text">
          <ClockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {W.openNote(open)}
        </p>
      ) : null}
      {isToday && list.length > 0 ? <NowLine now={now} /> : null}
      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
          {isClosedDay(rules, day) ? closedWords(rules, day) : W.noOrdersDay(dayLabel(day))}
        </p>
      ) : (
        groups.map((group) => (
          <div key={group.minutes} className="flex flex-col gap-1.5">
            <TimeLabel label={group.label} count={group.count} full={group.full} />
            {group.orders.map((o) => (
              <CalendarOrderRow key={o.id} order={o} shopKind={kind} now={now} onOpen={onOpen} />
            ))}
          </div>
        ))
      )}
      {more ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenDay(day)}
          className="h-11 w-full gap-1 font-semibold md:h-9"
        >
          {W.seeAllDay(list.length)}
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      ) : null}
    </section>
  );
}
