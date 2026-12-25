import * as React from 'react';
import {
  CheckIcon,
  ChevronRightIcon,
  FilterXIcon,
  PlusIcon,
  StoreIcon,
  UserRoundSearchIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  ADMIN_SHOP_FILTERS,
  adminWords,
  errorWords,
  formatManila,
  formatPeso,
  formatPhPhone,
  type AdminLead,
  type AdminShopFilter,
  type AdminShopRow,
  signupWords,
} from '@smartapp/core';
import { errorCodeOf, useAdminLeads, useAdminShops, useMarkLeadContacted } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Label } from '@smartapp/ui/components/label';
import { Scroller } from '@smartapp/ui/components/scroller';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PageHeader } from '@smartapp/ui/compositions/page-header';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { dayText } from '@/app/billing-preview';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { useOnlineStatus } from '@/app/use-online-status';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { CreateClientDialog } from '../dialogs.js';
import { agoText, FlagBadge, initialsOf, ShopStateBadge, sourceText, TestBadge } from '../look.js';
import { useAdminShopsSearch, useSetAdminShopsSearch } from '../search.js';
import { ShopPanel } from '../shop-panel.js';

const A = adminWords;
const S = A.shops;
const L = A.leads;

const CHIP =
  'h-10 gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-foreground md:h-10';

/**
 * Shops (decision T88): every shop with chips for each state, one search, and a side panel with the
 * shop's Overview, Billing chat and Activity. Leads are people who started signing up but did not finish.
 */
export function AdminShopsScreen() {
  const search = useAdminShopsSearch();
  const setSearch = useSetAdminShopsSearch();
  const online = useOnlineStatus();
  const filter: AdminShopFilter = search.filter ?? 'all';
  const [q, setQ] = React.useState(search.q ?? '');
  const deferredQ = React.useDeferredValue(q.trim());
  const showTest = search.test === true;
  const list = useAdminShops(filter === 'leads' ? 'all' : filter, deferredQ, showTest);
  const isPhone = useFormFactor() === 'phone';
  const [creating, setCreating] = React.useState(false);

  // The search box writes to the address after a pause, so Back keeps working.
  React.useEffect(() => {
    const id = setTimeout(() => {
      if ((search.q ?? '') !== deferredQ)
        setSearch({ q: deferredQ || undefined }, { replace: true });
    }, 300);
    return () => clearTimeout(id);
  }, [deferredQ, search.q, setSearch]);

  const seed = list.data?.rows.find((r) => r.id === search.shop);

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHeader
        title={S.title}
        actions={
          <Button className="h-11 gap-1.5 md:h-9" onClick={() => setCreating(true)}>
            <PlusIcon aria-hidden="true" />
            <span className="hidden sm:inline">{S.create}</span>
            <span className="sr-only sm:hidden">{S.create}</span>
          </Button>
        }
      />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {A.loadError}
          </Notice>
        ) : null}
        {filter !== 'leads' ? (
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <SearchField
              value={q}
              onChange={setQ}
              placeholder={S.search}
              clearLabel={S.clearSearch}
              ariaLabel={S.search}
              className="md:max-w-md md:flex-1"
            />
            <Label className="flex min-h-11 items-center gap-2 self-start text-sm font-medium md:self-auto">
              <Switch
                checked={showTest}
                onCheckedChange={(on) =>
                  setSearch({ test: on ? true : undefined }, { replace: true })
                }
              />
              {S.showTest}
            </Label>
          </div>
        ) : null}
        <Scroller orientation="horizontal" hideScrollbar className="-mx-4 px-4 md:mx-0 md:px-0">
          <ToggleGroup
            value={[filter]}
            onValueChange={(next) => {
              const picked = ADMIN_SHOP_FILTERS.find((f) => f === next[0]);
              if (!picked) return;
              setSearch({ filter: picked === 'all' ? undefined : picked }, { replace: true });
            }}
            aria-label={S.title}
            spacing={1.5}
            className="w-max"
          >
            {ADMIN_SHOP_FILTERS.map((f) => (
              <ToggleGroupItem key={f} value={f} className={CHIP}>
                {S.filters[f]}
                {list.data ? (
                  <span
                    className={cn(
                      'tabular-nums',
                      f === 'needs_you' && (list.data.counts[f] ?? 0) > 0 && 'text-warning-text',
                    )}
                  >
                    {list.data.counts[f] ?? 0}
                  </span>
                ) : null}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Scroller>

        {filter === 'leads' ? (
          <LeadsList />
        ) : list.isPending ? (
          <RowsSkeleton />
        ) : list.isError && !list.data ? (
          <PageError
            title={A.loadError}
            message={errorWords(errorCodeOf(list.error))}
            retryLabel={A.tryAgain}
            onRetry={() => void list.refetch()}
          />
        ) : list.data.rows.length === 0 ? (
          deferredQ || filter !== 'all' ? (
            <PageEmpty
              variant="box"
              icon={<FilterXIcon className="size-8 text-muted-foreground" />}
              title={S.empty}
              description={S.emptyLine}
              action={
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  onClick={() => {
                    setQ('');
                    setSearch({ q: undefined, filter: undefined }, { replace: true });
                  }}
                >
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
              action={
                <Button className="h-11 gap-1.5 md:h-9" onClick={() => setCreating(true)}>
                  <PlusIcon aria-hidden="true" />
                  {S.create}
                </Button>
              }
            />
          )
        ) : (
          <>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {S.count(list.data.rows.length)}
            </p>
            {isPhone ? (
              <ItemGroup className="gap-2">
                {list.data.rows.map((row) => (
                  <ShopItem
                    key={row.id}
                    row={row}
                    active={row.id === search.shop}
                    onOpen={() =>
                      setSearch({ shop: row.id, tab: row.pending ? 'billing' : undefined })
                    }
                  />
                ))}
              </ItemGroup>
            ) : (
              <ShopsGrid
                rows={list.data.rows}
                onOpen={(row) =>
                  setSearch({ shop: row.id, tab: row.pending ? 'billing' : undefined })
                }
              />
            )}
          </>
        )}
      </div>

      <ShopPanel
        shopId={search.shop}
        seed={seed}
        tab={search.tab ?? 'overview'}
        onTab={(tab) => setSearch({ tab: tab === 'overview' ? undefined : tab }, { replace: true })}
        onClose={() => setSearch({ shop: undefined, tab: undefined })}
      />
      <CreateClientDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(shopId) => setSearch({ shop: shopId, tab: undefined, filter: undefined })}
      />
    </div>
  );
}

/** The one line under a shop's name: where it stands and the date that matters. */
export function shopLine(row: AdminShopRow, now: number): string {
  if (row.pending) return S.line.pending(formatPeso(row.pending.amount));
  switch (row.stage) {
    case 'setting_up':
      return S.line.setting_up(row.setupDone + row.ownerSetupDone, agoText(row.createdAt, now));
    case 'asked':
      return S.line.asked(agoText(row.askedAt ?? row.createdAt, now));
    case 'closed':
      return S.line.closed(row.closedAt ? formatManila(row.closedAt, 'date') : '');
    case 'live':
      break;
  }
  if (row.closesOn) return S.line.closes(dayText(row.closesOn));
  switch (row.planStatus) {
    case 'trial':
      return S.line.trial(row.trialEndsAt ? formatManila(row.trialEndsAt, 'date') : '');
    case 'overdue':
      return S.line.overdue(row.graceUntil ? dayText(row.graceUntil) : '');
    case 'paused':
      return S.line.paused;
    case 'active':
    case 'due':
    case null:
      return S.line.paid(row.paidUntil ? dayText(row.paidUntil) : '');
  }
}

/** Phone (Shops A, T132): one Item per shop; the whole row opens the panel. */
function ShopItem({
  row,
  active,
  onOpen,
}: {
  row: AdminShopRow;
  active: boolean;
  onOpen: () => void;
}) {
  const now = useNow(60_000).getTime();
  return (
    <Item
      variant="outline"
      className={cn(
        'relative flex-nowrap items-center gap-3 rounded-xl bg-card px-3 py-2.5 shadow-xs focus-within:ring-2 focus-within:ring-ring',
        active && 'border-primary ring-1 ring-primary',
      )}
    >
      <ItemMedia
        variant="icon"
        aria-hidden="true"
        className="size-10 shrink-0 rounded-xl border-0 bg-primary/10 text-sm font-bold text-primary"
      >
        {initialsOf(row.name)}
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full flex-wrap gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={onOpen}
            aria-current={active ? 'true' : undefined}
            className="min-w-0 truncate text-left font-semibold after:absolute after:inset-0 focus-visible:outline-none"
          >
            {row.name}
          </button>
          <ShopStateBadge row={row} />
          {row.isTest ? <TestBadge /> : null}
          {row.flags.map((f) => (
            <FlagBadge key={f} flag={f} />
          ))}
        </ItemTitle>
        <ItemDescription className="truncate">
          {row.ownerName} · {shopLine(row, now)}
        </ItemDescription>
      </ItemContent>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Item>
  );
}

/** Tablet and laptop (Shops A, T132): the ReUI Data Grid; a row opens the panel. Every row shows. */
function ShopsGrid({
  rows,
  onOpen,
}: {
  rows: AdminShopRow[];
  onOpen: (row: AdminShopRow) => void;
}) {
  const now = useNow(60_000).getTime();
  const columns = React.useMemo<AdminColumn<AdminShopRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: sortHeader<AdminShopRow>(S.columns.shop),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary"
            >
              {initialsOf(row.original.name)}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-medium">{row.original.name}</span>
                {row.original.isTest ? <TestBadge /> : null}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {row.original.ownerName}
              </span>
            </span>
          </span>
        ),
        size: 260,
      },
      {
        id: 'status',
        header: S.columns.status,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col gap-1">
            <span className="flex flex-wrap items-center gap-1">
              <ShopStateBadge row={row.original} />
              {row.original.flags.map((f) => (
                <FlagBadge key={f} flag={f} />
              ))}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {shopLine(row.original, now)}
            </span>
          </span>
        ),
        size: 300,
      },
      {
        accessorKey: 'orders7d',
        header: sortHeader<AdminShopRow>(S.columns.orders, true),
        cell: ({ row }) => (
          <span className="block text-right font-semibold tabular-nums">
            {row.original.orders7d}
          </span>
        ),
        size: 110,
      },
      {
        accessorKey: 'lastActiveAt',
        header: sortHeader<AdminShopRow>(S.columns.lastActive),
        sortUndefined: 'last',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground tabular-nums">
            {agoText(row.original.lastActiveAt, now)}
          </span>
        ),
        size: 120,
      },
      {
        id: 'source',
        header: S.columns.source,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="block max-w-40 truncate text-xs text-muted-foreground">
            {sourceText(row.original.source)}
          </span>
        ),
        size: 160,
      },
    ],
    [now],
  );
  return <AdminGrid rows={rows} columns={columns} onOpen={onOpen} />;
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
    <section className="flex flex-col gap-2" aria-labelledby="leads-title">
      <div>
        <h2 id="leads-title" className="font-semibold">
          {L.title}
        </h2>
        <p className="text-sm text-muted-foreground">{L.line}</p>
      </div>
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
  // Since T215 a lead has its shop and no owner name; an older one has the name only.
  const title = lead.shopName ?? lead.fullName;
  const under = [
    lead.shopName && lead.named ? lead.fullName : null,
    lead.shopKind ? signupWords.shop.kinds[lead.shopKind] : null,
  ].filter((part) => part !== null);
  const message = lead.named || !lead.shopName ? L.message(first) : L.messageShop(lead.shopName);
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs md:flex-row md:items-center md:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-muted-foreground"
        >
          {initialsOf(title)}
        </span>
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
                  {L.contactedOn(formatManila(lead.contactedAt, 'date'))}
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
