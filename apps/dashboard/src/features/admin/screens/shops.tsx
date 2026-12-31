import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  FilterXIcon,
  FlaskConicalIcon,
  GiftIcon,
  HourglassIcon,
  PlusIcon,
  SparklesIcon,
  StoreIcon,
  UserRoundSearchIcon,
  WifiOffIcon,
  WrenchIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  errorWords,
  formatManila,
  formatPeso,
  formatPhPhone,
  signupWords,
  type AdminLead,
  type AdminShopFilter,
  type AdminShopRow,
} from '@smartapp/core';
import { errorCodeOf, useAdminLeads, useAdminShops, useMarkLeadContacted } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@smartapp/ui/components/select';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Toggle } from '@smartapp/ui/components/toggle';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { Notice } from '@/app/notice';
import { Tiles, type Tile } from '@/app/number-tiles';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { PageHead } from '@/app/shell/page-bar';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { CreateClientDialog } from '../dialogs.js';
import {
  agoText,
  DaysLeft,
  FlagBadge,
  planEndOf,
  ShopFace,
  ShopStateBadge,
  sourceText,
  TestBadge,
  yearDay,
} from '../look.js';
import { useAdminShopsSearch, useSetAdminShopsSearch } from '../search.js';
import { PanelDock, ShopPanel } from '../shop-panel.js';

const A = adminWords;
const S = A.shops;
const L = A.leads;
const D = adminDeskWords.shops;

const TILES = ['all', 'needs_you', 'setting_up', 'trial', 'active', 'late'] as const;
type TileId = (typeof TILES)[number];
const TILE_LOOK: Record<TileId, Pick<Tile<TileId>, 'icon' | 'tone'>> = {
  all: { icon: StoreIcon, tone: 'bg-muted text-muted-foreground' },
  needs_you: { icon: SparklesIcon, tone: 'bg-primary/10 text-primary' },
  setting_up: { icon: WrenchIcon, tone: 'bg-muted text-muted-foreground' },
  trial: { icon: GiftIcon, tone: 'bg-info-soft text-info-text' },
  active: { icon: CircleCheckIcon, tone: 'bg-success-soft text-success-text' },
  late: { icon: HourglassIcon, tone: 'bg-warning-soft text-warning-text' },
};
// The finer states, beside the search: each is also inside one of the tiles.
const STATUSES = ['due', 'overdue', 'paused', 'closed'] as const;

/**
 * Shops (decision T88, redrawn in T253): six tiles say how many shops are where and filter the list, one
 * search, and one table whose main column is "Paid until" with its year. A shop opens beside the list on a
 * wide laptop. People who stopped before finishing sign-up have their own tab.
 */
export function AdminShopsScreen() {
  const search = useAdminShopsSearch();
  const setSearch = useSetAdminShopsSearch();
  const online = useOnlineStatus();
  const filter: AdminShopFilter = search.filter ?? 'all';
  const onLeads = filter === 'leads';
  const [q, setQ] = React.useState(search.q ?? '');
  const deferredQ = React.useDeferredValue(q.trim());
  const showTest = search.test === true;
  const list = useAdminShops(onLeads ? 'all' : filter, deferredQ, showTest);
  const isPhone = useFormFactor() === 'phone';
  const wide = useMediaQuery('(min-width: 1280px)');
  const docked = wide && !onLeads;
  const beside = docked && search.shop !== undefined;
  const [creating, setCreating] = React.useState(false);

  // The search box writes to the address after a pause, so Back keeps working.
  React.useEffect(() => {
    const id = setTimeout(() => {
      if ((search.q ?? '') !== deferredQ)
        setSearch({ q: deferredQ || undefined }, { replace: true });
    }, 300);
    return () => clearTimeout(id);
  }, [deferredQ, search.q, setSearch]);

  const counts = list.data?.counts;
  const seed = list.data?.rows.find((r) => r.id === search.shop);
  const open = React.useCallback(
    (row: AdminShopRow) =>
      setSearch({ shop: row.id, tab: row.pending ? 'billing' : undefined }, { replace: beside }),
    [setSearch, beside],
  );
  const pick = (next: AdminShopFilter) =>
    setSearch({ filter: next === 'all' ? undefined : next }, { replace: true });
  const clear = () => {
    setQ('');
    setSearch({ q: undefined, filter: undefined }, { replace: true });
  };
  const status = STATUSES.find((s) => s === filter) ?? 'any';
  const statusItems = [
    { value: 'any', label: D.anyStatus },
    ...STATUSES.map((s) => ({ value: s, label: `${S.filters[s]} (${counts?.[s] ?? 0})` })),
  ];

  const createButton = (
    <Button className="h-11 gap-1.5 font-bold md:h-10" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden="true" />
      {S.create}
    </Button>
  );

  let body: React.ReactNode;
  if (list.isPending) {
    body = <RowsSkeleton />;
  } else if (list.isError && !list.data) {
    body = (
      <PageError
        title={A.loadError}
        message={errorWords(errorCodeOf(list.error))}
        retryLabel={A.tryAgain}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (list.data.rows.length === 0) {
    body =
      deferredQ || filter !== 'all' ? (
        <PageEmpty
          variant="box"
          icon={<FilterXIcon className="size-8 text-muted-foreground" />}
          title={S.empty}
          description={S.emptyLine}
          action={
            <Button variant="outline" className="h-11 md:h-9" onClick={clear}>
              {S.clearSearch}
            </Button>
          }
        />
      ) : (
        <PageEmpty
          variant="box"
          icon={<StoreIcon className="size-8 text-muted-foreground" />}
          title={S.emptyAll}
          description={S.emptyAllLine}
          action={createButton}
        />
      );
  } else if (isPhone) {
    body = (
      <ul className="-mx-4 border-y bg-card">
        {list.data.rows.map((row) => (
          <ShopItem key={row.id} row={row} onOpen={() => open(row)} />
        ))}
      </ul>
    );
  } else {
    body = (
      <ShopsGrid
        rows={list.data.rows}
        openId={beside ? search.shop : undefined}
        short={beside}
        fill={docked}
        onOpen={open}
      />
    );
  }

  return (
    <div className={cn('flex flex-col', docked ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={S.title}
        tabs={[
          {
            id: 'shops',
            label: D.tabs.shops,
            count: counts?.all,
            active: !onLeads,
            link: <Link to="/admin/shops" search={{}} replace />,
          },
          {
            id: 'leads',
            label: D.tabs.leads,
            count: counts?.leads,
            active: onLeads,
            link: <Link to="/admin/shops" search={{ filter: 'leads' }} replace />,
          },
        ]}
        tabsLabel={D.tabsLabel}
        fillTabs={isPhone}
        actions={isPhone ? undefined : createButton}
      />
      <main
        className={cn('flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6', docked && 'min-h-0 pb-4')}
      >
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {A.loadError}
          </Notice>
        ) : null}
        {onLeads ? (
          <LeadsList />
        ) : (
          <div className={cn('flex gap-4', docked && 'min-h-0 flex-1')}>
            <div className={cn('flex min-w-0 flex-1 flex-col gap-3', docked && 'min-h-0')}>
              {beside ? null : (
                <Tiles
                  tiles={TILES.map((id) => ({
                    id,
                    ...TILE_LOOK[id],
                    label: D.tiles[id],
                    value: counts ? String(counts[id] ?? 0) : '–',
                  }))}
                  value={TILES.find((t) => t === filter) ?? 'all'}
                  onChange={pick}
                  label={D.status}
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <SearchField
                  value={q}
                  onChange={setQ}
                  placeholder={S.search}
                  clearLabel={S.clearSearch}
                  ariaLabel={S.search}
                  className="min-w-0 flex-1 basis-60"
                />
                {isPhone ? (
                  <Button
                    size="icon"
                    className="size-11 shrink-0"
                    aria-label={S.create}
                    onClick={() => setCreating(true)}
                  >
                    <PlusIcon aria-hidden="true" />
                  </Button>
                ) : null}
                <Select
                  items={statusItems}
                  value={status}
                  onValueChange={(value) => pick(STATUSES.find((s) => s === value) ?? 'all')}
                >
                  <SelectTrigger
                    aria-label={D.status}
                    className={cn('h-11! md:h-10!', isPhone && 'flex-1')}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusItems.map((item) => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        className="min-h-11 md:min-h-9"
                      >
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Toggle
                  variant="outline"
                  pressed={showTest}
                  aria-label={S.showTest}
                  className={cn('h-11 gap-1.5 bg-card px-3 md:h-10', isPhone && 'flex-1')}
                  onPressedChange={(on) =>
                    setSearch({ test: on ? true : undefined }, { replace: true })
                  }
                >
                  <FlaskConicalIcon aria-hidden="true" />
                  {D.showTest}
                </Toggle>
              </div>
              {body}
            </div>
            {beside ? (
              <PanelDock>
                <ShopPanel
                  docked
                  shopId={search.shop}
                  seed={seed}
                  tab={search.tab ?? 'overview'}
                  onTab={(tab) =>
                    setSearch({ tab: tab === 'overview' ? undefined : tab }, { replace: true })
                  }
                  onClose={() => setSearch({ shop: undefined, tab: undefined }, { replace: true })}
                />
              </PanelDock>
            ) : null}
          </div>
        )}
      </main>

      {docked ? null : (
        <ShopPanel
          shopId={search.shop}
          seed={seed}
          tab={search.tab ?? 'overview'}
          onTab={(tab) =>
            setSearch({ tab: tab === 'overview' ? undefined : tab }, { replace: true })
          }
          onClose={() => setSearch({ shop: undefined, tab: undefined })}
        />
      )}
      <CreateClientDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(shopId) => setSearch({ shop: shopId, tab: undefined, filter: undefined })}
      />
    </div>
  );
}

/** The one line that matters for a shop that has no paid-until day yet, or is closed. */
function beforePlan(row: AdminShopRow, now: number): string {
  switch (row.stage) {
    case 'setting_up':
      return D.steps(row.setupDone + row.ownerSetupDone);
    case 'asked':
      return S.line.asked(agoText(row.askedAt ?? row.createdAt, now));
    case 'closed':
      return S.line.closed(row.closedAt ? formatManila(row.closedAt, 'full') : '');
    case 'live':
      return row.closesOn ? S.line.closes(yearDay(row.closesOn)) : '';
  }
}

/** Phone: one row per shop; the date with its year sits at the end, where the eye looks for it. */
function ShopItem({ row, onOpen }: { row: AdminShopRow; onOpen: () => void }) {
  const now = useNow(60_000).getTime();
  const end = planEndOf(row, now);
  return (
    <li className="border-b last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-18 w-full items-center gap-3 px-4 py-2.5 text-left outline-none focus-visible:bg-muted active:bg-muted/60"
      >
        <ShopFace name={row.name} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate leading-tight font-bold">{row.name}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-1">
            <ShopStateBadge row={row} />
            {row.isTest ? <TestBadge /> : null}
            {row.flags.slice(0, 1).map((f) => (
              <FlagBadge key={f} flag={f} />
            ))}
          </span>
        </span>
        <span className="flex max-w-32 shrink-0 flex-col items-end text-right">
          {row.pending ? (
            <>
              <span className="text-sm font-bold tabular-nums">
                {formatPeso(row.pending.amount)}
              </span>
              <span className="text-xs font-semibold text-warning-text">
                {A.payments.status.pending}
              </span>
            </>
          ) : end ? (
            <>
              <span className="text-sm font-semibold tabular-nums">{yearDay(end.day)}</span>
              <DaysLeft end={end} />
            </>
          ) : (
            <span className="text-xs text-muted-foreground">
              {row.stage === 'asked'
                ? agoText(row.askedAt ?? row.createdAt, now)
                : beforePlan(row, now)}
            </span>
          )}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * Tablet and laptop: the ReUI Data Grid. Paid until says its year and how many days are left; Last payment
 * says how much and for how many months. Beside an open shop only the first three columns stay.
 */
function ShopsGrid({
  rows,
  openId,
  short,
  fill,
  onOpen,
}: {
  rows: AdminShopRow[];
  openId: string | undefined;
  short: boolean;
  fill: boolean;
  onOpen: (row: AdminShopRow) => void;
}) {
  const now = useNow(60_000).getTime();
  const roomy = useMediaQuery('(min-width: 1024px)');
  const columns = React.useMemo<AdminColumn<AdminShopRow>[]>(() => {
    const first: AdminColumn<AdminShopRow>[] = [
      {
        accessorKey: 'name',
        header: sortHeader<AdminShopRow>(S.columns.shop),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-3">
            <ShopFace name={row.original.name} />
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-semibold">{row.original.name}</span>
                {row.original.isTest ? <TestBadge /> : null}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {row.original.ownerName}
              </span>
            </span>
          </span>
        ),
        size: 240,
      },
      {
        id: 'status',
        header: D.status,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-1">
            <ShopStateBadge row={row.original} />
            {row.original.flags.slice(0, 1).map((f) => (
              <FlagBadge key={f} flag={f} />
            ))}
          </span>
        ),
        size: 140,
      },
      {
        id: 'until',
        accessorFn: (r) => planEndOf(r, now)?.day ?? '9999',
        header: sortHeader<AdminShopRow>(D.columns.until),
        cell: ({ row }) => <UntilCell row={row.original} now={now} />,
        size: 150,
      },
    ];
    if (short) return first;
    return [
      ...first,
      {
        id: 'last',
        accessorFn: (r) => r.lastPayment?.at ?? '',
        header: sortHeader<AdminShopRow>(D.columns.last),
        cell: ({ row }) => {
          const last = row.original.lastPayment;
          return last ? (
            <span className="flex flex-col tabular-nums">
              <span>
                <span className="font-semibold">{formatPeso(last.amount)}</span>{' '}
                <span className="text-muted-foreground">{D.lastPaid(last.months)}</span>
              </span>
              <span className="text-xs text-muted-foreground">{formatManila(last.at, 'full')}</span>
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">{D.noPayment}</span>
          );
        },
        size: 180,
      },
      ...(roomy
        ? ([
            {
              accessorKey: 'orders7d',
              header: sortHeader<AdminShopRow>(S.columns.orders, true),
              cell: ({ row }) => (
                <span className="block text-right font-semibold tabular-nums">
                  {row.original.orders7d}
                </span>
              ),
              size: 120,
            },
            {
              accessorKey: 'lastActiveAt',
              header: sortHeader<AdminShopRow>(S.columns.lastActive),
              sortUndefined: 'last',
              cell: ({ row }) => (
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm tabular-nums">
                    {agoText(row.original.lastActiveAt, now)}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {sourceText(row.original.source)}
                  </span>
                </span>
              ),
              size: 140,
            },
          ] satisfies AdminColumn<AdminShopRow>[])
        : []),
    ];
  }, [now, short, roomy]);
  return <AdminGrid rows={rows} columns={columns} openId={openId} fill={fill} onOpen={onOpen} />;
}

function UntilCell({ row, now }: { row: AdminShopRow; now: number }) {
  const end = planEndOf(row, now);
  if (row.pending)
    return (
      <span className="flex flex-col tabular-nums">
        <span className="font-semibold">{formatPeso(row.pending.amount)}</span>
        <span className="text-xs font-semibold text-warning-text">{A.payments.status.pending}</span>
      </span>
    );
  if (!end) return <span className="text-sm text-muted-foreground">{beforePlan(row, now)}</span>;
  return (
    <span className="flex flex-col">
      <span className="font-semibold tabular-nums">{yearDay(end.day)}</span>
      <DaysLeft end={end} />
    </span>
  );
}

// ---------------------------------------------------------------- leads

function LeadsList() {
  const leads = useAdminLeads();
  if (leads.isPending) return <RowsSkeleton />;
  if (leads.isError && !leads.data) {
    return (
      <PageError
        title={A.loadError}
        message={errorWords(errorCodeOf(leads.error))}
        retryLabel={A.tryAgain}
        onRetry={() => void leads.refetch()}
      />
    );
  }
  return (
    <section className="flex flex-col gap-3" aria-label={D.tabs.leads}>
      <p className="text-sm text-muted-foreground">{L.line}</p>
      {leads.data.length === 0 ? (
        <PageEmpty
          variant="box"
          icon={<UserRoundSearchIcon className="size-8 text-muted-foreground" />}
          title={L.empty}
          description={L.emptyLine}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {leads.data.map((lead) => (
            <li key={lead.id}>
              <LeadRow lead={lead} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LeadRow({ lead }: { lead: AdminLead }) {
  const now = useNow(60_000).getTime();
  const mark = useMarkLeadContacted();
  const action = useAsyncAction();
  const first = lead.fullName.trim().split(/\s+/)[0] ?? lead.fullName;
  // Since T249 a lead has its shop and no owner name; an older one has the name only.
  const title = lead.shopName ?? lead.fullName;
  const under = [
    lead.shopName && lead.named ? lead.fullName : null,
    lead.shopKind ? signupWords.shop.kinds[lead.shopKind] : null,
  ].filter((part) => part !== null);
  const message = lead.named || !lead.shopName ? L.message(first) : L.messageShop(lead.shopName);
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs md:flex-row md:items-center md:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <ShopFace name={title} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-semibold">{title}</span>
          {under.length > 0 ? (
            <span className="truncate text-sm text-foreground">{under.join(' · ')}</span>
          ) : null}
          <span className="truncate text-sm text-muted-foreground">
            {formatPhPhone(lead.phone)} · {lead.email}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {sourceText(lead.source)} · {agoText(lead.createdAt, now)}
            {lead.contactedAt ? (
              <>
                {' · '}
                <span className="font-medium text-success-text">
                  {L.contactedOn(formatManila(lead.contactedAt, 'full'))}
                </span>
              </>
            ) : null}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={message} label={L.copyMessage} className="h-11 md:h-9" />
        <CopyButton value={lead.phone} label={L.copyPhone} className="h-11 md:h-9" />
        {lead.contactedAt ? null : (
          <AsyncButton
            status={action.status}
            busyLabel={L.contacted}
            doneLabel={L.contacted}
            variant="ghost"
            className="h-11 gap-1.5 md:h-9"
            onClick={() => {
              void action
                .run(() => mark.mutateAsync({ leadId: lead.id }))
                .catch((err: unknown) =>
                  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                );
            }}
          >
            <CheckIcon aria-hidden="true" />
            {L.contacted}
          </AsyncButton>
        )}
      </div>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-xl" />
      ))}
    </div>
  );
}
