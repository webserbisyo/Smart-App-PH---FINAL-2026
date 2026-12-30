import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  BanknoteArrowDownIcon,
  BanknoteArrowUpIcon,
  CloudOffIcon,
  EyeOffIcon,
  FlameIcon,
  ListChecksIcon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  RefreshCwIcon,
  WifiOffIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  callName,
  closesForOthers,
  countTotal,
  drawerWords,
  errorWords,
  formatClock,
  formatPeso,
  leftOpen,
  manilaDate,
  offlineWords,
  ordersWords,
  type CashCount as Count,
  type MyDrawer,
} from '@smartapp/core';
import { errorCodeOf, useCountDrawer, useMyDrawer, useOpenDrawer } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { ActivityRow, ActorFace, useActorName } from '@/app/activity/activity-row';
import { CashCount } from '@/app/drawers/cash-count';
import { dayInText } from '@/app/drawers/drawer-text';
import { CARD } from '@/app/home/home-card';
import { holdLock } from '@/app/lock';
import { jobOf, useStaff } from '@/app/me';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { useOfflineSales } from '@/app/offline/offline-context';
import { PageEmpty, PageError } from '@/app/page-state';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead } from '@/app/shell/page-bar';
import { StaffFace, staffName } from '@/app/team/staff-face';
import { sinceText } from '@/app/team/when';
import { useOnlineStatus } from '@/app/use-online-status';
import { useOwnerFirstName } from '@/app/use-owner-name';
import { MyAvatar } from '@/app/owner-avatar';

import { MoveCash, type MoveKind } from './move-cash.js';
import { DrawerResultView, Facts, type Counted } from './result.js';

const W = drawerWords;
type OpenDrawer = NonNullable<MyDrawer['open']>;
// 'close': the end. 'over': somebody goes on with the same cash as their own drawer.
type Ending = 'close' | 'over';

/**
 * My drawer (T232): count the cash at the start, take cash out or put some in, and count again at the end. What should
 * be inside is never shown or sent here, so nobody can type the right number over a short drawer.
 */
export function DrawerScreen() {
  return (
    <ProOnly
      waiting={
        <Frame title={W.title}>
          <PageSkeleton />
        </Frame>
      }
    >
      <MyDrawerPage />
    </ProOnly>
  );
}

function Frame({
  title,
  wide = false,
  children,
}: {
  title: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const online = useOnlineStatus();
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={title} />
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col gap-4 px-4 pt-4 md:px-6',
          wide ? 'max-w-6xl lg:grid lg:grid-cols-2 lg:items-start lg:gap-5' : 'max-w-2xl',
        )}
      >
        {online ? null : (
          <Notice
            tone="warning"
            icon={<WifiOffIcon className="size-4" />}
            className={wide ? 'lg:col-span-2' : undefined}
          >
            {W.offline}
          </Notice>
        )}
        {children}
      </main>
    </div>
  );
}

function MyDrawerPage() {
  const query = useMyDrawer({ enabled: true });
  // The drawer as it was when the count began: once it is closed, the page still has to say how it went.
  const [ending, setEnding] = React.useState<{ how: Ending; drawer: OpenDrawer } | null>(null);
  const [counted, setCounted] = React.useState<Counted | null>(null);
  const data = query.data;
  if (!data) {
    return (
      <Frame title={W.title}>
        {query.isPending ? (
          <PageSkeleton />
        ) : (
          <PageError
            title={W.errorTitle}
            message={errorWords(errorCodeOf(query.error))}
            retryLabel={ordersWords.states.tryAgain}
            onRetry={() => void query.refetch()}
          />
        )}
      </Frame>
    );
  }
  if (counted)
    return (
      <Frame title={W.title}>
        <DrawerResultView counted={counted} today={data.today} onAgain={() => setCounted(null)} />
      </Frame>
    );
  if (ending)
    return (
      <End
        drawer={data.open?.id === ending.drawer.id ? data.open : ending.drawer}
        how={ending.how}
        onBack={() => setEnding(null)}
        onCounted={(result) => {
          setCounted(result);
          setEnding(null);
        }}
      />
    );
  const { open } = data;
  if (!open) return <Start />;
  return <Open data={data} drawer={open} onEnd={(how) => setEnding({ how, drawer: open })} />;
}

/** Their own face, large: a person of the team, or the owner who logged in with their email. */
function MyFace({ className }: { className?: string }) {
  const me = useStaff()?.person ?? null;
  const name = useOwnerFirstName();
  if (me) return <StaffFace person={me} size="xl" className={className} />;
  return <MyAvatar fallbackName={name ?? ''} className={cn('size-20', className)} />;
}

/** How to call them: their first name, or nothing for an owner whose login has none. */
function useMyName(): string | null {
  const me = useStaff()?.person ?? null;
  const owner = useOwnerFirstName();
  return me ? callName(staffName(me), []) : owner;
}

/** Nobody's drawer is open: count the cash that is in it now. */
function Start() {
  const name = useMyName();
  const online = useOnlineStatus();
  const open = useOpenDrawer();
  const saving = useAsyncAction();
  const [count, setCount] = React.useState<Count>({});
  const total = countTotal(count);
  // Counting coins takes longer than a tablet waits for a tap.
  React.useEffect(() => holdLock(), []);
  const start = () => {
    saving
      .run(() => open.mutateAsync({ opening: total }))
      .then(() => {
        notify({ title: W.opened, tone: 'success' });
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <Frame title={W.title}>
      <div className="flex items-center gap-3">
        <MyFace className="size-16" />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-extrabold">{name ? W.hello(name) : W.helloOwner}</h2>
          <p className="text-sm text-muted-foreground">{W.first}</p>
        </div>
      </div>
      <CashCount count={count} onChange={setCount} disabled={saving.busy} />
      <CountButton
        icon={LockOpenIcon}
        label={W.start(formatPeso(total))}
        empty={W.startEmpty}
        total={total}
        saving={saving}
        disabled={!online}
        onDone={start}
      />
    </Frame>
  );
}

/**
 * The one big button under a count. It stays in view once something is counted, on its own ground down to the edge, so
 * no tile shows through or under it; with nothing counted it waits below, with a quiet way for an empty box.
 */
function CountButton({
  icon: Icon,
  label,
  empty,
  total,
  saving,
  disabled,
  onDone,
}: {
  icon: LucideIcon;
  label: string;
  empty: string;
  total: number;
  saving: ReturnType<typeof useAsyncAction>;
  disabled: boolean;
  onDone: () => void;
}) {
  return (
    <div
      className={cn(
        'z-10 flex flex-col gap-2',
        total > 0 &&
          'sticky bottom-24 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-linear-to-t before:from-background before:to-transparent after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-background md:bottom-4 md:after:h-4',
      )}
    >
      <AsyncButton
        status={saving.status}
        busyLabel={W.saving}
        doneLabel={label}
        disabled={disabled || total === 0}
        className="h-14 w-full gap-2 text-base font-bold tabular-nums"
        onClick={onDone}
      >
        <Icon aria-hidden="true" />
        {total === 0 ? W.tapToCount : label}
      </AsyncButton>
      {total === 0 ? (
        <Button
          variant="ghost"
          className="h-11 self-center text-muted-foreground"
          disabled={disabled || saving.busy}
          onClick={onDone}
        >
          {empty}
        </Button>
      ) : null}
    </div>
  );
}

/** The count at the end. A wrong one asks once more, without saying how much or which way. */
function End({
  drawer,
  how,
  onBack,
  onCounted,
}: {
  drawer: OpenDrawer;
  how: Ending;
  onBack: () => void;
  onCounted: (counted: Counted) => void;
}) {
  const nameOf = useActorName();
  const myName = useMyName();
  const online = useOnlineStatus();
  const send = useCountDrawer();
  const saving = useAsyncAction();
  const [count, setCount] = React.useState<Count>({});
  const total = countTotal(count);
  const { again } = drawer;
  // Sales made without internet on this phone that the drawer does not know yet (T236).
  const offline = useOfflineSales();
  React.useEffect(() => holdLock(), []);
  // The second try starts with their eyes on the new line, not on the button they just tapped.
  const alert = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (again) alert.current?.scrollIntoView({ block: 'center' });
  }, [again]);
  const finish = () => {
    saving
      .run(() => send.mutateAsync({ id: drawer.id, counted: total, takeOver: how === 'over' }))
      .then((after) => {
        if (after.result === 'again') return;
        onCounted({
          id: drawer.id,
          exact: after.result === 'exact',
          streak: after.streak,
          whose: drawer.by,
          name: drawer.mine ? (myName ?? '') : nameOf(drawer.by),
          mine: drawer.mine,
          tookOver: how === 'over',
        });
      })
      .catch((err: unknown) => {
        notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
        // Somebody else closed it already, or it is not theirs to close.
        onBack();
      });
  };
  const amount = formatPeso(total);
  return (
    <Frame title={how === 'over' ? W.takeOver : W.close.title}>
      <div className="flex items-start gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2 size-11 shrink-0"
          aria-label={W.back}
          disabled={saving.busy}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        {again ? (
          <div
            ref={alert}
            role="alert"
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 flex flex-1 items-start gap-3 rounded-2xl bg-warning-soft p-3.5 text-warning-text"
          >
            <RefreshCwIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div className="text-sm">
              <h2 className="text-base font-extrabold">{W.again.title}</h2>
              <p>{W.again.line}</p>
            </div>
          </div>
        ) : (
          <div className="min-w-0 pt-1.5">
            <h2 className="text-xl font-extrabold">
              {drawer.mine
                ? W.countAll
                : W.takeOverTitle(drawer.by.kind === 'owner' ? W.theOwner : nameOf(drawer.by))}
            </h2>
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <EyeOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {how === 'over' ? W.takeOverLine : W.hidden}
            </p>
          </div>
        )}
      </div>
      {offline.unsent > 0 ? (
        <Notice
          tone="warning"
          icon={<CloudOffIcon className="size-4" />}
          action={
            <Button variant="outline" className="h-11 md:h-9" onClick={offline.openList}>
              {offlineWords.home.open}
            </Button>
          }
        >
          {W.unsent(offline.unsent)}
        </Notice>
      ) : null}
      <CashCount count={count} onChange={setCount} disabled={saving.busy} />
      <CountButton
        icon={how === 'over' ? ArrowLeftRightIcon : LockIcon}
        label={again ? W.sure(amount) : (how === 'over' ? W.takeWith : W.closeWith)(amount)}
        empty={again ? W.sure(amount) : W.closeEmpty}
        total={total}
        saving={saving}
        disabled={!online}
        onDone={finish}
      />
    </Frame>
  );
}

/** While a drawer is open: whose it is, how the day goes, and the few things to do with the cash. */
function Open({
  data,
  drawer,
  onEnd,
}: {
  data: MyDrawer;
  drawer: OpenDrawer;
  onEnd: (how: Ending) => void;
}) {
  const now = useNow(30_000);
  const online = useOnlineStatus();
  const nameOf = useActorName();
  const name = useMyName();
  const job = jobOf(useStaff());
  // Cash out or in: a new key each time, so the window opens empty, and the kind stays while it slides away.
  const [move, setMove] = React.useState<{ key: number; kind: MoveKind; open: boolean }>({
    key: 0,
    kind: 'out',
    open: false,
  });
  const openMove = (kind: MoveKind) => setMove((m) => ({ key: m.key + 1, kind, open: true }));
  const { mine } = drawer;
  const today = manilaDate(drawer.openedAt) === manilaDate(now);
  const since = today
    ? formatClock(drawer.openedAt)
    : `${dayInText(drawer.openedAt, now)}, ${formatClock(drawer.openedAt)}`;
  return (
    <Frame title={W.title} wide>
      <div className="flex flex-col gap-4">
        <section className={cn(CARD, 'gap-4 rounded-2xl')}>
          <div className="flex items-center gap-3.5">
            {mine ? <MyFace /> : <ActorFace actor={drawer.by} className="size-20" />}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-extrabold">
                {mine ? (name ? W.hi(name) : W.hiOwner) : W.others(nameOf(drawer.by))}
              </h2>
              <p
                className={cn(
                  'flex items-center gap-1.5 text-sm font-semibold',
                  leftOpen(drawer.openedAt, now) ? 'text-warning-text' : 'text-success-text',
                )}
              >
                <LockOpenIcon aria-hidden="true" className="size-4 shrink-0" />
                {W.openSince(since)}
              </p>
              {mine && data.streak > 1 ? (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <FlameIcon aria-hidden="true" className="size-4 shrink-0 text-highlight" />
                  {W.inARow(data.streak)}
                </p>
              ) : null}
            </div>
          </div>
          {mine ? (
            <Facts today={data.today} />
          ) : (
            <p className="text-sm text-muted-foreground">{W.othersLine}</p>
          )}
          <Button
            nativeButton={false}
            render={<Link to="/orders/new" />}
            className="h-13 gap-2 text-base font-bold"
          >
            <PlusIcon aria-hidden="true" />
            {W.newOrder}
          </Button>
          {mine ? null : (
            <Button
              variant="outline"
              className="h-13 gap-2 text-base font-bold"
              disabled={!online}
              onClick={() => onEnd('over')}
            >
              <ArrowLeftRightIcon aria-hidden="true" />
              {W.takeOver}
            </Button>
          )}
        </section>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <ActionTile
            icon={BanknoteArrowUpIcon}
            tone="bg-warning-soft text-warning-text"
            title={W.out.title}
            line={W.out.line}
            disabled={!online}
            onClick={() => openMove('out')}
          />
          <ActionTile
            icon={BanknoteArrowDownIcon}
            tone="bg-success-soft text-success-text"
            title={W.in.title}
            line={W.in.line}
            disabled={!online}
            onClick={() => openMove('in')}
          />
          {mine || closesForOthers(job) ? (
            <ActionTile
              icon={LockIcon}
              tone="bg-muted text-foreground"
              title={mine ? W.close.title : W.closeFor}
              line={mine ? W.close.line : W.closeForLine}
              disabled={!online}
              onClick={() => onEnd('close')}
              className="sm:col-span-2 lg:col-span-1 xl:col-span-2"
            />
          ) : null}
        </div>
      </div>
      <section aria-labelledby="mine-title" className={cn(CARD, 'gap-1 rounded-2xl px-0')}>
        <h2 id="mine-title" className="flex items-center gap-2 px-4 text-base font-bold">
          <ListChecksIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          {W.today}
        </h2>
        {data.lines.length === 0 ? (
          <PageEmpty
            className="py-6 md:py-8"
            icon={<ListChecksIcon />}
            description={W.nothingYet}
          />
        ) : (
          <ul className="divide-y">
            {data.lines.map((line) => (
              <ActivityRow key={line.id} line={line} when={sinceText(line.at, now)} face={false} />
            ))}
          </ul>
        )}
      </section>
      <MoveCash
        key={move.key}
        drawer={drawer}
        kind={move.kind}
        open={move.open}
        onClose={() => setMove((m) => ({ ...m, open: false }))}
      />
    </Frame>
  );
}

function ActionTile({
  icon: Icon,
  tone,
  title,
  line,
  disabled,
  onClick,
  className,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  line: string;
  disabled: boolean;
  onClick: () => void;
  className?: string | undefined;
}) {
  return (
    <Button
      variant="outline"
      className={cn(
        'h-auto justify-start gap-3.5 rounded-2xl bg-card p-4 text-left whitespace-normal',
        className,
      )}
      disabled={disabled}
      onClick={onClick}
    >
      <span
        aria-hidden="true"
        className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', tone)}
      >
        <Icon className="size-6" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-base font-bold">{title}</span>
        <span className="text-sm font-normal text-muted-foreground">{line}</span>
      </span>
    </Button>
  );
}

function PageSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <div className="flex items-center gap-3.5">
        <Skeleton className="size-20 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-13 rounded-lg" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
      </div>
    </div>
  );
}
