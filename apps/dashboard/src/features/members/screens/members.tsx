import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  CirclePauseIcon,
  CircleCheckIcon,
  CircleOffIcon,
  FilterXIcon,
  PauseCircleIcon,
  QrCodeIcon,
  SendIcon,
  StampIcon,
  UserPlusIcon,
  UsersIcon,
  WifiOffIcon,
  XIcon,
} from 'lucide-react';
import {
  addMemberWords,
  CUSTOMER_FILTERS,
  errorWords,
  memberCodeFromLink,
  MEMBER_SORTS,
  newsWords,
  words,
  type CustomerFilter,
  type CustomerRow,
  type MemberSort,
} from '@smartapp/core';
import {
  errorCodeOf,
  useCustomerPages,
  useMembersOverview,
  useSetStampCardStatus,
  useStampCard,
  useStorefront,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@smartapp/ui/components/select';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import type { Point } from '@smartapp/ui/compositions/celebrate';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useCan } from '@/app/me';
import { PageHead } from '@/app/shell/page-bar';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { useShareShop } from '@/app/shell/share-shop';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/use-nav-items';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { useSearchText } from '@/app/use-search-text';
import { AddMemberSheet } from '../add-member-sheet.js';
import { MemberPanel } from '../member-panel.js';
import { groupCount, MemberGroups, NotJoinedCard, shownGroups } from '../member-groups.js';
import { MemberRows } from '../member-rows.js';
import { MembersStart, MilestoneNotice } from '../members-start.js';
import { RecentStampDialog } from '@/app/members/recent-stamp-dialog';
import { useMembersSearch, useSetMembersSearch } from '../search.js';
import { useMembersTabs } from '../tabs.js';
import { useCounterActions } from '@/app/members/use-counter-actions';
import { PrizePick, type PrizeAsk } from '@/app/members/prize-pick';
import { useMembersWords } from '@/app/members/use-members-words';

// Used once or twice in a shop's life, so it loads when it opens.
const AddListSheet = React.lazy(() =>
  import('../add-list-sheet.js').then((m) => ({ default: m.AddListSheet })),
);

const PAGE = 30;
// How long a scanned link must stay the same before it opens (T151).
const SCAN_SETTLE_MS = 300;
/**
 * Members (T57, T194): the list first. The groups with their numbers, one list with the search, the sort and
 * a stamp button on each row, and the member beside it on a wide laptop. The charts are on Insights. Group,
 * search, sort and the open member live in the address.
 */
export function MembersScreen() {
  const W = useMembersWords();
  const shop = useShop();
  const search = useMembersSearch();
  const setSearch = useSetMembersSearch();
  const isPhone = useFormFactor() === 'phone';
  const online = useOnlineStatus();
  const now = useNow(30_000);
  const tabs = useMembersTabs();
  const manage = useCan('members:manage');
  const wide = useMediaQuery('(min-width: 1280px)');
  const share = useShareShop();
  const [adding, setAdding] = React.useState(false);
  const [addingList, setAddingList] = React.useState(false);

  const filter: CustomerFilter = search.filter ?? 'all';
  const sort: MemberSort = search.sort ?? 'last_order';
  const q = search.q ?? '';
  // The box keeps its own letters and the address follows after a short pause (T158): tied straight to the
  // address, fast typing lost letters while each change waited.
  const commitQ = React.useCallback(
    (next: string) => setSearch({ q: next || undefined }, { replace: true }),
    [setSearch],
  );
  const [qText, setQText] = useSearchText(q, commitQ);
  const stamps = search.stamps ?? null;

  // A Member QR link pasted here or typed by a handheld scanner opens that member's card (T151). A
  // scanner types in a burst, so the link is read once it stops changing.
  const navigate = useNavigate();
  React.useEffect(() => {
    const code = memberCodeFromLink(q);
    if (!code) return;
    const timer = window.setTimeout(
      () => void navigate({ to: '/m/$code', params: { code }, replace: true }),
      SCAN_SETTLE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [q, navigate]);

  const overview = useMembersOverview();
  const cardQuery = useStampCard();
  const storefront = useStorefront(shop.slug);
  const pages = useCustomerPages({ filter, q, stamps, sort, limit: PAGE });
  const setStatus = useSetStampCardStatus();
  const counter = useCounterActions();

  const card = cardQuery.data;
  const view = overview.data;
  const status = view?.cardStatus ?? card?.status ?? 'on';
  const goal = view?.goal ?? card?.rule.stampsNeeded ?? 10;
  const smallCard = goal <= 5;
  const custom = !card?.points && card?.reward.kind === 'custom';
  // With points they say which prize they want first (T240).
  const [choosing, setChoosing] = React.useState<PrizeAsk | null>(null);
  const redeem = (member: PrizeAsk, prize: boolean) => {
    if (card?.points) setChoosing(member);
    else void counter.redeem(member, prize);
  };
  const rows = React.useMemo(() => pages.data?.pages.flatMap((p) => p.rows) ?? [], [pages.data]);
  const total = pages.data?.pages[0]?.total ?? 0;

  // The panel opens at once from the row the owner tapped; the full member fills in behind it.
  const [clicked, setClicked] = React.useState<CustomerRow | undefined>(undefined);
  const seed =
    rows.find((r) => r.id === search.member) ??
    view?.near.find((r) => r.id === search.member) ??
    (clicked && clicked.id === search.member ? clicked : undefined);
  const openRow = React.useCallback(
    (row: CustomerRow) => {
      setClicked(row);
      setSearch({ member: row.id });
    },
    [setSearch],
  );

  const turnOn = () => {
    setStatus
      .mutateAsync({ status: 'on' })
      .then(() => notify({ title: W.cardState.on, tone: 'success' }))
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };

  const pickGroup = (next: CustomerFilter) =>
    setSearch(
      { filter: next === 'all' ? undefined : next, stamps: undefined, q: undefined },
      { replace: true },
    );

  const clearFilters = () =>
    setSearch({ filter: undefined, q: undefined, stamps: undefined }, { replace: true });

  const statusChip =
    status === 'on' ? (
      <Badge variant="success-light" radius="full" className="gap-1">
        <CircleCheckIcon aria-hidden="true" />
        {W.cardState.on}
      </Badge>
    ) : status === 'paused' ? (
      <Badge variant="warning-light" radius="full" className="gap-1">
        <CirclePauseIcon aria-hidden="true" />
        {W.cardState.paused}
      </Badge>
    ) : (
      <Badge variant="secondary" radius="full" className="gap-1">
        <CircleOffIcon aria-hidden="true" />
        {W.cardState.off}
      </Badge>
    );

  // The first person stays open beside the list until the owner picks another (T194).
  const listed = !(view && view.members === 0 && filter !== 'guests' && !q);
  const docked = wide && listed && !overview.isError && !pages.isError;
  const openId = search.member ?? (docked ? rows[0]?.id : undefined);

  let body: React.ReactNode;
  if (overview.isPending || pages.isPending) {
    body = <ListSkeleton />;
  } else if (rows.length === 0) {
    body = (
      <PageEmpty
        icon={<FilterXIcon className="size-8 text-muted-foreground" />}
        title={q ? W.states.noMatch(q) : W.states.groupEmpty}
        description={q ? W.states.noMatchBody : W.states.groupEmptyBody}
        action={
          <Button variant="outline" className="h-11 md:h-9" onClick={clearFilters}>
            {W.states.showEveryone}
          </Button>
        }
      />
    );
  } else {
    body = (
      <>
        <MemberRows
          rows={rows}
          now={now}
          sort={sort}
          activeId={docked ? openId : undefined}
          onOpen={openRow}
          actions={{
            canStamp: online && status === 'on',
            canUse: online && status !== 'off',
            prize: custom,
            busyId: counter.busyId,
            onStamp: (row, origin) => void counter.stamp(row, false, origin),
            onRedeem: (row) => redeem(row, custom),
          }}
        />
        <div className="flex flex-col items-center gap-2 border-t py-3">
          {pages.hasNextPage ? (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              disabled={pages.isFetchingNextPage}
              onClick={() => void pages.fetchNextPage()}
            >
              {W.showMore}
            </Button>
          ) : null}
          <p className="text-sm text-muted-foreground tabular-nums">{W.people(total)}</p>
        </div>
      </>
    );
  }

  const searchField = (
    <SearchField
      value={qText}
      onChange={setQText}
      placeholder={W.search.placeholder}
      clearLabel={W.search.clear}
      ariaLabel={W.search.label}
      className="min-w-0 flex-1 md:h-10"
    />
  );
  const sortSelect = (
    <Select
      value={sort}
      onValueChange={(value) => {
        const next = MEMBER_SORTS.find((s) => s === value);
        setSearch({ sort: next === 'last_order' ? undefined : next }, { replace: true });
      }}
    >
      <SelectTrigger
        aria-label={W.sort.label}
        className={cn(
          'shrink-0 font-semibold',
          isPhone
            ? '-ml-2 border-0 bg-transparent px-2 text-sm shadow-none dark:bg-transparent data-size-default:h-11'
            : 'w-36 bg-card text-sm data-size-default:h-10',
        )}
      >
        <SelectValue>
          {(value: unknown) =>
            (isPhone ? W.sorted : W.sort)[MEMBER_SORTS.find((s) => s === value) ?? 'last_order']
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {MEMBER_SORTS.map((s) => (
          <SelectItem key={s} value={s} className="min-h-11 md:min-h-8">
            {W.sort[s]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  // Laptops: every group in one menu; the four an owner acts on are the cards above. Phones swipe them.
  const groupSelect = (
    <Select
      value={filter}
      onValueChange={(value) => pickGroup(CUSTOMER_FILTERS.find((f) => f === value) ?? 'all')}
    >
      <SelectTrigger
        aria-label={W.filtersLabel}
        className="w-48 shrink-0 bg-card text-sm font-semibold data-size-default:h-10"
      >
        <SelectValue>
          {(value: unknown) => W.filters[CUSTOMER_FILTERS.find((f) => f === value) ?? 'all']}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {shownGroups(view, filter).map((f) => (
          <SelectItem key={f} value={f} className="min-h-11 md:min-h-8">
            {W.filters[f]}
            {view ? (
              <span className="ml-auto text-muted-foreground tabular-nums">
                {groupCount(view, f)}
              </span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  // The picked group's rule, News for it (T106), and the stamp count picked on Insights.
  const groupLine =
    filter === 'all' && stamps === null ? null : (
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-muted/40 px-3.5 py-2 text-sm text-muted-foreground">
        <span className="min-w-0 flex-1">
          {filter === 'almost' ? W.rules.almost(smallCard) : W.rules[filter]}
        </span>
        {stamps !== null ? (
          <Button
            variant="outline"
            size="sm"
            className="h-11 gap-1 rounded-full md:h-8"
            onClick={() => setSearch({ stamps: undefined }, { replace: true })}
          >
            {card?.points ? W.chart.bar(stamps, goal) : W.stampsLabel(stamps, goal)}
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
        {manage &&
        filter !== 'all' &&
        filter !== 'guests' &&
        filter !== 'waiting' &&
        (view?.counts[filter] ?? 0) > 0 ? (
          <Button
            variant="outline"
            size="sm"
            className="h-11 gap-1 rounded-full md:h-8"
            nativeButton={false}
            render={<Link to="/members/news/new" search={{ audience: filter }} />}
          >
            <SendIcon aria-hidden="true" />
            {newsWords.entry.membersSend(view?.counts[filter] ?? 0)}
          </Button>
        ) : null}
      </div>
    );

  const list = (
    <section
      aria-label={words.screens.members.title}
      className={cn(
        'overflow-hidden rounded-2xl border bg-card shadow-xs',
        docked && 'flex min-h-0 flex-col',
      )}
    >
      {isPhone ? (
        <div className="px-3.5">{sortSelect}</div>
      ) : (
        <div className="flex shrink-0 gap-2.5 p-3">
          {searchField}
          {groupSelect}
          {sortSelect}
        </div>
      )}
      {groupLine}
      {docked ? (
        <div className="flex min-h-0 flex-col border-t">
          <ScrollHint>{body}</ScrollHint>
        </div>
      ) : (
        <div className="border-t">{body}</div>
      )}
    </section>
  );

  // A first day, a card that is off, or a failed load takes the place of the list.
  let instead: React.ReactNode = null;
  if (overview.isError || pages.isError) {
    instead = (
      <PageError
        title={W.states.errorTitle}
        message={errorWords(errorCodeOf(overview.error ?? pages.error))}
        retryLabel={W.states.tryAgain}
        onRetry={() => {
          void overview.refetch();
          void pages.refetch();
        }}
      />
    );
  } else if (view && view.members === 0 && view.guests === 0 && status === 'off') {
    instead = (
      <PageEmpty
        variant="box"
        icon={<StampIcon className="size-8 text-muted-foreground" />}
        title={manage ? W.states.offTitle : W.states.offTitleTeam}
        description={manage ? W.states.offBody : W.states.offBodyTeam}
        action={
          manage ? (
            <Button
              className="h-11 md:h-9"
              disabled={!online || setStatus.isPending}
              onClick={turnOn}
            >
              {W.states.turnOn}
            </Button>
          ) : undefined
        }
      />
    );
  } else if (!listed) {
    instead = (
      <MembersStart
        cardOn={status === 'on'}
        welcome={(card?.rule.welcomeStamps ?? 1) > 0}
        url={storefrontUrl(shop.slug)}
        slug={shop.slug}
        online={online}
        turningOn={setStatus.isPending}
        onTurnOn={manage ? turnOn : undefined}
        onAdd={() => setAdding(true)}
      />
    );
  }

  const panel = {
    card,
    look: storefront.data?.storefront.look,
    shopSlug: shop.slug,
    now,
    online,
    onStamp: (m: { id: string; name: string }, origin: Point) =>
      void counter.stamp(m, false, origin),
    onRedeem: redeem,
    onClose: () => setSearch({ member: undefined }, { replace: true }),
  };
  const turnOnButton = manage ? (
    <Button
      variant="outline"
      className="h-11 w-full sm:w-auto md:h-8"
      disabled={!online}
      onClick={turnOn}
    >
      {W.states.turnOn}
    </Button>
  ) : undefined;

  return (
    <div className={cn('flex flex-col', docked ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={words.screens.members.title}
        tabs={tabs}
        actions={
          isPhone ? undefined : (
            <>
              <span className="hidden 2xl:inline-flex">{statusChip}</span>
              <Button
                variant="outline"
                className="h-11 gap-2 font-bold md:h-10"
                onClick={() => share('join')}
              >
                <QrCodeIcon aria-hidden="true" />
                {/* A tablet's top row has room for the icon only. */}
                <span className="max-xl:sr-only">{W.shareJoin}</span>
              </Button>
              <Button
                className="h-11 gap-2 font-bold md:h-10"
                disabled={!online}
                onClick={() => setAdding(true)}
              >
                <UserPlusIcon aria-hidden="true" />
                {addMemberWords.add}
              </Button>
            </>
          )
        }
      />

      <main
        className={cn('flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6', docked && 'min-h-0 pb-4')}
      >
        {view && view.members > 0 ? (
          <MilestoneNotice slug={shop.slug} members={view.members} joined={view.pulse.joined} />
        ) : null}
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {W.states.offline}
          </Notice>
        ) : null}
        {status === 'paused' ? (
          <Notice
            tone="warning"
            icon={<PauseCircleIcon className="size-4" />}
            action={turnOnButton}
          >
            {W.states.paused}
          </Notice>
        ) : status === 'off' && view && view.members > 0 ? (
          <Notice tone="info" icon={<CircleOffIcon className="size-4" />} action={turnOnButton}>
            {W.states.off}
          </Notice>
        ) : null}

        {instead ?? (
          <div className={cn('flex gap-4', docked && 'min-h-0 flex-1')}>
            <div className={cn('flex min-w-0 flex-1 flex-col gap-3', docked && 'min-h-0')}>
              {isPhone ? (
                <div className="flex gap-2">
                  {searchField}
                  <Button
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label={addMemberWords.add}
                    disabled={!online}
                    onClick={() => setAdding(true)}
                  >
                    <UserPlusIcon aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
              {view ? (
                <MemberGroups
                  view={view}
                  value={filter}
                  smallCard={smallCard}
                  onChange={pickGroup}
                  phone={isPhone}
                />
              ) : (
                <div className="flex gap-2.5 overflow-hidden" aria-hidden="true">
                  {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-16 min-w-36 flex-1 rounded-2xl" />
                  ))}
                </div>
              )}
              {list}
              {view && filter !== 'guests' && !q ? (
                <NotJoinedCard
                  guests={view.guests}
                  onSee={() => pickGroup('guests')}
                  onShare={isPhone ? () => share('join') : undefined}
                />
              ) : null}
            </div>
            {docked ? (
              <aside
                aria-label={W.pick}
                className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
              >
                {openId ? (
                  <MemberPanel
                    {...panel}
                    docked
                    customerId={openId}
                    seed={seed ?? rows.find((r) => r.id === openId)}
                    busy={counter.busyId === openId}
                  />
                ) : pages.isPending ? null : (
                  <div className="flex flex-1 items-center justify-center">
                    <PageEmpty
                      icon={<UsersIcon className="size-8 text-muted-foreground" />}
                      title={W.pick}
                      description={W.pickHint}
                    />
                  </div>
                )}
              </aside>
            ) : null}
          </div>
        )}
      </main>

      {docked ? null : (
        <MemberPanel
          {...panel}
          customerId={search.member}
          seed={seed}
          busy={counter.busyId !== null && counter.busyId === search.member}
        />
      )}
      <AddMemberSheet
        open={adding}
        onOpenChange={setAdding}
        online={online}
        onOpenMember={(row) => {
          setAdding(false);
          openRow(row);
        }}
        onAddList={() => {
          setAdding(false);
          setAddingList(true);
        }}
      />
      {addingList ? (
        <React.Suspense fallback={null}>
          <AddListSheet
            open
            onOpenChange={setAddingList}
            online={online}
            onSeeWaiting={() => pickGroup('waiting')}
          />
        </React.Suspense>
      ) : null}
      <PrizePick
        member={choosing}
        points={card?.points}
        busy={counter.busyId !== null}
        onPick={(member, prizeId) =>
          void counter.redeem(member, false, prizeId).then((ok) => {
            if (ok) setChoosing(null);
          })
        }
        onClose={() => setChoosing(null)}
      />
      <RecentStampDialog
        ask={counter.recent}
        now={now}
        busy={counter.busyId !== null}
        onConfirm={(ask) => void counter.stamp({ id: ask.customerId, name: ask.name }, true)}
        onClose={counter.closeRecent}
      />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="divide-y" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex h-19 items-center gap-3 px-3.5">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-10 w-24 rounded-lg" />
        </div>
      ))}
    </div>
  );
}
