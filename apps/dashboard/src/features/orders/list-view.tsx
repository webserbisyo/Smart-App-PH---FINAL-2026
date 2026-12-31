import * as React from 'react';
import {
  CalendarDaysIcon,
  ChevronDownIcon,
  HistoryIcon,
  ListFilterIcon,
  ListIcon,
  ReceiptTextIcon,
  TimerOffIcon,
  XCircleIcon,
} from 'lucide-react';
import type { BoardOrder, OrderStage, OrderType, PeriodDates, ShopKind } from '@smartapp/core';
import {
  addDays,
  errorWords,
  manilaDate,
  needsProofCheck,
  ordersWords,
  salesTotal,
  words,
  soldFor,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOpenOrders,
  useOrderSearch,
  useOrdersInRange,
  useScheduledOrders,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { useTotalText } from '@/app/me';
import { dayLong } from '@/app/orders/calendar-days';
import { StageIcon } from '@/app/orders/stage-icon';
import { STAGE_LOOK, stageLabel } from '@/app/orders/stage';
import type { StepHandlers } from '@/app/orders/step-button';
import { PageEmpty, PageError } from '@/app/page-state';
import { PeriodPicker, rangeDays, rangeText, type PeriodPick } from '@/app/period-picker';
import { monthStart } from './calendar-facts.js';
import {
  countTypes,
  groupOrders,
  isOver,
  listDay,
  listStatus,
  matchesFilter,
  readDays,
  type DayGroup,
} from './list-groups.js';
import { OrderRow, PhoneOrderRow } from './list-row.js';
import { OldOrders } from './old-orders.js';
import {
  LIST_PERIODS,
  LIST_SORTS,
  LIST_STATUSES,
  useOrdersSearch,
  useSetOrdersSearch,
  type ListPeriod,
  type ListSort,
  type ListStatus,
  type OrderFilter,
  type OrdersSearch,
} from './search.js';
import { TypePills } from './type-cards.js';

const L = ordersWords.list;
// How far ahead "Upcoming" and picked dates reach; booking rules allow at most 60 days.
const AHEAD_DAYS = 60;
// How far back picked dates reach, and the longest stretch at a time (T95).
const BACK_DAYS = 365;
export const LIST_MAX_DAYS = 92;
// Rows on screen before "Show more" (T193: one long list instead of pages).
const PAGE_SIZE = 50;
const LAST_DAY = '9999-12-31';

const PICKS: readonly PeriodPick<ListPeriod>[] = LIST_PERIODS.map((id) => ({
  id,
  label: L.picks[id],
}));

function statusWord(status: ListStatus, kind: ShopKind): string {
  if (status === 'cancelled') return L.cancelled;
  if (status === 'expired') return L.expired;
  return stageLabel(status, kind);
}

/** The days a quick pick covers; null for a single day or picked dates. */
function periodDays(period: ListPeriod, today: string): PeriodDates {
  switch (period) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday':
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case 'month':
      return { from: monthStart(today, 0), to: today };
    case 'lastMonth':
      return { from: monthStart(today, -1), to: addDays(monthStart(today, 0), -1) };
    case 'upcoming':
      return { from: addDays(today, 1), to: addDays(today, AHEAD_DAYS) };
  }
}

/** The List's days from the address (T95): a quick pick, one day, or picked dates (at most 92 days). */
export function listPeriod(
  search: Pick<OrdersSearch, 'day' | 'from' | 'to'>,
  today: string,
): { pick: ListPeriod | null; dates: PeriodDates } {
  const earliest = addDays(today, -BACK_DAYS);
  const latest = addDays(today, AHEAD_DAYS);
  if (search.from && search.to) {
    const from = clamp(search.from < search.to ? search.from : search.to, earliest, latest);
    let to = clamp(search.from < search.to ? search.to : search.from, earliest, latest);
    if (rangeDays({ from, to }) > LIST_MAX_DAYS) to = addDays(from, LIST_MAX_DAYS - 1);
    return { pick: matchPick({ from, to }, today), dates: { from, to } };
  }
  const day = search.day ?? 'today';
  const quick = LIST_PERIODS.find((p) => p === day);
  if (quick) return { pick: quick, dates: periodDays(quick, today) };
  const one = clamp(day, earliest, latest);
  return { pick: one === today ? 'today' : null, dates: { from: one, to: one } };
}

function matchPick(dates: PeriodDates, today: string): ListPeriod | null {
  return (
    LIST_PERIODS.find((p) => {
      const d = periodDays(p, today);
      return d.from === dates.from && d.to === dates.to;
    }) ?? null
  );
}

function clamp(date: string, first: string, last: string): string {
  return date < first ? first : date > last ? last : date;
}

const STATUS_LOOK: Record<'cancelled' | 'expired' | 'all', { soft: string; text: string }> = {
  cancelled: { soft: 'bg-destructive/10', text: 'text-destructive' },
  expired: { soft: 'bg-muted', text: 'text-muted-foreground' },
  all: { soft: 'bg-accent', text: 'text-primary' },
};

function isStage(status: ListStatus | 'all'): status is OrderStage {
  return status !== 'all' && status !== 'cancelled' && status !== 'expired';
}

/** A status chip's icon in its soft circle (decision E2): the stage icon, or Cancelled, Expired, All. */
function ChipIcon({ status, kind }: { status: ListStatus | 'all'; kind: ShopKind }) {
  const look = isStage(status) ? STAGE_LOOK[status] : STATUS_LOOK[status];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full md:size-5',
        look.soft,
        look.text,
      )}
    >
      {isStage(status) ? (
        <StageIcon stage={status} kind={kind} className="size-3.5 md:size-3" />
      ) : status === 'cancelled' ? (
        <XCircleIcon className="size-3.5 md:size-3" />
      ) : status === 'expired' ? (
        <TimerOffIcon className="size-3.5 md:size-3" />
      ) : (
        <ListIcon className="size-3.5 md:size-3" />
      )}
    </span>
  );
}

/** What the order beside the list shows, and whether the owner picked it. */
export interface DockedOrder {
  id: string | undefined;
  order: BoardOrder | undefined;
  // Shown because it is next, not because the owner opened it: it does not count as seen.
  auto: boolean;
}

export interface ListViewProps extends StepHandlers {
  slug: string;
  kind: ShopKind;
  now: Date;
  query: string;
  types: readonly OrderType[];
  filter: OrderFilter | undefined;
  onFilterChange: (filter: OrderFilter | undefined) => void;
  // Everything the address narrows the page to, except the type filter (its pills count the rest).
  matches: (order: BoardOrder) => boolean;
  online: boolean;
  onFinish: (orders: readonly BoardOrder[]) => Promise<void>;
  onClearFilters: (() => void) | undefined;
  // A wide laptop shows the order beside the list (T193); null opens it over the page.
  dock: ((shown: DockedOrder) => React.ReactNode) | null;
}

/**
 * The List (D8, T95, T193): orders by the day they are due. Today opens with what is left from earlier
 * days, then today's open orders by time with the next step on each row, today's done ones folded, and
 * what is booked for tomorrow. Other periods read the same way. A wide laptop keeps an order open beside it.
 */
export function ListView({
  slug,
  kind,
  now,
  query,
  types,
  filter,
  onFilterChange,
  matches,
  online,
  onFinish,
  onClearFilters,
  dock,
  onOpen,
  onAdvance,
  onPayAndComplete,
}: ListViewProps) {
  const search = useOrdersSearch();
  const setSearch = useSetOrdersSearch();
  const totalText = useTotalText();
  const isPhone = useFormFactor() === 'phone';
  const today = manilaDate(now);
  // A search with no dates picked looks through every day (T126): done and cancelled orders too.
  const anyDay = query.trim() !== '' && !search.day && !search.from && !search.to;
  // Photos to check are work whatever day the order is for, so this filter reads every open order.
  const checking = filter === 'to_check';
  const everyDay = anyDay || checking;
  const period = listPeriod(search, today);
  const pick = everyDay ? null : period.pick;
  const { from, to } = readDays(pick, period.dates, today);
  const status = search.status;
  const sort: ListSort = search.sort ?? 'time';

  const reachesToday = !everyDay && from <= today && to >= today;
  const open = useOpenOrders(slug, query || undefined);
  const due = useScheduledOrders(slug, everyDay ? '' : from, everyDay ? '' : to);
  // Cancelled and expired orders are not on the Calendar's list; they show on the day they were made.
  const madeTo = to < today ? to : today;
  const wantsMade = !everyDay && from <= today;
  const made = useOrdersInRange(
    slug,
    wantsMade ? from : '',
    wantsMade ? madeTo : '',
    query || undefined,
  );
  const found = useOrderSearch(slug, anyDay ? query : '');
  const needed = anyDay ? [found] : checking ? [open] : wantsMade ? [due, made] : [due];
  const pending = needed.some((q) => q.isPending);
  const failed = needed.find((q) => q.isError);

  const all = React.useMemo(() => {
    // The Board's copy wins: a step the owner just made shows there first.
    const live = new Map((open.data ?? []).map((o) => [o.id, o]));
    const out = new Map<string, BoardOrder>();
    const add = (o: BoardOrder) => {
      if (!out.has(o.id) && matches(o)) out.set(o.id, live.get(o.id) ?? o);
    };
    if (anyDay) {
      for (const o of found.data ?? []) add(o);
      return [...out.values()];
    }
    if (checking) {
      for (const o of open.data ?? []) add(o);
      return [...out.values()];
    }
    const q = query.trim().toLowerCase();
    for (const o of due.data?.orders ?? []) {
      // The Calendar's list has no server search; match the name or the number here.
      if (
        !q ||
        o.customerName.toLowerCase().includes(q) ||
        String(o.orderNo).includes(q.replace(/^#?0*/, ''))
      )
        add(o);
    }
    if (reachesToday) for (const o of open.data ?? []) if (manilaDate(o.dueAt) < from) add(o);
    if (wantsMade) {
      for (const o of made.data ?? []) {
        const s = listStatus(o, now);
        // Done ones come too: one finished today for an earlier day is not on today's Calendar (T257).
        if (s === 'cancelled' || s === 'expired' || o.status === 'completed') add(o);
      }
    }
    return [...out.values()];
  }, [
    anyDay,
    checking,
    reachesToday,
    wantsMade,
    open.data,
    due.data,
    made.data,
    found.data,
    query,
    matches,
    from,
    now,
  ]);

  // The pills count what is open today; for any other days, every order the list has.
  const counted =
    pick === 'today' || checking
      ? (checking ? (open.data ?? []).filter(matches) : all).filter(
          (o) => listDay(o, now) === today && !isOver(o, now),
        )
      : all;
  const toCheck = React.useMemo(
    () => (open.data ?? []).filter((o) => needsProofCheck(o) && matches(o)).length,
    [open.data, matches],
  );

  const typed = React.useMemo(() => all.filter((o) => matchesFilter(o, filter)), [all, filter]);
  const statusCounts = React.useMemo(() => {
    const out = new Map<ListStatus, number>();
    for (const o of typed) {
      const s = listStatus(o, now);
      out.set(s, (out.get(s) ?? 0) + 1);
    }
    return out;
  }, [typed, now]);
  const rows = React.useMemo(
    () => (status ? typed.filter((o) => listStatus(o, now) === status) : typed),
    [typed, status, now],
  );
  const groups = groupOrders(rows, {
    now,
    from: checking ? today : from,
    to: checking ? LAST_DAY : to,
    sort,
    anyDay,
    keepDay: pick === 'today' && status === undefined ? today : undefined,
  });

  const label = everyDay
    ? L.allDays
    : period.pick
      ? L.picks[period.pick]
      : rangeText(period.dates, L.period.range);
  const listKey = `${label}|${status ?? ''}|${filter ?? ''}`;

  // Which folded parts are open: the earlier days' rows, and a day's finished orders.
  const [unfolded, setUnfolded] = React.useState<ReadonlySet<string>>(() => new Set());
  const [shown, setShown] = React.useState(PAGE_SIZE);
  const [shownFor, setShownFor] = React.useState(listKey);
  if (shownFor !== listKey) {
    setShownFor(listKey);
    setShown(PAGE_SIZE);
  }
  const toggle = (key: string) =>
    setUnfolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const oldOpen = unfolded.has('old') || status !== undefined;
  const folds = (g: DayGroup) =>
    g.day === today && g.open.length > 0 && g.over.length > 0 && status === undefined && !anyDay;
  const rowsOf = (g: DayGroup) =>
    folds(g) && !unfolded.has(g.day) ? g.open : [...g.open, ...g.over];

  // Beside the list an order is always open: the picked one, else the next to do. The next one stays put
  // while it is still open, so a new order coming in does not swap what the owner is reading.
  const flat = groups.days.flatMap(rowsOf);
  const next = flat.find((o) => manilaDate(o.dueAt) <= today) ?? flat[0];
  const [heldId, setHeldId] = React.useState<string | undefined>(undefined);
  const held = flat.find((o) => o.id === heldId && !isOver(o, now));
  const autoId = (held ?? next)?.id;
  if (autoId !== heldId) setHeldId(autoId);
  const openId = search.order ?? (dock ? autoId : undefined);

  let body: React.ReactNode;
  if (pending) {
    body = <ListSkeleton />;
  } else if (failed) {
    body = (
      <PageError
        title={ordersWords.states.errorList}
        message={errorWords(errorCodeOf(failed.error))}
        retryLabel={ordersWords.states.tryAgain}
        onRetry={() => void failed.refetch()}
      />
    );
  } else if (rows.length === 0) {
    const filtered = status !== undefined || filter !== undefined || onClearFilters !== undefined;
    body = (
      <PageEmpty
        icon={
          pick === 'upcoming' ? (
            <CalendarDaysIcon className="size-8 text-muted-foreground" />
          ) : (
            <HistoryIcon className="size-8 text-muted-foreground" />
          )
        }
        title={filtered ? ordersWords.states.noMatches : undefined}
        description={
          filtered ? undefined : pick === 'upcoming' ? L.emptyUpcoming : L.emptyDay(label)
        }
        action={
          filtered ? (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => {
                setSearch({ status: undefined, filter: undefined }, { replace: true });
                onClearFilters?.();
              }}
            >
              {ordersWords.states.clearFilters}
            </Button>
          ) : pick !== 'today' ? (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() =>
                setSearch({ day: undefined, from: undefined, to: undefined }, { replace: true })
              }
            >
              {L.showToday}
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    const renderRow = (order: BoardOrder) =>
      isPhone ? (
        <PhoneOrderRow key={order.id} order={order} kind={kind} now={now} onOpen={onOpen} />
      ) : (
        <OrderRow
          key={order.id}
          order={order}
          kind={kind}
          now={now}
          active={dock !== null && order.id === openId}
          disabled={!online}
          onOpen={onOpen}
          onAdvance={onAdvance}
          onPayAndComplete={onPayAndComplete}
        />
      );
    // Where each day's rows start in the long list, so "Show more" can stop part way through a day.
    const visible = groups.days.map((g, i) => {
      const before = groups.days.slice(0, i).reduce((n, d) => n + rowsOf(d).length, 0);
      return { group: g, list: rowsOf(g).slice(0, Math.max(0, shown - before)) };
    });
    body = (
      <div className="flex flex-col gap-3">
        {groups.old.length > 0 ? (
          <OldOrders
            orders={groups.old}
            open={oldOpen}
            onOpenChange={() => toggle('old')}
            onFinish={onFinish}
            disabled={!online}
          >
            <ul className="divide-y">{groups.old.map(renderRow)}</ul>
          </OldOrders>
        ) : null}
        {visible.map(({ group: g, list }) => {
          if (list.length === 0 && g.day !== today) return null;
          return (
            <DaySection
              key={g.day}
              group={g}
              today={today}
              folds={folds(g)}
              unfolded={unfolded.has(g.day)}
              onToggle={() => toggle(g.day)}
              now={now}
            >
              {list.map(renderRow)}
            </DaySection>
          );
        })}
        {flat.length > shown ? (
          <Button variant="outline" className="h-11" onClick={() => setShown((n) => n + PAGE_SIZE)}>
            {L.showMore(Math.min(PAGE_SIZE, flat.length - shown))}
          </Button>
        ) : null}
        <p className="pb-2 text-center text-sm text-muted-foreground tabular-nums">
          {L.footer(rows.length, totalText(salesTotal(rows, now)))}
        </p>
      </div>
    );
  }

  const controls = (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3">
      <TypePills
        types={types}
        counts={countTypes(counted)}
        toCheck={toCheck}
        value={filter}
        onChange={onFilterChange}
        all={isPhone ? undefined : counted.length}
      />
      <div className="flex shrink-0 gap-2">
        <PeriodPicker
          picks={PICKS}
          picked={pick}
          dates={period.dates}
          label={label}
          words={L.period}
          earliest={addDays(today, -BACK_DAYS)}
          latest={addDays(today, AHEAD_DAYS)}
          maxDays={LIST_MAX_DAYS}
          align={isPhone ? 'start' : 'end'}
          triggerClassName="flex-1 justify-start md:h-11 md:flex-none md:rounded-xl"
          onPick={(p) =>
            setSearch(
              {
                // While searching, Today is kept in the address so the search stays on today.
                day: p === 'today' && !query.trim() ? undefined : p,
                from: undefined,
                to: undefined,
                status: undefined,
                ...(checking ? { filter: undefined } : {}),
              },
              { replace: true },
            )
          }
          onRange={(picked) => {
            const quick = matchPick(picked, today);
            setSearch(
              {
                ...(quick || picked.from === picked.to
                  ? {
                      day: quick === 'today' && !query.trim() ? undefined : (quick ?? picked.from),
                      from: undefined,
                      to: undefined,
                    }
                  : { day: undefined, from: picked.from, to: picked.to }),
                status: undefined,
                ...(checking ? { filter: undefined } : {}),
              },
              { replace: true },
            );
          }}
        />
        <StatusMenu
          kind={kind}
          status={status}
          counts={statusCounts}
          total={typed.length}
          sort={sort}
          onStatus={(s) => setSearch({ status: s }, { replace: true })}
          onSort={(s) => setSearch({ sort: s === 'time' ? undefined : s }, { replace: true })}
        />
      </div>
    </div>
  );

  if (!dock) {
    return (
      <div className="flex flex-col gap-3">
        {controls}
        <div className="@container">{body}</div>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {controls}
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
          <ScrollHint>{body}</ScrollHint>
        </div>
        <aside
          aria-label={words.screens.orders.title}
          className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
        >
          {openId ? (
            dock({
              id: openId,
              order: flat.find((o) => o.id === openId) ?? groups.old.find((o) => o.id === openId),
              auto: search.order === undefined,
            })
          ) : pending ? null : (
            <div className="flex flex-1 items-center justify-center">
              <PageEmpty
                icon={<ReceiptTextIcon className="size-8 text-muted-foreground" />}
                title={L.pick}
                description={L.pickHint}
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- status and sorting

/** Status and sorting behind one button (T193); it names the picked status, and each one says its count. */
function StatusMenu({
  kind,
  status,
  counts,
  total,
  sort,
  onStatus,
  onSort,
}: {
  kind: ShopKind;
  status: ListStatus | undefined;
  counts: ReadonlyMap<ListStatus, number>;
  total: number;
  sort: ListSort;
  onStatus: (status: ListStatus | undefined) => void;
  onSort: (sort: ListSort) => void;
}) {
  const options: (ListStatus | 'all')[] = [
    'all',
    ...LIST_STATUSES.filter((s) => (counts.get(s) ?? 0) > 0 || s === status),
  ];
  const label = status ? statusWord(status, kind) : L.anyStatus;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={`${L.menuLabel}: ${label}`}
            className={cn(
              'h-11 flex-1 justify-start gap-2 bg-card px-3 font-semibold md:flex-none md:rounded-xl',
              (status || sort !== 'time') && 'border-primary text-primary dark:border-primary',
            )}
          >
            <ListFilterIcon aria-hidden="true" className="text-muted-foreground" />
            <span className="truncate">{label}</span>
            <ChevronDownIcon aria-hidden="true" className="ms-auto text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{L.statusLabel}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={status ?? 'all'}
            onValueChange={(value) => onStatus(LIST_STATUSES.find((s) => s === value))}
          >
            {options.map((s) => (
              <DropdownMenuRadioItem key={s} value={s} className="min-h-10 gap-2.5 font-medium">
                <ChipIcon status={s} kind={kind} />
                {s === 'all' ? L.all : statusWord(s, kind)}
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {s === 'all' ? total : (counts.get(s) ?? 0)}
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{L.sortLabel}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sort}
            onValueChange={(value) => onSort(LIST_SORTS.find((s) => s === value) ?? 'time')}
          >
            {LIST_SORTS.map((s) => (
              <DropdownMenuRadioItem key={s} value={s} className="min-h-10 font-medium">
                {L.sorts[s]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------------------------------------------------------- one day

/** "Today, Wed 23 Dec", "Tomorrow, Thu 24 Dec", "Yesterday, Tue 22 Dec", else "Fri 25 Dec". */
function dayHeading(day: string, today: string): string {
  const long = dayLong(day);
  if (day === today) return `${ordersWords.when.today}, ${long}`;
  if (day === addDays(today, 1)) return `${ordersWords.when.tomorrow}, ${long}`;
  if (day === addDays(today, -1)) return `${ordersWords.when.yesterday}, ${long}`;
  return long;
}

function sum(orders: readonly BoardOrder[]): number {
  return orders.reduce((n, o) => n + soldFor(o), 0);
}

function DaySection({
  group,
  today,
  now,
  folds,
  unfolded,
  onToggle,
  children,
}: {
  group: DayGroup;
  today: string;
  now: Date;
  // Today's finished orders fold under one button while there is still work above them.
  folds: boolean;
  unfolded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const totalText = useTotalText();
  const { day, open, over } = group;
  const all = [...open, ...over];
  const line =
    all.length === 0
      ? L.dayEmpty
      : day === today && open.length > 0
        ? L.dayOpen(open.length, totalText(sum(open)))
        : day > today
          ? L.dayBooked(all.length, totalText(sum(all)))
          : L.dayAll(all.length, totalText(salesTotal(all, now)));
  const done = over.every((o) => o.status === 'completed');
  return (
    <section
      data-slot="list-day"
      data-day={day}
      className="overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <div className="flex min-h-11 items-center gap-x-2.5 px-3 py-1 md:px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
          <h2 className="text-sm font-bold">{dayHeading(day, today)}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">{line}</p>
        </div>
        {folds ? (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={unfolded}
            onClick={onToggle}
            className="-mr-2 h-11 shrink-0 px-2 text-xs font-bold text-primary md:h-9"
          >
            {unfolded ? L.hideDone : done ? L.showDone(over.length) : L.showFinished(over.length)}
          </Button>
        ) : null}
      </div>
      {React.Children.count(children) > 0 ? (
        <ul className="divide-y border-t">{children}</ul>
      ) : null}
    </section>
  );
}

export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-96 w-full rounded-2xl" />
    </div>
  );
}
