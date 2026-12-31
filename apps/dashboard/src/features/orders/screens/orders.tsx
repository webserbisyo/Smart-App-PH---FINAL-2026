import * as React from 'react';
import {
  FilterXIcon,
  HistoryIcon,
  ReceiptTextIcon,
  Share2Icon,
  WifiOffIcon,
  XIcon,
} from 'lucide-react';
import type { BoardOrder, OrderType } from '@smartapp/core';
import {
  ORDER_TYPES,
  boardColumn,
  errorWords,
  manilaDate,
  parseFindInput,
  needsProofCheck,
  ordersWords,
  payWindowOver,
  words,
  soldFor,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOpenOrders,
  useOrdersByDate,
  useOrderSearch,
  useStorefront,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useFreshIds } from '@/app/orders/order-motion';
import { useNow } from '@/app/orders/use-now';
import { useStepChange } from '@/app/orders/use-step-change';
import { PageEmpty, PageError } from '@/app/page-state';
import { paidTo, placeNameOf } from '@/app/pay-place';
import { useMediaQuery } from '@/app/use-media-query';
import { useNoOrdersYet } from '@/app/use-no-orders-yet';
import { useOnlineStatus } from '@/app/use-online-status';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/use-nav-items';
import { groupByStage } from '../board-columns.js';
import { Board } from '../board.js';
import { CalendarSkeleton } from '../calendar-skeleton.js';
import { matchesFilter } from '../list-groups.js';
import { ListSkeleton, ListView } from '../list-view.js';
import { OrderPanel, type PanelTab } from '../order-panel.js';
import { OrdersToolbar } from '../orders-toolbar.js';
import {
  ORDER_VIEWS,
  PHONE_STAGES,
  useOrdersSearch,
  useSetOrdersSearch,
  type OrderView,
} from '../search.js';
import { OrdersStart } from '../orders-start.js';
import { TypeCards, type TypeTotals } from '../type-cards.js';

// The Event Calendar (and date-fns) loads only when Bookings opens.
const BookingsView = React.lazy(() => import('../bookings-view.js'));

/**
 * Orders v2 (decision T54): one page with a Board (live stages) and a List (any day), type cards on top
 * and the order panel over either view. Everything that changes the view lives in the address.
 */
export function OrdersScreen() {
  const shop = useShop();
  const search = useOrdersSearch();
  const setSearch = useSetOrdersSearch();
  const query = search.q ?? '';
  const isPhone = useFormFactor() === 'phone';
  // Room for the List and an order side by side (T193).
  const wide = useMediaQuery('(min-width: 1280px)');
  const isOnline = useOnlineStatus();
  const now = useNow(30_000);
  const today = manilaDate(now);

  const open = useOpenOrders(shop.slug, query || undefined);
  const todays = useOrdersByDate(shop.slug, today);
  const storefront = useStorefront(shop.slug);

  // Every open order, whatever the address filters by (T191), for the ring on a new card. The chime itself
  // listens in the shell, on every page (T192).
  const everyOpen = useOpenOrders(shop.slug);

  // Unpaid orders whose pay window ran out leave the board right away (D10), before the server says so.
  const live = React.useMemo(
    () => (open.data ?? []).filter((o) => !payWindowOver(o, now)),
    [open.data, now],
  );

  const sf = storefront.data?.storefront;
  // Bookings (T83) only for shops that take orders more than a day ahead.
  const takesBookings = (sf?.daysAhead ?? 1) > 1;
  const views: readonly OrderView[] = takesBookings ? ORDER_VIEWS : ['board', 'list'];
  const view = search.view && views.includes(search.view) ? search.view : 'board';
  // A Board search also looks through every day (T126), so done and cancelled orders are found too.
  const anyDay = useOrderSearch(shop.slug, view === 'board' ? query : '');
  const types: readonly OrderType[] = sf?.orderTypes ?? ORDER_TYPES;
  const delivers = types.includes('delivery');

  // The cards count what is on today's Board (T95); later bookings show as "+N booked".
  const totals = React.useMemo(() => {
    const out: Record<OrderType, TypeTotals> = {
      walk_in: { count: 0, total: 0, booked: 0 },
      pickup: { count: 0, total: 0, booked: 0 },
      delivery: { count: 0, total: 0, booked: 0 },
    };
    for (const o of live) {
      if (boardColumn(o, now) === 'scheduled') {
        out[o.type].booked += 1;
        continue;
      }
      out[o.type].count += 1;
      out[o.type].total += soldFor(o);
    }
    return out;
  }, [live, now]);
  const toCheck = React.useMemo(() => live.filter(needsProofCheck).length, [live]);

  const filter = search.filter === 'to_check' && toCheck === 0 ? undefined : search.filter;
  // Paid to one place (T84), from Home's money rows. An account the shop removed shows nothing to filter.
  const accounts = React.useMemo(() => sf?.payments ?? [], [sf]);
  const payName = search.pay ? placeNameOf(search.pay, accounts) : null;
  const pay = payName ? search.pay : undefined;
  const matchesPay = React.useCallback(
    (o: BoardOrder) => !pay || paidTo(o, pay, accounts),
    [pay, accounts],
  );
  const matchesShown = React.useCallback(
    (o: BoardOrder) => matchesFilter(o, filter) && matchesPay(o),
    [filter, matchesPay],
  );
  const shown = React.useMemo(() => live.filter(matchesShown), [live, matchesShown]);
  // Looking for certain orders: the ones booked for later must show too, or the Board looks empty (T199).
  const showBooked = filter === 'to_check' || query.trim() !== '' || pay !== undefined;

  // Matches the Board doesn't show: finished, cancelled or from earlier days (T126).
  const pastCount = React.useMemo(() => {
    if (!query.trim()) return 0;
    const onBoard = new Set(shown.map((o) => o.id));
    return (anyDay.data ?? []).filter((o) => !onBoard.has(o.id) && matchesShown(o)).length;
  }, [query, shown, anyDay.data, matchesShown]);
  const showPast = React.useCallback(
    () =>
      setSearch({
        view: 'list',
        day: undefined,
        from: undefined,
        to: undefined,
        status: undefined,
      }),
    [setSearch],
  );

  const laterCount = React.useMemo(
    () =>
      showBooked
        ? 0
        : shown.filter((o) => boardColumn(o, now) === 'scheduled' && manilaDate(o.dueAt) === today)
            .length,
    [shown, now, today, showBooked],
  );

  const done = React.useMemo(() => {
    // Finished today, whatever day it was for (T257).
    const list = (todays.data ?? []).filter(
      (o) => o.status === 'completed' && manilaDate(o.lastStepAt) === today && matchesShown(o),
    );
    return { count: list.length, total: list.reduce((sum, o) => sum + soldFor(o), 0) };
  }, [todays.data, matchesShown, today]);

  // The phone list starts on the first stage with work in it, unless the owner picked one.
  const phoneStage = React.useMemo(() => {
    if (search.stage) return search.stage;
    const cols = groupByStage(shown, now, showBooked);
    return PHONE_STAGES.find((s) => cols[s].length > 0) ?? 'new';
  }, [search.stage, shown, now, showBooked]);

  const arriving = React.useMemo(
    () => (everyOpen.data ?? []).filter((o) => !payWindowOver(o, now)),
    [everyOpen.data, now],
  );
  const fresh = useFreshIds(
    React.useMemo(() => arriving.map((o) => o.id), [arriving]),
    everyOpen.isSuccess,
  );
  const step = useStepChange({ slug: shop.slug, kind: shop.kind });

  // Tab title shows the open count: "(5) Orders · Kanto Smash Burgers".
  const openCount = arriving.length;
  React.useEffect(() => {
    const prefix = openCount > 0 ? `(${openCount}) ` : '';
    document.title = `${prefix}${words.screens.orders.title} · ${shop.name}`;
  }, [openCount, shop.name]);

  // The panel opens at once from what the board or list already has; the detail fills in behind it.
  // The tapped card only stands in until the detail loads (a Done order leaves the board, and its old
  // copy would show it as New again).
  const [clicked, setClicked] = React.useState<BoardOrder | undefined>(undefined);
  const seed = live.find((o) => o.id === search.order);
  const placeholder = clicked && clicked.id === search.order ? clicked : undefined;

  const openOrder = React.useCallback(
    (order: BoardOrder) => {
      setClicked(order);
      // The payment photo is on the order itself (T193), so every order opens on the same page.
      setSearch({ order: order.id, tab: undefined });
    },
    [setSearch],
  );
  // A receipt QR pasted into search or typed by a handheld scanner opens that order (T151). Any day, so a
  // receipt from yesterday is found too; nothing opens when the link matches no order of this shop.
  const scanned = parseFindInput(query)?.kind === 'receipt' ? query : '';
  const scannedFind = useOrderSearch(shop.slug, scanned);
  React.useEffect(() => {
    const fresh = scanned && !scannedFind.isPlaceholderData;
    const hit = fresh && scannedFind.data?.length === 1 ? scannedFind.data[0] : undefined;
    // The panel loads the order itself, so only the address changes here.
    if (hit) setSearch({ q: undefined, order: hit.id, tab: undefined }, { replace: true });
  }, [scanned, scannedFind.data, scannedFind.isPlaceholderData, setSearch]);

  // An order dropped on a day where its time isn't open: its panel opens on Change time, on that day.
  const [timeRequest, setTimeRequest] = React.useState<{ orderId: string; day: string } | null>(
    null,
  );
  const openChangeTime = React.useCallback(
    (order: BoardOrder, day: string) => {
      setClicked(order);
      setTimeRequest({ orderId: order.id, day });
      setSearch({ order: order.id, tab: undefined });
    },
    [setSearch],
  );
  const closeOrder = React.useCallback(() => {
    setTimeRequest(null);
    setSearch({ order: undefined, tab: undefined }, { replace: true });
  }, [setSearch]);

  const handleShare = async () => {
    const url = storefrontUrl(shop.slug);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shop.name, url });
        return;
      } catch {
        // Closed or not allowed: copy instead.
      }
    }
    if (await copyText(url)) notify({ title: words.share.copied, tone: 'success' });
  };

  const hasFilters = filter !== undefined || query !== '' || pay !== undefined;
  const clearFilters = () =>
    setSearch({ filter: undefined, q: undefined, pay: undefined }, { replace: true });

  // Before the first order the Board and the List say what they are for; the calendar keeps its days.
  const noneToday = open.isSuccess && live.length === 0 && done.count === 0;
  const noOrdersYet = useNoOrdersYet(noneToday && !hasFilters);
  let boardBody: React.ReactNode;
  if (open.isPending) {
    boardBody = <BoardSkeleton isPhone={isPhone} />;
  } else if (open.isError) {
    boardBody = (
      <PageError
        title={ordersWords.states.errorBoard}
        message={errorWords(errorCodeOf(open.error))}
        retryLabel={ordersWords.states.tryAgain}
        onRetry={() => void open.refetch()}
      />
    );
  } else if (shown.length === 0 && hasFilters) {
    boardBody =
      pastCount > 0 ? (
        <PageEmpty
          icon={<HistoryIcon className="size-8 text-muted-foreground" />}
          title={ordersWords.states.noOpenMatches}
          description={ordersWords.states.pastMatches(pastCount)}
          action={
            <Button variant="outline" onClick={showPast} className="h-11 md:h-9">
              {ordersWords.states.showPast}
            </Button>
          }
        />
      ) : (
        <PageEmpty
          icon={<FilterXIcon className="size-8 text-muted-foreground" />}
          title={ordersWords.states.noMatches}
          action={
            <Button variant="outline" onClick={clearFilters} className="h-11 md:h-9">
              {ordersWords.states.clearFilters}
            </Button>
          }
        />
      );
  } else if (noneToday && noOrdersYet === null) {
    boardBody = <BoardSkeleton isPhone={isPhone} />;
  } else if (noneToday && noOrdersYet) {
    boardBody = <OrdersStart onShare={() => void handleShare()} />;
  } else if (noneToday) {
    boardBody = (
      <PageEmpty
        icon={<ReceiptTextIcon className="size-8 text-muted-foreground" />}
        title={ordersWords.states.emptyTodayTitle}
        description={ordersWords.states.emptyBoard}
        action={
          <Button
            variant="outline"
            onClick={() => void handleShare()}
            className="h-11 gap-1.5 md:h-9"
          >
            <Share2Icon aria-hidden="true" />
            {ordersWords.states.shareMyShop}
          </Button>
        }
      />
    );
  } else {
    boardBody = (
      <>
        {pastCount > 0 ? (
          <Notice
            tone="info"
            icon={<HistoryIcon className="size-4" />}
            className="mb-3"
            action={
              <Button variant="outline" onClick={showPast} className="h-11 md:h-8">
                {ordersWords.states.showPast}
              </Button>
            }
          >
            <span>{ordersWords.states.pastMatches(pastCount)}</span>
          </Notice>
        ) : null}
        <Board
          orders={shown}
          now={now}
          kind={shop.kind}
          delivers={delivers}
          isPhone={isPhone}
          disabled={!isOnline}
          fresh={fresh}
          laterCount={laterCount}
          showBooked={showBooked}
          done={done}
          phoneStage={phoneStage}
          onPhoneStageChange={(stage) => setSearch({ stage }, { replace: true })}
          onOpen={openOrder}
          onAdvance={step.advance}
          onPayAndComplete={step.payAndComplete}
          onShowLater={() => setSearch({ view: 'list', day: 'today', status: 'new' })}
          onShowDone={() => setSearch({ view: 'list', day: 'today', status: 'done' })}
        />
      </>
    );
  }

  const tab: PanelTab = search.tab ?? 'order';
  const panel = {
    slug: shop.slug,
    kind: shop.kind,
    shopName: shop.name,
    timeRequest,
    tab,
    onTabChange: (next: PanelTab) =>
      setSearch({ tab: next === 'chat' ? 'chat' : undefined }, { replace: true }),
    onClose: closeOrder,
  };
  // The List on a wide laptop keeps an order open beside it (T193), so the page itself stays put and the
  // two sides scroll on their own.
  const docked = view === 'list' && wide;

  return (
    <div className={cn('flex flex-col', docked ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <OrdersToolbar slug={shop.slug} view={view} views={views} />

      <div className="flex flex-col gap-3 px-4 pt-3 empty:hidden md:px-6 md:pt-2">
        {!isOnline ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            <span>{ordersWords.states.offlineNotice}</span>
          </Notice>
        ) : null}

        {/* The List and the laptop Calendar have the type filter in their own bar (T193). */}
        {view === 'list' || (view === 'bookings' && !isPhone) ? null : (
          <TypeCards
            types={types}
            totals={totals}
            toCheck={toCheck}
            value={filter}
            onChange={(next) => setSearch({ filter: next }, { replace: true })}
            onShowBooked={() =>
              setSearch(
                takesBookings
                  ? { view: 'bookings', order: undefined }
                  : { view: 'list', day: 'upcoming', from: undefined, to: undefined },
              )
            }
          />
        )}

        {payName || query ? (
          <div className="flex flex-wrap gap-2">
            {query ? (
              <ShownChip
                label={ordersWords.states.showing(query)}
                clearLabel={ordersWords.states.showingClear(query)}
                onClear={() => setSearch({ q: undefined }, { replace: true })}
              />
            ) : null}
            {payName ? (
              <ShownChip
                label={ordersWords.states.paidTo(payName)}
                clearLabel={ordersWords.states.paidToClear(payName)}
                onClear={() => setSearch({ pay: undefined }, { replace: true })}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <main
        className={cn(
          'flex-1 px-4 pt-3 md:px-6 md:pt-4',
          docked && 'flex min-h-0 flex-col md:pt-3 md:pb-4',
        )}
      >
        {view === 'bookings' && sf ? (
          <React.Suspense fallback={<CalendarSkeleton />}>
            <BookingsView
              slug={shop.slug}
              today={today}
              now={now}
              kind={shop.kind}
              rules={sf}
              online={isOnline}
              types={types}
              filter={search.filter}
              onFilterChange={(next) => setSearch({ filter: next }, { replace: true })}
              matches={matchesPay}
              view={search.cal}
              date={search.calDay}
              onNavigate={(place, options) =>
                setSearch(
                  {
                    ...(place.view ? { cal: place.view } : {}),
                    ...(place.date ? { calDay: place.date } : {}),
                  },
                  options,
                )
              }
              onOpen={openOrder}
              onChangeTime={openChangeTime}
            />
          </React.Suspense>
        ) : view === 'list' && noOrdersYet === null ? (
          <ListSkeleton />
        ) : view === 'list' && noOrdersYet ? (
          <OrdersStart onShare={() => void handleShare()} />
        ) : view === 'list' ? (
          <ListView
            slug={shop.slug}
            kind={shop.kind}
            now={now}
            query={query}
            types={types}
            filter={search.filter}
            onFilterChange={(next) => setSearch({ filter: next }, { replace: true })}
            matches={matchesPay}
            online={isOnline}
            onFinish={step.finishAll}
            onOpen={openOrder}
            onAdvance={step.advance}
            onPayAndComplete={step.payAndComplete}
            onClearFilters={hasFilters ? clearFilters : undefined}
            dock={
              docked
                ? (shown) => (
                    <OrderPanel
                      {...panel}
                      docked
                      auto={shown.auto}
                      orderId={shown.id}
                      seed={live.find((o) => o.id === shown.id)}
                      placeholder={shown.order}
                    />
                  )
                : null
            }
          />
        ) : (
          boardBody
        )}
      </main>

      {docked ? null : (
        <OrderPanel {...panel} orderId={search.order} seed={seed} placeholder={placeholder} />
      )}
    </div>
  );
}

/** What the address narrows the page to, with a tap to show everything again. */
function ShownChip({
  label,
  clearLabel,
  onClear,
}: {
  label: string;
  clearLabel: string;
  onClear: () => void;
}) {
  return (
    <Button
      variant="secondary"
      aria-label={clearLabel}
      onClick={onClear}
      className="h-11 max-w-full gap-1.5 rounded-full md:h-8"
    >
      <span className="truncate">{label}</span>
      <XIcon aria-hidden="true" />
    </Button>
  );
}

function BoardSkeleton({ isPhone }: { isPhone: boolean }) {
  if (isPhone) {
    return (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <div className="flex gap-1.5">
          <Skeleton className="h-10 w-24 rounded-full" />
          <Skeleton className="h-10 w-28 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }
  return (
    <div className="flex gap-3" aria-hidden="true">
      {[0, 1, 2, 3].map((col) => (
        <div
          key={col}
          className="flex w-72 shrink-0 flex-col gap-3 rounded-xl border border-border/60 p-3 lg:w-auto lg:flex-1"
        >
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
