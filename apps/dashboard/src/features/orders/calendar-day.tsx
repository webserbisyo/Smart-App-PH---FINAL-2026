import * as React from 'react';
import { CoffeeIcon, PlusIcon } from 'lucide-react';
import {
  formatClock,
  ordersWords,
  statusStage,
  type BoardOrder,
  type OrderType,
  type ShopKind,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { DayChips, type SlotChip } from '@smartapp/ui/compositions/slot-chips';
import { cn } from 'cn';
import { useTotalText } from '@/app/me';
import { dayChipLabel, dayLong } from '@/app/orders/calendar-days';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import {
  busiestOf,
  busyLevel,
  clockOf,
  dayCapacity,
  dayTotal,
  isClosedDay,
  isFullDay,
  momentOn,
  openMinutes,
  timeGroups,
  type DayFacts,
  type ScheduleRules,
  type TimeGroup,
} from './calendar-facts.js';
import { CopyListButton, DayOrderRow, MakeList, WhatToMakeButton } from './calendar-order.js';
import { BusyBar, OrderCount } from './calendar-signals.js';

const W = ordersWords.bookings;
const PRESSED = 'aria-pressed:bg-primary aria-pressed:text-primary-foreground';
// A stretch with no orders is worth a line from this long.
const FREE_MINUTES = 60;

interface FreeGap {
  from: number;
  to: number;
}

/** Open stretches with no orders, from now on for today: "Free from 11 AM to 2 PM". */
function freeGaps(
  groups: readonly TimeGroup[],
  rules: ScheduleRules,
  date: string,
  fromMinutes: number,
): FreeGap[] {
  const gaps: FreeGap[] = [];
  for (const [open, close] of openMinutes(rules, date)) {
    let cursor = Math.max(open, fromMinutes);
    for (const g of groups) {
      if (g.minutes < open || g.minutes >= close) continue;
      if (g.minutes - cursor >= FREE_MINUTES) gaps.push({ from: cursor, to: g.minutes });
      cursor = Math.max(cursor, g.minutes + rules.slotMinutes);
    }
    if (close - cursor >= FREE_MINUTES) gaps.push({ from: cursor, to: close });
  }
  return gaps;
}

/**
 * One day (T86, T191 to the approved board): the 7 days as a strip with their counts, then the day as a
 * timeline: each order beside its time and type on a rail, the free stretches between them, a blue Now
 * dot and today's done orders folded into one line. What to make sits beside it, in a sheet on a phone.
 */
export function DayView({
  kind,
  date,
  days,
  facts,
  rules,
  today,
  now,
  onOpen,
  onSchedule,
  onPickDay,
  onWhatToMake,
}: {
  kind: ShopKind;
  date: string;
  days: readonly string[];
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  now: Date;
  onOpen: (order: BoardOrder) => void;
  onSchedule: (date: string) => void;
  onPickDay: (date: string) => void;
  onWhatToMake: (date: string) => void;
}) {
  const totalText = useTotalText();
  const list = facts.byDay.get(date) ?? [];
  const closed = isClosedDay(rules, date);
  const long = dayLong(date);
  const isToday = date === today;
  // Today's finished orders fold into one line (T191), so the next one to make is near the top.
  const [showDone, setShowDone] = React.useState(false);
  const done = isToday ? list.filter((o) => statusStage(o.status) === 'done') : [];
  const groups = timeGroups(
    done.length > 0 && !showDone ? list.filter((o) => !done.includes(o)) : list,
    rules,
    facts,
  );
  const gaps = list.length > 0 ? freeGaps(groups, rules, date, isToday ? clockOf(now) : 0) : [];
  const clock = (minutes: number) => formatClock(momentOn(date, minutes));

  // Each day's count and busy bar, as on the month (T159).
  const busiest = busiestOf(facts, days);
  const chips: SlotChip[] = days.map((d) => {
    const count = (facts.byDay.get(d) ?? []).length;
    const closedDay = isClosedDay(rules, d);
    const full = isFullDay(rules, facts, d);
    const level = busyLevel(count, dayCapacity(rules, d), busiest);
    const word = closedDay ? W.closed : full ? W.full : count > 0 ? W.dayCount(count) : W.noOrders;
    const busyWord = full ? W.full : W.busyLevels[level];
    return {
      value: d,
      label: dayChipLabel(d, today),
      detail:
        count > 0 && !closedDay ? (
          <span className="flex w-full flex-col items-center gap-1">
            <OrderCount
              count={count}
              words
              className="group-aria-pressed/chip:bg-transparent group-aria-pressed/chip:text-current group-aria-pressed/chip:*:text-current"
            />
            <BusyBar level={level} full={full} className="w-full" />
          </span>
        ) : (
          word
        ),
      tone: full ? 'danger' : 'muted',
      ariaLabel: count > 0 ? `${dayLong(d)}, ${word}, ${busyWord}` : `${dayLong(d)}, ${word}`,
    };
  });

  // Times, free stretches and Now in one run, earliest first.
  const nowMinutes = clockOf(now);
  const rows: DayRow[] = [
    ...(isToday ? [{ kind: 'now' as const, at: nowMinutes }] : []),
    ...groups.map((group) => ({ kind: 'orders' as const, at: group.minutes, group })),
    ...gaps.map((gap) => ({ kind: 'free' as const, at: gap.from, gap })),
  ].sort((a, b) => a.at - b.at);

  return (
    <div className="flex flex-col gap-4">
      <DayChips
        label={W.dayStrip}
        value={date}
        onValueChange={onPickDay}
        pressedClassName={PRESSED}
        chips={chips}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <section
          data-slot="calendar-day"
          aria-label={W.orderList(long)}
          className="flex min-w-0 flex-col gap-3 lg:col-span-2"
        >
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-lg font-extrabold">{long}</h3>
              <p className="text-sm text-muted-foreground tabular-nums">
                {closed && list.length === 0 ? W.closed : dayTotal(list, totalText)}
              </p>
            </div>
            {/* Under lg the item totals open in their own sheet, so the orders start higher. */}
            {list.length > 0 ? (
              <WhatToMakeButton
                compact
                onClick={() => onWhatToMake(date)}
                className="shrink-0 lg:hidden"
              />
            ) : null}
            {!closed && date >= today ? (
              <Button
                type="button"
                variant="outline"
                aria-label={W.scheduleDayAria(long)}
                onClick={() => onSchedule(date)}
                className="h-11 shrink-0 gap-1 rounded-xl border-primary font-bold text-primary hover:text-primary md:h-9"
              >
                <PlusIcon aria-hidden="true" />
                {W.scheduleDay}
              </Button>
            ) : null}
          </div>
          {list.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              {closed ? W.closedDay(long) : W.noOrdersDay(long)}
            </p>
          ) : (
            <>
              {done.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  aria-expanded={showDone}
                  onClick={() => setShowDone((v) => !v)}
                  className="h-11 justify-between rounded-xl border-dashed bg-transparent px-3 text-sm font-semibold text-muted-foreground md:h-10 dark:border-border-strong dark:bg-transparent"
                >
                  {showDone ? W.doneShown(done.length) : W.doneHidden(done.length)}
                  <span className="font-bold text-primary">
                    {showDone ? W.hideDone : W.showDone}
                  </span>
                </Button>
              ) : null}
              <ol data-slot="day-timeline" className="flex flex-col">
                {rows.map((row, index) => {
                  const last = index === rows.length - 1;
                  if (row.kind === 'now')
                    return (
                      <RailRow key="now" last={last} dot={<NowDot />}>
                        <p
                          data-slot="calendar-now"
                          className="py-1.5 text-sm font-extrabold text-primary tabular-nums"
                        >
                          {W.nowLine(formatClock(now))}
                        </p>
                      </RailRow>
                    );
                  if (row.kind === 'free')
                    return (
                      <RailRow
                        key={`f${row.at}`}
                        last={last}
                        dot={<CoffeeIcon className="mt-2 size-4 text-muted-foreground" />}
                      >
                        <p
                          data-slot="calendar-free"
                          className="py-1.5 text-sm text-muted-foreground tabular-nums"
                        >
                          {W.free(clock(row.gap.from), clock(row.gap.to))}
                        </p>
                      </RailRow>
                    );
                  return row.group.orders.map((o, i) => (
                    <RailRow
                      key={o.id}
                      last={last && i === row.group.orders.length - 1}
                      time={i === 0 ? row.group : undefined}
                      dot={<TypeDot type={o.type} />}
                    >
                      <DayOrderRow order={o} shopKind={kind} now={now} onOpen={onOpen} />
                    </RailRow>
                  ));
                })}
              </ol>
            </>
          )}
        </section>
        {list.length > 0 ? (
          <aside
            data-slot="calendar-make"
            aria-label={W.whatToMakeTitle(long)}
            className="hidden h-fit min-w-0 flex-col gap-3 rounded-2xl border bg-card p-3 text-card-foreground shadow-xs lg:flex"
          >
            <div className="min-w-0">
              <h3 className="text-base font-bold">{W.whatToMake}</h3>
              <p className="text-sm text-muted-foreground">{W.whatToMakeDesc(list.length)}</p>
            </div>
            <MakeList orders={list} />
            <CopyListButton day={long} orders={list} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

type DayRow =
  | { kind: 'now'; at: number }
  | { kind: 'orders'; at: number; group: TimeGroup }
  | { kind: 'free'; at: number; gap: FreeGap };

function NowDot() {
  return <span className="mt-2.5 size-3 rounded-full bg-primary ring-4 ring-primary/20" />;
}

function TypeDot({ type }: { type: OrderType }) {
  const Icon = ORDER_TYPE_ICON[type];
  return (
    <span
      className={cn(
        'mt-1 flex size-8 items-center justify-center rounded-full',
        TYPE_LOOK[type].soft,
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}

/** One stop on the day's rail (T191): the time, a dot on the line, and what happens then. */
function RailRow({
  time,
  dot,
  last,
  children,
}: {
  time?: TimeGroup | undefined;
  dot: React.ReactNode;
  last: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-2.5">
      <span
        data-slot={time ? 'calendar-time' : undefined}
        className="flex w-15 shrink-0 flex-col items-end pt-2.5 text-right text-xs font-bold text-muted-foreground tabular-nums"
      >
        {time ? (
          <>
            {time.label}
            {time.count ? (
              <span className={cn('font-semibold', time.full && 'text-destructive')}>
                {time.count}
              </span>
            ) : null}
          </>
        ) : null}
      </span>
      <span aria-hidden="true" className="flex w-8 shrink-0 flex-col items-center">
        {dot}
        {last ? null : <span className="my-1 min-h-3 w-0.5 flex-1 rounded-full bg-border" />}
      </span>
      <div className="min-w-0 flex-1 pb-2.5">{children}</div>
    </li>
  );
}
