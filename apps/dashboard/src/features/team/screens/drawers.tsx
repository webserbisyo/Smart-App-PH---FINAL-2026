import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CalculatorIcon,
  CircleAlertIcon,
  CoinsIcon,
  LockOpenIcon,
  TrophyIcon,
  WalletIcon,
} from 'lucide-react';
import {
  drawerGap,
  errorWords,
  formatClock,
  formatPeso,
  leftOpen,
  manilaDate,
  settingsWords,
  teamDrawerWords,
  teamWords,
  type Drawer,
  type DrawersPage,
} from '@smartapp/core';
import { errorCodeOf, useDrawers } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { ActorFace, useActorName } from '@/app/activity/activity-row';
import { DrawerResult } from '@/app/drawers/drawer-result';
import { dayInText, dayText, whoseDrawer } from '@/app/drawers/drawer-text';
import { LookButton, useMayLook } from '@/app/drawers/look-button';
import { CARD } from '@/app/home/home-card';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageError } from '@/app/page-state';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead } from '@/app/shell/page-bar';
import { StartPage } from '@/app/start-page';
import { useSupport } from '@/app/support';
import { DrawerSheet } from '../drawer-sheet.js';
import { useDrawersSearch } from '../search.js';
import { useTeamTabs } from '../tabs.js';

const W = teamDrawerWords;
const START_ICONS = [CoinsIcon, WalletIcon, CalculatorIcon] as const;

/** Cash drawers (T232): what is open now, how often they match, and every closed one with who counted it. */
export function TeamDrawersScreen() {
  const waiting = (
    <Page>
      <DrawersSkeleton />
    </Page>
  );
  return (
    <ProOnly waiting={waiting}>
      <Drawers waiting={waiting} />
    </ProOnly>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={W.title} tabs={useTeamTabs()} tabsLabel={teamWords.title} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        {children}
      </main>
    </div>
  );
}

function Drawers({ waiting }: { waiting: React.ReactNode }) {
  const query = useDrawers({ enabled: true });
  const now = useNow(30_000);
  const helped = useSupport() !== null;
  const [search, setSearch] = useDrawersSearch();
  // Kept while the window slides away.
  const [last, setLast] = React.useState<string | null>(search.drawer ?? null);
  if (search.drawer && search.drawer !== last) setLast(search.drawer);

  if (query.isPending) return waiting;
  const first = query.data?.pages[0];
  if (!first)
    return (
      <Page>
        <PageError
          title={W.errorTitle}
          message={errorWords(errorCodeOf(query.error))}
          retryLabel={settingsWords.tryAgain}
          onRetry={() => void query.refetch()}
        />
      </Page>
    );
  const closed = (query.data?.pages ?? []).flatMap((p) => p.drawers);
  if (!first.open && closed.length === 0)
    return (
      <div className="flex min-h-full flex-col pb-24 md:pb-8">
        <StartHead />
        <StartPage
          className="px-4 pt-3 md:px-6"
          picture="drawers"
          page={W.tab}
          title={W.start.title}
          body={W.start.body}
          steps={W.start.steps}
          icons={START_ICONS}
          action={
            helped ? null : (
              <Button className="h-11 gap-1.5" nativeButton={false} render={<Link to="/drawer" />}>
                <LockOpenIcon aria-hidden="true" />
                {W.start.open}
              </Button>
            )
          }
        />
      </div>
    );
  // What waits for a talk is on top once, not twice.
  const waits = new Set(first.look.map((d) => d.id));
  const rest = closed.filter((d) => !waits.has(d.id));
  const row = (drawer: Drawer) => (
    <DrawerRow
      key={drawer.id}
      drawer={drawer}
      now={now}
      onOpen={() => setSearch({ drawer: drawer.id })}
    />
  );
  return (
    <Page>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        <OpenCard
          drawer={first.open}
          now={now}
          mayCount={!helped}
          onOpen={(id) => setSearch({ drawer: id })}
        />
        <ExactCard page={first} />
      </div>
      {first.loose.times > 0 ? (
        <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
          <span className="font-bold">{W.loose.title(formatPeso(first.loose.amount))}</span>{' '}
          {W.loose.line(first.loose.times)}
        </Notice>
      ) : null}
      {first.look.length > 0 ? (
        <List title={W.look} count={first.look.length}>
          {first.look.map(row)}
        </List>
      ) : null}
      {rest.length > 0 ? <List title={W.closed}>{rest.map(row)}</List> : null}
      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="h-11 self-center md:h-9"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {W.older}
        </Button>
      ) : null}
      <DrawerSheet
        id={last}
        open={search.drawer !== undefined}
        now={now}
        onClose={() => setSearch({ drawer: undefined })}
      />
    </Page>
  );
}

function StartHead() {
  return <PageHead title={W.title} tabs={useTeamTabs()} tabsLabel={teamWords.title} />;
}

function OpenCard({
  drawer,
  now,
  mayCount,
  onOpen,
}: {
  drawer: Drawer | null;
  now: Date;
  mayCount: boolean;
  onOpen: (id: string) => void;
}) {
  const nameOf = useActorName();
  if (!drawer)
    return (
      <section className={cn(CARD, 'justify-center rounded-2xl')}>
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <WalletIcon className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold">{W.none.title}</h2>
            <p className="text-sm text-muted-foreground">{W.none.body}</p>
          </div>
          {mayCount ? (
            <Button
              variant="outline"
              className="h-11 shrink-0 md:h-9"
              nativeButton={false}
              render={<Link to="/drawer" />}
            >
              {W.start.open}
            </Button>
          ) : null}
        </div>
      </section>
    );
  const today = manilaDate(drawer.openedAt) === manilaDate(now);
  const since = today
    ? formatClock(drawer.openedAt)
    : `${dayInText(drawer.openedAt, now)}, ${formatClock(drawer.openedAt)}`;
  return (
    <section className={cn(CARD, 'justify-center rounded-2xl p-0')}>
      <button
        type="button"
        className="flex items-center gap-3.5 rounded-2xl p-4 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onOpen(drawer.id)}
      >
        <ActorFace actor={drawer.by} className="size-16" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              'flex items-center gap-1.5 text-sm font-bold',
              leftOpen(drawer.openedAt, now) ? 'text-warning-text' : 'text-success-text',
            )}
          >
            <LockOpenIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{W.isOpen(whoseDrawer(nameOf(drawer.by)))}</span>
          </span>
          {drawer.shouldBe === null ? (
            <>
              <span className="text-sm font-semibold">{W.openSince(since)}</span>
              <span className="text-xs text-muted-foreground">{W.hiddenOpen}</span>
            </>
          ) : (
            <>
              <span className="text-2xl font-extrabold tabular-nums">
                {formatPeso(drawer.shouldBe)}
              </span>
              <span className="text-xs text-muted-foreground">{W.insideNow(since)}</span>
            </>
          )}
        </span>
      </button>
    </section>
  );
}

function ExactCard({ page }: { page: DrawersPage }) {
  const nameOf = useActorName();
  const { counted, exact } = page.lately;
  return (
    <section className={cn(CARD, 'justify-center rounded-2xl')}>
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-16 shrink-0 items-center justify-center rounded-full bg-highlight/20 text-warning-text"
        >
          <TrophyIcon className="size-7" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold">{W.exact.title}</h2>
          <p className="text-2xl font-extrabold tabular-nums">
            {counted === 0 ? W.exact.none : W.exact.of(exact, counted)}
          </p>
          <p className="text-xs text-muted-foreground">
            {page.streak
              ? W.exact.streak(nameOf(page.streak.by), page.streak.times)
              : W.exact.lately}
          </p>
        </div>
      </div>
    </section>
  );
}

function List({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <h2 id={id} className="flex items-center gap-2 px-3.5 pt-3 pb-1 text-base font-bold">
        {title}
        {count ? (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-extrabold text-warning-text tabular-nums">
            {count}
          </span>
        ) : null}
      </h2>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

/** One closed drawer: whose, when, what should be in it, what was, and the difference. A tap shows how it adds up. */
function DrawerRow({ drawer, now, onOpen }: { drawer: Drawer; now: Date; onOpen: () => void }) {
  const nameOf = useActorName();
  const mayLook = useMayLook();
  const whose = whoseDrawer(nameOf(drawer.by));
  const from = formatClock(drawer.openedAt);
  return (
    <li className="flex flex-wrap items-center transition-colors hover:bg-muted/50">
      <button
        type="button"
        onClick={onOpen}
        aria-label={W.openIt(whose)}
        className="flex min-w-full flex-1 items-center gap-3 px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:min-w-0"
      >
        <ActorFace actor={drawer.by} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold">{whose}</span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {dayText(drawer.openedAt, now)} ·{' '}
            {drawer.closedAt ? W.between(from, formatClock(drawer.closedAt)) : from}
          </span>
        </span>
        <span className="hidden flex-col items-end text-xs text-muted-foreground tabular-nums sm:flex">
          {drawer.shouldBe === null ? null : <span>{W.shouldBe(formatPeso(drawer.shouldBe))}</span>}
          {drawer.counted === null ? null : (
            <span className="font-semibold text-foreground">
              {W.countedLine(formatPeso(drawer.counted))}
            </span>
          )}
        </span>
        <DrawerResult gap={drawerGap(drawer)} />
      </button>
      {mayLook(drawer) ? (
        <LookButton drawer={drawer} className="mx-3.5 mb-3 flex-1 sm:mb-0 sm:ml-0 sm:flex-none" />
      ) : null}
    </li>
  );
}

function DrawersSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 md:gap-4">
      <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <div className="divide-y rounded-2xl border bg-card px-3.5 shadow-xs">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 py-3">
            <Skeleton className="size-11 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
