import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { SmartphoneIcon, WifiOffIcon } from 'lucide-react';
import {
  errorWords,
  formatManila,
  offlineDeviceAlarm,
  offlineWords,
  type AdminOfflineDevice,
} from '@smartapp/core';
import { errorCodeOf, useAdminOfflineDevices } from '@smartapp/data';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { PageHeader } from '@smartapp/ui/compositions/page-header';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { Notice } from '@/app/notice';
import { PageEmpty, PageError } from '@/app/page-state';
import { useNow } from '@/app/orders/use-now';
import { useOnlineStatus } from '@/app/use-online-status';
import { OfflinePhoneBadge, TestBadge } from '../look.js';

const O = offlineWords.admin;
const C = O.columns;

const seen = (d: AdminOfflineDevice) =>
  d.lastSeenAt ? formatManila(d.lastSeenAt, 'datetime') : O.neverSeen;
const saved = (d: AdminOfflineDevice) =>
  d.persisted === null ? O.saved.unknown : d.persisted ? O.saved.yes : O.saved.no;

/** The line under a phone: unsent since when (with "may be lost" past 3 days), to check, unreadable. */
function detail(d: AdminOfflineDevice, now: Date): string {
  const parts: string[] = [];
  if (d.lastQueued > 0 && d.lastOldestAt) {
    const since = formatManila(d.lastOldestAt, 'datetime');
    parts.push(
      offlineDeviceAlarm(d, now) === 'not_seen'
        ? O.mayBeLost(d.lastQueued, since)
        : `${O.notSent(d.lastQueued)} ${O.since(since)}`,
    );
  }
  if (d.lastNeedsCheck > 0) parts.push(O.toCheck(d.lastNeedsCheck));
  if (d.lastQuarantined > 0) parts.push(O.unreadable(d.lastQuarantined));
  return parts.join(' · ');
}

/**
 * Super Admin › Offline phones (T182, blueprint 10.3): every phone a shop turned on for selling without
 * internet, from its last check-in, phones that need a look first. Counts and times only, no customer. A row
 * opens the shop.
 */
export function AdminOfflineScreen() {
  const list = useAdminOfflineDevices();
  const online = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';
  const now = useNow(60_000);
  const navigate = useNavigate();
  const open = (d: AdminOfflineDevice) =>
    void navigate({ to: '/admin/shops', search: { shop: d.shopId, test: d.isTest || undefined } });

  let body: React.ReactNode;
  if (list.isPending) {
    body = (
      <div className="flex flex-col gap-2" aria-busy="true" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  } else if (list.isError && !list.data) {
    body = (
      <PageError
        title={O.loadError}
        message={errorWords(errorCodeOf(list.error))}
        retryLabel={O.tryAgain}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (list.data.rows.length === 0) {
    body = (
      <PageEmpty
        variant="box"
        icon={<SmartphoneIcon className="size-8 text-muted-foreground" />}
        title={O.empty}
        description={O.emptyLine}
      />
    );
  } else if (isPhone) {
    body = (
      <ItemGroup className="gap-2">
        {list.data.rows.map((d) => {
          const line = detail(d, now);
          return (
            <Item
              key={d.id}
              variant="outline"
              className="relative flex-nowrap items-start gap-3 rounded-xl bg-card px-3 py-2.5 shadow-xs focus-within:ring-2 focus-within:ring-ring"
            >
              <ItemMedia
                variant="icon"
                aria-hidden="true"
                className="size-10 shrink-0 rounded-xl border-0 bg-muted text-sm font-bold text-muted-foreground"
              >
                {d.label}
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full min-w-0">
                  <button
                    type="button"
                    onClick={() => open(d)}
                    className="min-w-0 truncate text-left font-semibold after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {d.shopName}
                  </button>
                  {d.isTest ? <TestBadge className="shrink-0" /> : null}
                </ItemTitle>
                <ItemDescription className="truncate">
                  {d.name || d.label} · {seen(d)}
                </ItemDescription>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <OfflinePhoneBadge alarm={offlineDeviceAlarm(d, now)} queued={d.lastQueued} />
                  {line ? <span>{line}</span> : null}
                </span>
              </ItemContent>
            </Item>
          );
        })}
      </ItemGroup>
    );
  } else {
    body = <PhonesGrid rows={list.data.rows} now={now} onOpen={open} />;
  }

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHeader title={O.title} />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        <p className="text-sm text-muted-foreground">{O.line}</p>
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {O.loadError}
          </Notice>
        ) : null}
        {body}
      </div>
    </div>
  );
}

/** Tablet and laptop: the ReUI Data Grid, sorted with phones that need a look first. */
function PhonesGrid({
  rows,
  now,
  onOpen,
}: {
  rows: AdminOfflineDevice[];
  now: Date;
  onOpen: (d: AdminOfflineDevice) => void;
}) {
  const columns = React.useMemo<AdminColumn<AdminOfflineDevice>[]>(
    () => [
      {
        accessorKey: 'shopName',
        header: sortHeader<AdminOfflineDevice>(C.shop),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-semibold">{row.original.shopName}</span>
            {row.original.isTest ? <TestBadge /> : null}
          </span>
        ),
        size: 200,
      },
      {
        accessorKey: 'label',
        header: sortHeader<AdminOfflineDevice>(C.phone),
        cell: ({ row }) => (
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold">{row.original.label}</span>
            <span className="truncate text-xs text-muted-foreground">{row.original.name}</span>
          </span>
        ),
        size: 140,
      },
      {
        id: 'state',
        header: C.notSent,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-0.5">
            <OfflinePhoneBadge
              alarm={offlineDeviceAlarm(row.original, now)}
              queued={row.original.lastQueued}
            />
            {detail(row.original, now) ? (
              <span className="text-xs text-muted-foreground">{detail(row.original, now)}</span>
            ) : null}
          </span>
        ),
        size: 280,
      },
      {
        accessorKey: 'lastSeenAt',
        header: sortHeader<AdminOfflineDevice>(C.lastSeen),
        cell: ({ row }) => <span className="text-sm tabular-nums">{seen(row.original)}</span>,
        size: 150,
      },
      {
        id: 'saved',
        header: C.saved,
        enableSorting: false,
        cell: ({ row }) => <span className="text-sm">{saved(row.original)}</span>,
        size: 130,
      },
      {
        accessorKey: 'build',
        header: C.build,
        enableSorting: false,
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.build ?? '—'}</span>,
        size: 110,
      },
    ],
    [now],
  );
  return <AdminGrid rows={rows} columns={columns} onOpen={onOpen} />;
}
