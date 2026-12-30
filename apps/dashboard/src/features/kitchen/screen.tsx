import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRightIcon,
  CheckCheckIcon,
  ClockIcon,
  LockIcon,
  PackageXIcon,
  Volume2Icon,
  WifiOffIcon,
  XIcon,
} from 'lucide-react';
import {
  boardLists,
  boardNames,
  boardNews,
  boardWords,
  doorWords,
  errorWords,
  formatClock,
  formatWallClock,
  ordersWords,
  toMake,
  type KitchenBoard,
  type KitchenTicket as Ticket,
} from '@smartapp/core';
import {
  errorCodeOf,
  useBoardStep,
  useBoardUndo,
  useKitchenBoard,
  useLineMade,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { closeToast, notify } from '@smartapp/ui/compositions/notify';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { SoldOutSheet } from '@/app/catalog/sold-out-sheet';
import { useCan, useStaff } from '@/app/me';
import { OrderSoundContext } from '@/app/orders/order-sound';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { SoundButton } from '@/app/orders/sound-button';
import { useChime } from '@/app/orders/use-order-sound';
import { PageError } from '@/app/page-state';
import { shellSessionExpired } from '@/app/shell-session';
import { useLock } from '@/app/shell/use-lock';
import { useShop } from '@/app/shop';
import { JOB_ICONS } from '@/app/team/job-look';
import { StaffFace } from '@/app/team/staff-face';
import { useMediaQuery } from '@/app/use-media-query';
import { usePageTitle } from '@/app/use-page-title';
import { packColumns } from './columns.js';
import { MakeRail } from './make-rail.js';
import { KitchenTicket, type TicketActions } from './ticket.js';
import { useAwake } from './use-awake.js';
import { useBoardClock } from './use-board-clock.js';
import { useQuiet } from './use-quiet.js';

type Show = 'todo' | 'ready' | 'later';

const W = boardWords;
// A tablet nobody touched goes back to what there is to make.
const BACK_TO_TODO_MS = 60_000;
// One lost answer is nothing; after this long, new orders may be missing.
const OLD_MS = 20_000;
// After a step the next ticket moves into its place: a second tap there would start or finish the wrong order.
const SETTLE_MS = 500;
// How long Undo shows. The API takes a step back for 10 seconds; a wrong Start is seen at once, and on a phone the
// message sits on the last ticket.
const UNDO_MS = { preparing: 5_000, ready: 9_000 } as const;
const FAILED_MS = 6_000;

/**
 * The kitchen (food) or packing (retail) screen (T228): nothing but what to make, the one due first on top. No
 * prices, no phone numbers, no menus. It fills the tablet and works with wet hands: every target is big.
 */
export function KitchenScreen({ teamDevice }: { teamDevice: boolean }) {
  const { kind } = useShop();
  usePageTitle(boardNames[kind].screen);
  const query = useKitchenBoard();
  const board = query.data;
  const now = useBoardClock(board?.at);
  const [show, setShow] = useShown();
  const [seen, setSeen] = React.useState<ReadonlySet<string>>(new Set());
  const [ranOut, setRanOut] = React.useState(false);
  const lists = React.useMemo(
    () => boardLists(board?.tickets ?? [], now, seen),
    [board?.tickets, now, seen],
  );
  const news = React.useMemo(() => (board ? boardNews(lists.todo) : undefined), [board, lists]);
  const sound = useChime(news, { kind: 'loud', on: true });
  const quiet = useQuiet(sound.soundEnabled);
  const { actions, settling, closeMessage } = useTicketActions((ticket) =>
    setSeen((was) => new Set(was).add(ticket.id)),
  );
  useAwake();

  const code = query.isError ? errorCodeOf(query.error) : null;
  // The owner gave this person another job: ask who is here again, which opens the page of the new one.
  const moved = code === 'not_allowed';
  React.useEffect(() => {
    if (moved) shellSessionExpired();
  }, [moved]);

  const list = lists[show];
  const counts = show === 'todo' ? toMake(lists.todo) : [];
  const old = board && code && now.getTime() - Date.parse(board.at) > OLD_MS ? board.at : null;

  return (
    <OrderSoundContext value={sound}>
      <div className="flex min-h-0 flex-1 flex-col">
        <Head
          now={now}
          today={board?.today}
          teamDevice={teamDevice}
          onRanOut={() => {
            // It would cover the corner of the sheet.
            closeMessage();
            setRanOut(true);
          }}
        />
        {old ? <Offline since={old} /> : null}

        {!board && !query.isPending ? (
          <main className="flex flex-1 flex-col justify-center">
            <PageError
              title={W.errorTitle}
              message={errorWords(errorCodeOf(query.error))}
              retryLabel={W.tryAgain}
              onRetry={() => void query.refetch()}
            />
          </main>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {counts.length > 0 ? <MakeRail counts={counts} kind={kind} /> : null}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-3 px-3 pt-3 md:px-5">
                <ChoiceChips<Show>
                  label={W.show}
                  look="segments"
                  value={show}
                  onChange={setShow}
                  className="max-w-lg"
                  itemClassName="h-12 px-1.5 sm:px-3 md:h-11"
                  choices={[
                    { value: 'todo', label: <Tab name={W.kind[kind].todo} n={lists.open} /> },
                    { value: 'ready', label: <Tab name={W.ready} n={lists.ready.length} /> },
                    { value: 'later', label: <Tab name={W.later} n={lists.later.length} /> },
                  ]}
                />
                {lists.late > 0 ? (
                  <span className="rounded-full bg-destructive px-3 py-1 text-sm font-bold whitespace-nowrap text-destructive-foreground max-sm:hidden">
                    {W.late(lists.late)}
                  </span>
                ) : null}
              </div>
              {/* On a phone messages show at the bottom: the last ticket can always go above them. */}
              <ScrollHint
                className={cn('p-3 max-md:pb-24 md:p-5 md:pt-3', settling && 'pointer-events-none')}
              >
                {query.isPending ? (
                  <Waiting />
                ) : list.length === 0 ? (
                  <Clear show={show} />
                ) : (
                  <Tickets list={list} now={now} actions={actions} early={show === 'later'} />
                )}
              </ScrollHint>
            </main>
          </div>
        )}
      </div>
      {/* On top of the page, not in it: it goes away while a finger is down, and what is under the finger must not
          move, or that tap is lost. */}
      {quiet && !old ? (
        <p
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex justify-center px-4 pb-safe"
        >
          <span className="flex items-center gap-2.5 rounded-full border border-warning bg-warning-soft px-5 py-3 font-extrabold text-warning-text shadow-lg">
            <Volume2Icon aria-hidden="true" className="size-5 shrink-0" />
            {W.quiet}
          </span>
        </p>
      ) : null}
      <SoldOutSheet open={ranOut} onOpenChange={setRanOut} />
    </OrderSoundContext>
  );
}

/** Which list shows; back to the first one when nobody touched the tablet for a minute. */
function useShown(): [Show, (show: Show) => void] {
  const [show, setShow] = React.useState<Show>('todo');
  React.useEffect(() => {
    if (show === 'todo') return;
    let timer = 0;
    const again = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShow('todo'), BACK_TO_TODO_MS);
    };
    again();
    const passive = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', again, passive);
    window.addEventListener('scroll', again, passive);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', again, passive);
      window.removeEventListener('scroll', again, passive);
    };
  }, [show]);
  return [show, setShow];
}

/** A tick, a step with Undo, and OK on a cancelled ticket. */
function useTicketActions(onSeen: TicketActions['onSeen']): {
  actions: TicketActions;
  settling: boolean;
  closeMessage: () => void;
} {
  const { mutate: tick } = useLineMade();
  const { mutateAsync: step } = useBoardStep();
  const undo = useBoardUndo();
  const toast = React.useRef<string | null>(null);
  const [settling, setSettling] = React.useState(false);
  const closeMessage = () => {
    if (toast.current) closeToast(toast.current);
    toast.current = null;
  };
  const failed = (error: unknown) => {
    const code = errorCodeOf(error);
    notify({
      title:
        code === 'recall_expired'
          ? ordersWords.recall.expired
          : code === 'invalid_transition' || code === 'not_paid' || code === 'not_found'
            ? W.gone
            : errorWords(code),
      tone: 'error',
      // Nobody closes messages on a wall tablet.
      durationMs: FAILED_MS,
    });
  };
  const actions: TicketActions = {
    onSeen,
    onLine: (line, made) => tick({ lineId: line.id, made }, { onError: failed }),
    onStep: async (ticket, to) => {
      try {
        await step({ orderId: ticket.id, to });
      } catch (error) {
        failed(error);
        throw error;
      }
      setSettling(true);
      window.setTimeout(() => setSettling(false), SETTLE_MS);
      const no = orderNoLabel(ticket.orderNo);
      // Only the last one can be taken back from here, so only one shows.
      closeMessage();
      toast.current = notify({
        title: to === 'ready' ? W.isReady(no) : W.started(no),
        tone: to === 'ready' ? 'success' : 'info',
        durationMs: UNDO_MS[to],
        // Ticking what was added after Ready moved nothing, so there is nothing to take back.
        ...(ticket.status === 'ready'
          ? {}
          : {
              action: {
                label: W.undo,
                onClick: () => void undo({ orderId: ticket.id }).catch(failed),
              },
            }),
      });
    },
  };
  return { actions, settling, closeMessage };
}

function Head({
  now,
  today,
  teamDevice,
  onRanOut,
}: {
  now: Date;
  today: KitchenBoard['today'] | undefined;
  teamDevice: boolean;
  onRanOut: () => void;
}) {
  const { kind } = useShop();
  const staff = useStaff();
  const lock = useLock();
  const hasOrders = useCan('orders:view');
  const TitleIcon = JOB_ICONS[kind].kitchen;
  const cook = staff?.person.role === 'kitchen' ? staff.person : null;
  const own = staff?.device.kind === 'own';
  return (
    <header className="shrink-0 border-b bg-card pt-safe">
      <div className="flex items-center gap-2 px-3 py-2.5 md:gap-3 md:px-5">
        {/* A kitchen login has nowhere else to go. */}
        {hasOrders ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={W.close}
            nativeButton={false}
            render={<Link to="/orders" />}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
        <h1 className="flex items-center gap-2 text-xl font-extrabold">
          <TitleIcon aria-hidden="true" className="size-6" />
          <span className="max-sm:sr-only">{boardNames[kind].short}</span>
        </h1>
        {today && today.orders > 0 ? (
          <p className="ml-1 hidden items-center gap-2 rounded-full bg-muted py-1 pr-3.5 pl-1 text-sm lg:flex">
            {cook ? (
              <StaffFace person={cook} size="sm" badge={false} />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full bg-success-soft text-success-text"
              >
                <CheckCheckIcon className="size-4" strokeWidth={2.5} />
              </span>
            )}
            <span className="font-extrabold tabular-nums">{today.orders}</span>
            <span className="text-muted-foreground">
              {W.kind[kind].made}
              {today.minutes === null ? null : ` · ${W.minutesEach(today.minutes)}`}
            </span>
          </p>
        ) : null}
        <span className="flex-1" />
        <time className="mr-1 flex items-center gap-1.5 text-lg font-extrabold whitespace-nowrap tabular-nums max-sm:hidden">
          <ClockIcon aria-hidden="true" className="size-5 text-muted-foreground" />
          {formatWallClock(now)}
        </time>
        <SoundButton className="size-12 pointer-coarse:size-12" />
        <Button variant="outline" className="h-12 gap-2 font-bold" onClick={onRanOut}>
          <PackageXIcon aria-hidden="true" />
          {W.soldOut}
        </Button>
        {staff || teamDevice ? (
          <Button
            variant="outline"
            className="h-12 gap-2 px-2 font-bold sm:px-3"
            onClick={() => lock()}
          >
            {cook ? (
              <StaffFace person={cook} size="sm" badge={false} />
            ) : own ? (
              <LockIcon aria-hidden="true" />
            ) : (
              <ArrowLeftRightIcon aria-hidden="true" />
            )}
            <span className="max-sm:sr-only">{own ? doorWords.lock : W.switch}</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}

function Tab({ name, n }: { name: string; n: number }) {
  return (
    <span className="truncate">
      {name} <span className="font-extrabold tabular-nums">{n}</span>
    </span>
  );
}

/** Nothing new arrives: said above everything, in red, until an answer comes again. */
function Offline({ since }: { since: string }) {
  return (
    <p
      role="status"
      className="flex shrink-0 items-center gap-3 bg-destructive-soft px-4 py-2.5 text-sm text-destructive-text md:px-5"
    >
      <WifiOffIcon aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0">
        <span className="font-extrabold">{W.offline}</span>
        <span className="font-medium"> · {W.offlineLine(formatClock(since))}</span>
      </span>
    </p>
  );
}

function Tickets({
  list,
  now,
  actions,
  early,
}: {
  list: readonly Ticket[];
  now: Date;
  actions: TicketActions;
  early: boolean;
}) {
  const { kind } = useShop();
  const two = useMediaQuery('(min-width: 40rem)');
  const three = useMediaQuery('(min-width: 64rem)');
  const four = useMediaQuery('(min-width: 96rem)');
  const columns = packColumns(list, four ? 4 : three ? 3 : two ? 2 : 1);
  return (
    <div className="flex items-start gap-4">
      {columns.map((tickets, c) => (
        <ul key={c} className="flex min-w-0 flex-1 flex-col gap-4">
          {tickets.map((ticket) => (
            <li key={ticket.id} className={cn('min-w-0', staggerIn(c))}>
              <KitchenTicket
                ticket={ticket}
                kind={kind}
                now={now}
                actions={actions}
                early={early}
              />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** Read from across the kitchen, so big. */
function Clear({ show }: { show: Show }) {
  const { kind } = useShop();
  const line = { todo: W.clearLine, ready: W.readyLine, later: W.laterLine }[show];
  return (
    <div className="flex min-h-120 flex-col items-center justify-center gap-4 p-6 text-center">
      <span
        aria-hidden="true"
        className={cn(
          'flex size-28 items-center justify-center rounded-full',
          show === 'todo' ? 'bg-success-soft text-success-text' : 'bg-muted text-muted-foreground',
        )}
      >
        {show === 'later' ? (
          <ClockIcon className="size-14" />
        ) : (
          <CheckCheckIcon className="size-14" />
        )}
      </span>
      <div className="flex max-w-md flex-col gap-1">
        <h2 className="text-3xl font-extrabold">
          {show === 'todo' ? W.kind[kind].clear : W.nothingHere}
        </h2>
        <p className="text-lg text-muted-foreground">{line}</p>
      </div>
    </div>
  );
}

function Waiting() {
  return (
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-80 rounded-2xl" />
      ))}
    </div>
  );
}
