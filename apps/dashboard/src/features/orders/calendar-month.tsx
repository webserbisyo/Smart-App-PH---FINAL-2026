import type * as React from 'react';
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
  formatClock,
  formatPeso,
  ordersWords,
  weekdayOf,
  words,
  type BoardOrder,
  type ShopKind,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { useTotalText } from '@/app/me';
import { dayChipLabel, dayLong } from '@/app/orders/calendar-days';
import { customerTitle } from '@/app/orders/customer-avatar';
import { ItemPhotos } from '@/app/orders/order-card';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import {
  busyLevel,
  closedWords,
  dayCapacity,
  daySummary,
  isClosedDay,
  isFullDay,
  monthStart,
  sumOf,
  WEEK_DAYS,
  type DayFacts,
  type ScheduleRules,
} from './calendar-facts.js';
import {
  BusyBar,
  CalendarKey,
  OrderCount,
  StillOpenMark,
  stillOpenCount,
} from './calendar-signals.js';
import { WhatToMakeButton } from './calendar-order.js';

const W = ordersWords.bookings;

// A day box (T190, the approved board; every T159 signal kept): the date, the order count on a blue chip
// (red when the day is full), a 3-step busy bar, an amber dot for orders still open and a struck date
// when closed. Blue is today (a filled circle) and the picked day (an outline).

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
 * The month (T93, T190 to the approved board): the days, and the picked day's orders as a timeline beside
 * the month (laptop) or under it (phone), so the owner stays on Month.
 */
export function MonthView({
  kind,
  date,
  facts,
  rules,
  today,
  firstDay,
  lastDay,
  compact,
  onPickDay,
  onOpenDay,
  onOpen,
  onSchedule,
  onWhatToMake,
  header,
}: {
  kind: ShopKind;
  // The picked day; its month is on screen.
  date: string;
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  firstDay: string;
  lastDay: string;
  compact: boolean;
  onPickDay: (date: string) => void;
  onOpenDay: (date: string) => void;
  onOpen: (order: BoardOrder) => void;
  onSchedule: (date: string) => void;
  onWhatToMake: (date: string) => void;
  // The phone's month band and switches, drawn in the same card as the days (T190, the approved board).
  header?: React.ReactNode;
}) {
  const weeks = monthWeeks(date, firstDay);
  const shown = weeks
    .flat()
    .filter((d): d is string => d !== null && d >= firstDay && d <= lastDay);
  const counts = shown.map((d) => facts.byDay.get(d)?.length ?? 0);
  const busiest = Math.max(0, ...counts);
  const totals = monthTotals(date, facts, firstDay, lastDay);
  const pesos = useTotalText()(totals.pesos);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
      <div
        data-slot="orders-calendar"
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-1.5 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs',
          header ? 'pb-0' : 'p-2.5',
        )}
      >
        {header}
        <div
          aria-hidden="true"
          className={cn(
            'grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground',
            compact ? 'px-1.5 pt-1' : 'pb-1',
          )}
        >
          {W.weekdayShort.map((name) => (
            <span key={name}>{compact ? name.slice(0, 2) : name}</span>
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
          className={cn(
            'grid w-full grid-cols-7 items-stretch',
            compact ? 'gap-1 px-1.5' : 'gap-1.5',
          )}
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
        {/* The key under the days (T190): read after the days, not before them. */}
        <CalendarKey className={cn('border-t pt-2', compact ? 'mt-1 px-3 pb-3' : 'mt-0.5 px-1')} />
      </div>

      <MonthDayList
        kind={kind}
        day={date}
        facts={facts}
        rules={rules}
        today={today}
        onOpenDay={onOpenDay}
        onOpen={onOpen}
        onSchedule={onSchedule}
        onWhatToMake={onWhatToMake}
        className="lg:w-96 lg:shrink-0"
      />
      {/* The month's 3 numbers under the day on a phone (T189); a laptop has them beside the month name. */}
      {compact ? (
        <dl
          data-slot="month-summary"
          className={cn('grid gap-2', pesos === null ? 'grid-cols-2' : 'grid-cols-3')}
        >
          <MonthStat
            icon={ReceiptTextIcon}
            tone="bg-primary/10 text-primary"
            label={W.monthOrders}
            value={String(totals.orders)}
          />
          <MonthStat
            icon={CalendarClockIcon}
            tone="bg-muted text-foreground"
            label={W.monthBooked}
            value={String(totals.booked)}
          />
          {pesos === null ? null : (
            <MonthStat
              icon={WalletIcon}
              tone="bg-success-soft text-success-text"
              label={W.monthPesos}
              value={pesos}
            />
          )}
        </dl>
      ) : null}
    </div>
  );
}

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
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-2.5 shadow-xs">
      <dt className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <span
          aria-hidden="true"
          className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', tone)}
        >
          <Icon className="size-3.5" />
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-sm font-extrabold break-words tabular-nums sm:text-base">{value}</dd>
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
  const totalText = useTotalText();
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
      aria-label={W.dayTileAria(
        dayLong(day),
        daySummary(rules, facts, day, totalText),
        isToday,
        extra,
      )}
      className={cn(
        'relative flex h-auto min-w-0 flex-col gap-1 overflow-hidden rounded-lg border border-border/60 bg-card whitespace-normal hover:bg-muted aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-primary/5',
        compact
          ? 'min-h-14 items-center justify-start px-0 pt-1 pb-1'
          : 'min-h-20 items-start justify-between p-1.5 text-left',
        past && !closed && 'bg-muted/40 aria-pressed:bg-primary/5',
        closed && 'bg-muted text-muted-foreground aria-pressed:bg-muted',
      )}
    >
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums',
          past && 'text-muted-foreground',
          closed && 'line-through',
          isToday && 'bg-primary text-primary-foreground',
        )}
      >
        {Number(day.slice(8))}
      </span>
      {/* One mark in the corner (T159): still open first, then closed or full. */}
      {open > 0 ? (
        <StillOpenMark count={open} showCount={!compact} className="absolute top-1 right-1" />
      ) : closed ? (
        <BanIcon aria-hidden="true" className="absolute top-1.5 right-1.5 size-3" />
      ) : full ? (
        <CalendarX2Icon
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 size-3 text-destructive"
        />
      ) : null}
      {list.length > 0 ? (
        <span
          className={cn(
            'flex min-w-0 flex-col gap-1',
            compact ? 'items-center' : 'w-full items-start',
          )}
        >
          <OrderCount count={list.length} chip={full ? 'full' : 'count'} />
          <BusyBar level={level} full={full} className={compact ? 'w-6' : 'w-full'} />
        </span>
      ) : null}
    </ToggleGroupItem>
  );
}

/** The picked day (T190, the approved board): its orders as a timeline, + Schedule, and See all. */
function MonthDayList({
  kind,
  day,
  facts,
  rules,
  today,
  onOpenDay,
  onOpen,
  onSchedule,
  onWhatToMake,
  className,
}: {
  kind: ShopKind;
  day: string;
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  onOpenDay: (date: string) => void;
  onOpen: (order: BoardOrder) => void;
  onSchedule: (date: string) => void;
  onWhatToMake: (date: string) => void;
  className?: string | undefined;
}) {
  const totalText = useTotalText();
  const list = facts.byDay.get(day) ?? [];
  const open = stillOpenCount(list, today);
  const closed = isClosedDay(rules, day);
  const canSchedule = day >= today && !closed;
  const long = dayLong(day);
  const isToday = day === today;
  // The first 4 orders, then See all opens the Day view, so a busy day doesn't make a long page.
  const SHOW = 4;
  const rows = list.slice(0, SHOW);
  const more = list.length > SHOW;
  return (
    <section
      data-slot="month-day-list"
      aria-label={W.orderList(long)}
      aria-live="polite"
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-3.5 text-card-foreground shadow-xs',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <h3 className={cn('truncate text-lg font-extrabold', isToday && 'text-primary')}>
            {isToday ? `${dayChipLabel(day, today)} · ${long}` : long}
          </h3>
          <p className="text-sm text-muted-foreground tabular-nums">
            {closed && list.length === 0 ? W.closed : daySummary(rules, facts, day, totalText)}
            {more ? (
              <>
                {' · '}
                {W.showingFirst(SHOW)}
              </>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {list.length > 0 ? (
            <WhatToMakeButton compact onClick={() => onWhatToMake(day)} className="shrink-0" />
          ) : null}
          {canSchedule ? (
            <Button
              type="button"
              variant="outline"
              aria-label={W.scheduleDayAria(long)}
              onClick={() => onSchedule(day)}
              className="h-11 shrink-0 gap-1 rounded-xl border-primary font-bold text-primary hover:text-primary md:h-9"
            >
              <PlusIcon aria-hidden="true" />
              {W.scheduleDay}
            </Button>
          ) : null}
        </div>
      </div>
      {open > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive-text">
          <ClockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {W.openNote(open)}
        </p>
      ) : null}
      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          {closed ? closedWords(rules, day) || W.closedThisDay : W.emptyDayBook}
        </p>
      ) : (
        <ol className="flex flex-col">
          {rows.map((o, i) => (
            <AgendaRow
              key={o.id}
              order={o}
              kind={kind}
              past={day < today}
              last={i === rows.length - 1}
              onOpen={onOpen}
            />
          ))}
        </ol>
      )}
      {list.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenDay(day)}
          className="h-11 w-full gap-1 font-semibold md:h-9"
        >
          {more ? W.seeAllDay(list.length) : W.openDayButton}
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      ) : null}
    </section>
  );
}

/** The pay or done state on the right of a timeline row (T190, the approved board). */
function agendaState(order: BoardOrder, past: boolean): { word: string; tone: string } {
  const S = words.shop.paymentStatus;
  if (order.status === 'completed') return { word: W.agendaDone, tone: 'bg-muted text-foreground' };
  if (order.status === 'cancelled' || order.status === 'expired')
    return { word: words.shop.orderStatus[order.status], tone: 'bg-muted text-muted-foreground' };
  if (past) return { word: W.stillOpen, tone: 'bg-destructive-soft text-destructive-text' };
  if (order.paymentStatus === 'paid')
    return { word: S.paid, tone: 'bg-success-soft text-success-text' };
  if (order.paymentStatus === 'pending')
    return { word: ordersWords.panel.toCheck, tone: 'bg-warning-soft text-warning-text' };
  if (order.paidAmount > 0)
    return {
      word: W.agendaDeposit(formatPeso(order.paidAmount)),
      tone: 'bg-warning-soft text-warning-text',
    };
  if (order.scheduledAt !== null) return { word: W.agendaBooked, tone: 'bg-muted text-foreground' };
  return { word: W.agendaNotPaid, tone: 'bg-muted text-foreground' };
}

function AgendaRow({
  order,
  kind,
  past,
  last,
  onOpen,
}: {
  order: BoardOrder;
  kind: ShopKind;
  past: boolean;
  last: boolean;
  onOpen: (order: BoardOrder) => void;
}) {
  const Icon = ORDER_TYPE_ICON[order.type];
  const state = agendaState(order, past);
  const time = formatClock(order.dueAt);
  const type = ordersWords.types[order.type];
  return (
    <li className="flex gap-2.5">
      <span aria-hidden="true" className="flex w-8 shrink-0 flex-col items-center">
        <span
          className={cn(
            'flex size-8 items-center justify-center rounded-full',
            TYPE_LOOK[order.type].soft,
          )}
        >
          <Icon className="size-4" />
        </span>
        {last ? null : <span className="min-h-3 w-0.5 flex-1 bg-border" />}
      </span>
      <button
        type="button"
        data-slot="calendar-agenda-row"
        data-kind={kind}
        onClick={() => onOpen(order)}
        aria-label={W.eventAria(orderNoLabel(order.orderNo), customerTitle(order), time, type)}
        className="-mt-0.5 flex min-w-0 flex-1 flex-col rounded-lg px-1.5 pt-0.5 pb-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex min-w-0 items-center justify-between gap-1.5">
          <span
            className={cn('truncate text-sm font-bold tabular-nums', TYPE_LOOK[order.type].text)}
          >
            {W.agendaType(time, type)}
          </span>
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-px text-xs font-semibold whitespace-nowrap',
              state.tone,
            )}
          >
            {state.word}
          </span>
        </span>
        <span className="mt-0.5 flex min-w-0 items-baseline justify-between gap-1.5">
          <span className="truncate text-base font-bold">{customerTitle(order)}</span>
          <span className="shrink-0 text-base font-extrabold tabular-nums">
            {formatPeso(order.total)}
          </span>
        </span>
        {/* Our photo stack (T113) beside the board's items line, so the food is seen at a glance. */}
        <span className="mt-1 flex min-w-0 items-center justify-between gap-2">
          <span className="truncate text-sm text-muted-foreground">{order.itemsSummary}</span>
          <ItemPhotos order={order} />
        </span>
      </button>
    </li>
  );
}
