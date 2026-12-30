import * as React from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  PlusIcon,
} from 'lucide-react';
import {
  canReschedule,
  formatClock,
  isFinal,
  manilaDate,
  ordersWords,
  salesTotal,
  type BoardOrder,
  type ShopKind,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
  type KanbanCommitMeta,
} from '@smartapp/ui/components/reui/kanban';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { useTotalText } from '@/app/me';
import { dayChipLabel, dayLong } from '@/app/orders/calendar-days';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { BusyBar, BusyLine } from './calendar-signals.js';
import {
  busiestOf,
  byTime,
  clockOf,
  dayBusy,
  closedWords,
  daySummary,
  type TotalText,
  hasRoom,
  isClosedDay,
  isOpenAt,
  momentOn,
  timeGroups,
  type DayFacts,
  type ScheduleRules,
} from './calendar-facts.js';
import { useMoveOrder } from './calendar-move.js';
import {
  CalendarOrderRow,
  NowLine,
  TimeLabel,
  WeekOrderCard,
  WhatToMakeButton,
} from './calendar-order.js';
import {
  PART_ENDS,
  dayParts,
  hourWord,
  opensIn,
  partOf,
  type DayPart,
  type PartHours,
} from './week-parts.js';

const W = ordersWords.bookings;
// Cards in a cell before "+N more".
const CELL_MAX = 4;

type Cells = Record<string, BoardOrder[]>;

export interface WeekProps {
  slug: string;
  kind: ShopKind;
  // The days on screen, in order ("YYYY-MM-DD").
  days: readonly string[];
  facts: DayFacts;
  rules: ScheduleRules;
  today: string;
  now: Date;
  online: boolean;
  // The day "Go to date" landed on: its row is marked.
  picked?: string | undefined;
  onOpen: (order: BoardOrder) => void;
  onOpenDay: (date: string) => void;
  // The time is not open on the day an order was dropped on: pick one there.
  onChangeTime: (order: BoardOrder, date: string) => void;
  onWhatToMake: (date: string) => void;
  onSchedule: (date: string) => void;
}

const cellId = (day: string, part: DayPart): string => `${day}|${part}`;
const cellOf = (o: BoardOrder): string => cellId(manilaDate(o.dueAt), partOf(clockOf(o.dueAt)));

function toCells(days: readonly string[], parts: readonly PartHours[], facts: DayFacts): Cells {
  const out: Cells = {};
  for (const day of days) {
    for (const { part } of parts) out[cellId(day, part)] = [];
    for (const o of facts.byDay.get(day) ?? []) (out[cellOf(o)] ??= []).push(o);
  }
  return out;
}

function sorted(value: Cells): Cells {
  const out: Cells = {};
  for (const [cell, list] of Object.entries(value)) out[cell] = [...list].sort(byTime);
  return out;
}

/** "10 open · 3 done · ₱10,819" today and before; "7 orders · ₱8,165" for days still to come. */
function dayLine(
  rules: ScheduleRules,
  facts: DayFacts,
  day: string,
  today: string,
  totalText: TotalText,
): string {
  const list = facts.byDay.get(day) ?? [];
  const done = list.filter((o) => isFinal(o.status)).length;
  if (list.length === 0 || day > today || done === 0)
    return daySummary(rules, facts, day, totalText);
  return W.dayLine(list.length - done, done, totalText(salesTotal(list, new Date())));
}

/**
 * The week on a laptop (T193, the approved board; replaces T86's column per day): a row per day and a
 * column per part of the day, so names have room and a lunch rush reads at a glance. Built on the installed
 * ReUI Kanban, the same one the Board uses. Drag a card to another day and it keeps its time; to another
 * part of the day, Change time opens on that day. A closed day refuses the drop and says why.
 */
export function WeekBoard({
  slug,
  days,
  facts,
  rules,
  today,
  now,
  online,
  picked,
  onOpen,
  onOpenDay,
  onChangeTime,
  onWhatToMake,
  onSchedule,
}: WeekProps) {
  const totalText = useTotalText();
  const move = useMoveOrder(slug, today);
  const parts = React.useMemo(() => dayParts(days, rules, facts), [days, rules, facts]);
  const grouped = React.useMemo(() => toCells(days, parts, facts), [days, parts, facts]);
  const busiest = busiestOf(facts, days);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  // The owner's preview while a card is in hand, and after a drop until the server's list catches up.
  const [held, setHeld] = React.useState<{ cells: Cells; base: Cells } | null>(null);
  const cells = held && (activeId !== null || held.base === grouped) ? held.cells : grouped;
  const hold = (next: Cells) => setHeld({ cells: next, base: grouped });
  // Cells showing every order, and yesterday when Show was tapped.
  const [unfolded, setUnfolded] = React.useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setUnfolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const find = (id: string) => {
    for (const list of Object.values(grouped)) {
      const hit = list.find((o) => o.id === id);
      if (hit) return hit;
    }
    return undefined;
  };
  const activeOrder = activeId ? find(activeId) : undefined;
  const origin = activeOrder ? cellOf(activeOrder) : null;
  const target = activeId
    ? (Object.keys(cells).find((c) => (cells[c] ?? []).some((o) => o.id === activeId)) ?? null)
    : null;

  const handleCommit = (next: Cells, meta: KanbanCommitMeta<BoardOrder>) => {
    const restore = () => setHeld(null);
    if (meta.kind !== 'item') return restore();
    const order = find(String(meta.event.active.id));
    const cell = meta.overContainer;
    if (!order || cell === cellOf(order)) return restore();
    const [to = ''] = cell.split('|');
    const part = parts.find((p) => cellId(to, p.part) === cell)?.part;
    if (!part) return restore();
    const no = orderNoLabel(order.orderNo);
    // Past days are read only (T95).
    if (to < today) {
      restore();
      notify({ title: W.pastDrop(no), tone: 'error' });
      return;
    }
    if (isClosedDay(rules, to)) {
      restore();
      notify({ title: W.closedDrop(closedWords(rules, to), no), tone: 'error' });
      return;
    }
    const clock = clockOf(order.scheduledAt ?? order.dueAt);
    // Another part of the day needs a time in it: Change time opens on that day (T193).
    if (part !== partOf(clock)) {
      restore();
      notify({
        title: W.pickPart(W.parts[part].toLowerCase(), dayChipLabel(to, today)),
        tone: 'info',
      });
      onChangeTime(order, to);
      return;
    }
    // The same time on the new day, when it is one of the shop's booking times, open, and has room.
    const at = momentOn(to, clock);
    if (
      clock % rules.slotMinutes !== 0 ||
      at.getTime() < now.getTime() ||
      !isOpenAt(rules, at) ||
      !hasRoom(rules, facts, at, order.id)
    ) {
      restore();
      notify({ title: W.pickTime(formatClock(at), dayChipLabel(to, today)), tone: 'info' });
      onChangeTime(order, to);
      return;
    }
    hold(sorted(next));
    void move(order, at.toISOString()).then((ok) => {
      if (!ok) restore();
    });
  };

  return (
    <div className="@container overflow-x-auto rounded-2xl border bg-card text-card-foreground shadow-xs">
      <Kanban
        value={cells}
        onValueChange={(value) => hold(sorted(value))}
        onValueCommit={handleCommit}
        restoreOnCancel
        getItemValue={(item) => item.id}
        onDragStart={(event) => {
          hold(grouped);
          setActiveId(String(event.active.id));
        }}
        onDragEnd={() => {
          setActiveId(null);
        }}
        onDragCancel={() => {
          setActiveId(null);
          setHeld(null);
        }}
      >
        <div className="min-w-4xl">
          <div className="flex h-10 items-center border-b text-sm">
            <span className="w-42 shrink-0" />
            {parts.map((p) => (
              <p key={p.part} className="flex min-w-0 flex-1 items-baseline gap-1 truncate px-3">
                <span className="font-bold">{W.parts[p.part]}</span>
                {p.from === null || p.to === null ? null : (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {W.partHours(hourWord(p.from), hourWord(p.to))}
                  </span>
                )}
              </p>
            ))}
          </div>
          <KanbanBoard className="flex flex-col gap-0 divide-y">
            {days.map((day) => {
              // Yesterday sits on top as one line, so what is left from it is not lost (T193).
              if (day < today && days.includes(today) && !unfolded.has(day)) {
                return (
                  <FoldedDay
                    key={day}
                    day={day}
                    today={today}
                    orders={facts.byDay.get(day) ?? []}
                    onShow={() => toggle(day)}
                  />
                );
              }
              const closed = isClosedDay(rules, day);
              const count = (facts.byDay.get(day) ?? []).length;
              return (
                <section
                  key={day}
                  data-slot="calendar-day-row"
                  data-day={day}
                  aria-label={dayLong(day)}
                  className={cn(
                    'flex transition-opacity duration-base',
                    day < today && 'bg-muted/30',
                    picked === day && 'bg-primary-soft/50',
                    activeOrder && closed && 'opacity-40',
                  )}
                >
                  <DayCell
                    day={day}
                    today={today}
                    count={count}
                    summary={dayLine(rules, facts, day, today, totalText)}
                    busy={dayBusy(rules, facts, day, busiest)}
                    onOpenDay={onOpenDay}
                    onWhatToMake={onWhatToMake}
                    onHide={day < today && days.includes(today) ? () => toggle(day) : undefined}
                  />
                  {parts.map(({ part }) => {
                    const id = cellId(day, part);
                    return (
                      <Cell
                        key={id}
                        id={id}
                        day={day}
                        part={part}
                        orders={cells[id] ?? []}
                        now={now}
                        // The Now mark sits in today's part that is running.
                        nowHere={day === today && partOf(clockOf(now)) === part}
                        // Book from an empty cell: today or later, a part that is open and not over.
                        bookable={
                          !closed &&
                          (day > today || (day === today && clockOf(now) < PART_ENDS[part])) &&
                          opensIn(rules, day, part)
                        }
                        closedWord={closed && count === 0 && part === parts[0]?.part}
                        open={unfolded.has(id)}
                        onToggle={() => toggle(id)}
                        dropping={target === id && origin !== id}
                        canDrag={online}
                        activeId={activeId}
                        onOpen={onOpen}
                        onSchedule={onSchedule}
                      />
                    );
                  })}
                </section>
              );
            })}
          </KanbanBoard>
        </div>
        <KanbanOverlay>
          {({ value }) => {
            const order = find(String(value));
            if (!order) return null;
            return (
              <div className="w-56 rotate-2 cursor-grabbing">
                <WeekOrderCard order={order} dragging />
              </div>
            );
          }}
        </KanbanOverlay>
      </Kanban>
    </div>
  );
}

/** One line for a day that is over: "Tue 22 · 4 orders done · ₱2,263", or how many are still open. */
function FoldedDay({
  day,
  today,
  orders,
  onShow,
}: {
  day: string;
  today: string;
  orders: readonly BoardOrder[];
  onShow: () => void;
}) {
  const left = orders.filter((o) => !isFinal(o.status)).length;
  const label = dayChipLabel(day, today);
  const total = useTotalText()(salesTotal(orders, new Date()));
  return (
    <div className="flex min-h-11 items-center gap-2.5 px-3 text-sm md:min-h-10">
      {left > 0 ? (
        <span className="size-2.5 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
      ) : (
        <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success-text" />
      )}
      <span className="min-w-0 truncate text-muted-foreground tabular-nums">
        {left > 0 ? W.foldedOpen(label, left, total) : W.foldedDone(label, orders.length, total)}
      </span>
      <Button
        type="button"
        variant="ghost"
        onClick={onShow}
        className="h-11 px-2 font-bold text-primary md:h-8"
      >
        {ordersWords.list.old.show}
      </Button>
    </div>
  );
}

function DayCell({
  day,
  today,
  count,
  summary,
  busy,
  onOpenDay,
  onWhatToMake,
  onHide,
}: {
  day: string;
  today: string;
  count: number;
  summary: string;
  busy: ReturnType<typeof dayBusy>;
  onOpenDay: (date: string) => void;
  onWhatToMake: (date: string) => void;
  // Yesterday, once it was opened with Show: folds it back to one line.
  onHide?: (() => void) | undefined;
}) {
  const chip = dayChipLabel(day, today);
  const long = dayLong(day);
  // "Today" and "Tomorrow" still say which day that is.
  const near = day >= today && chip !== long.split(' ').slice(0, 2).join(' ');
  return (
    <div className="flex w-42 shrink-0 flex-col items-start gap-1 p-1.5">
      <button
        type="button"
        onClick={() => onOpenDay(day)}
        aria-label={`${W.openDay(long)}, ${summary}`}
        className="flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-1.5 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex w-full min-w-0 items-baseline gap-1.5 text-sm">
          <span className={cn('font-bold', day === today && 'text-primary')}>{chip}</span>
          {near ? (
            <span className="truncate text-muted-foreground">
              {long.split(' ').slice(0, 2).join(' ')}
            </span>
          ) : null}
        </span>
        <span className="w-full text-xs text-muted-foreground tabular-nums">{summary}</span>
        {count > 0 ? <BusyBar {...busy} className="mt-1 w-14" /> : null}
      </button>
      {count > 0 && day >= today ? (
        <Button
          type="button"
          variant="ghost"
          aria-label={`${W.whatToMake}, ${long}`}
          onClick={() => onWhatToMake(day)}
          className="h-11 gap-1.5 px-1.5 font-semibold text-primary md:h-8"
        >
          <ClipboardListIcon aria-hidden="true" />
          {W.whatToMake}
        </Button>
      ) : null}
      {onHide ? (
        <Button
          type="button"
          variant="ghost"
          onClick={onHide}
          className="h-11 gap-1 px-1.5 font-semibold text-primary md:h-8"
        >
          {ordersWords.list.old.hide}
          <ChevronUpIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

function Cell({
  id,
  day,
  part,
  orders,
  now,
  nowHere,
  bookable,
  closedWord,
  open,
  onToggle,
  dropping,
  canDrag,
  activeId,
  onOpen,
  onSchedule,
}: {
  id: string;
  day: string;
  part: DayPart;
  orders: readonly BoardOrder[];
  now: Date;
  nowHere: boolean;
  bookable: boolean;
  closedWord: boolean;
  open: boolean;
  onToggle: () => void;
  dropping: boolean;
  canDrag: boolean;
  activeId: string | null;
  onOpen: (order: BoardOrder) => void;
  onSchedule: (date: string, part: DayPart) => void;
}) {
  const long = dayLong(day);
  const word = W.parts[part];
  // The card in hand always shows in the cell it is over, also past the fourth place.
  const shown = open ? orders : orders.filter((o, i) => i < CELL_MAX || o.id === activeId);
  const more = orders.length - shown.length;
  const folds = more > 0 || (open && orders.length > CELL_MAX);
  const minutes = clockOf(now);
  // Above the first order still ahead, or under the last one.
  const ahead = shown.findIndex((o) => clockOf(o.dueAt) >= minutes);
  const nowAt = nowHere ? (ahead === -1 ? shown.length : ahead) : -1;
  return (
    <KanbanColumn
      value={id}
      data-cell={id}
      aria-label={W.cellAria(long, word)}
      className={cn(
        'flex min-w-0 flex-1 flex-col border-l border-transparent border-l-border transition-colors duration-base',
        dropping && 'bg-primary-soft',
      )}
    >
      <KanbanColumnContent value={id} className="flex min-h-14 flex-1 flex-col gap-1.5 p-2">
        {shown.map((order, index) => {
          const fixed = !canReschedule(order);
          return (
            <React.Fragment key={order.id}>
              {index === nowAt ? <NowLine now={now} className="px-1" /> : null}
              <KanbanItem
                value={order.id}
                disabled={!canDrag || fixed}
                // A card that can't move stays readable; only dragging is off.
                className="opacity-100"
                // The card is its own button, so the drag wrapper is a group, not another button.
                role="group"
                aria-label={ordersWords.ticket.open(
                  orderNoLabel(order.orderNo),
                  order.customerName,
                )}
              >
                <KanbanItemHandle cursor={canDrag && !fixed}>
                  <WeekOrderCard order={order} onOpen={onOpen} />
                </KanbanItemHandle>
              </KanbanItem>
            </React.Fragment>
          );
        })}
        {nowAt === shown.length ? <NowLine now={now} className="px-1" /> : null}
        {closedWord ? (
          <p className="flex flex-1 items-center px-1 text-sm text-muted-foreground">{W.closed}</p>
        ) : null}
        {/* The last row of every part: more or less of its orders, and + to book one more (also when it
            already has customers). The + takes whatever room is left, so it is easy to hit. */}
        {folds || bookable ? (
          <div className="flex min-h-10 flex-1 items-stretch gap-1">
            {folds ? (
              <Button
                type="button"
                variant="ghost"
                aria-expanded={open}
                aria-label={
                  open
                    ? W.showLess
                    : part === 'lunch'
                      ? W.moreLunch(more)
                      : W.morePart(more, word.toLowerCase())
                }
                onClick={onToggle}
                className="h-11 min-w-0 flex-1 gap-1 px-2 text-sm font-semibold text-primary md:h-9"
              >
                <span className="truncate">{open ? W.showLess : W.moreShort(more)}</span>
                {open ? (
                  <ChevronUpIcon aria-hidden="true" />
                ) : (
                  <ChevronDownIcon aria-hidden="true" />
                )}
              </Button>
            ) : null}
            {bookable ? (
              <Button
                type="button"
                variant="ghost"
                aria-label={W.bookAria(long, word.toLowerCase())}
                title={W.bookAria(long, word.toLowerCase())}
                onClick={() => onSchedule(day, part)}
                className={cn(
                  'text-muted-foreground/60 hover:text-primary',
                  folds ? 'h-11 w-11 shrink-0 md:h-9' : 'h-auto min-h-10 flex-1',
                )}
              >
                <PlusIcon aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </KanbanColumnContent>
    </KanbanColumn>
  );
}

// ---------------------------------------------------------------- Phone: the week as one list

/**
 * The week on a phone (T86): the same 7 days as one list, a section per day. A day with nothing on it
 * shrinks to one line. No dragging here: tap an order and use Change in its panel.
 */
export function WeekList({
  kind,
  days,
  facts,
  rules,
  today,
  now,
  onOpen,
  onOpenDay,
  onWhatToMake,
}: Omit<WeekProps, 'slug' | 'online' | 'onChangeTime' | 'picked' | 'onSchedule'>) {
  const totalText = useTotalText();
  const busiest = busiestOf(facts, days);
  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => {
        const list = facts.byDay.get(day) ?? [];
        const long = dayLong(day);
        const isToday = day === today;
        if (list.length === 0) {
          return (
            <button
              key={day}
              type="button"
              data-slot="calendar-day-line"
              onClick={() => onOpenDay(day)}
              aria-label={`${W.openDay(long)}, ${daySummary(rules, facts, day, totalText)}`}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed px-3 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className={cn('font-semibold', isToday && 'text-primary')}>
                {dayChipLabel(day, today)}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {daySummary(rules, facts, day, totalText)}
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            </button>
          );
        }
        const groups = timeGroups(list, rules, facts);
        return (
          <section
            key={day}
            data-slot="calendar-day"
            aria-label={long}
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                aria-label={W.openDay(long)}
                className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className={cn('truncate text-base font-bold', isToday && 'text-primary')}>
                  {isToday ? `${dayChipLabel(day, today)} · ${long}` : long}
                </span>
                <span className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
                  {daySummary(rules, facts, day, totalText)}
                  <BusyLine {...dayBusy(rules, facts, day, busiest)} />
                </span>
              </button>
              <WhatToMakeButton compact onClick={() => onWhatToMake(day)} className="shrink-0" />
            </div>
            {isToday ? <NowLine now={now} /> : null}
            {groups.map((group) => (
              <div key={group.minutes} className="flex flex-col gap-1.5">
                {group.count ? (
                  <TimeLabel label={group.label} count={group.count} full={group.full} />
                ) : null}
                {group.orders.map((o) => (
                  <CalendarOrderRow
                    key={o.id}
                    order={o}
                    shopKind={kind}
                    now={now}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
