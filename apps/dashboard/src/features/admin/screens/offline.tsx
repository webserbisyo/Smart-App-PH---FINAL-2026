import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ChevronRightIcon,
  CircleCheckIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  errorWords,
  formatManila,
  offlineDeviceAlarm,
  offlineWords,
  type AdminOfflineDevice,
} from '@smartapp/core';
import { errorCodeOf, useAdminOfflineDevices } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { Notice } from '@/app/notice';
import { PageEmpty, PageError } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { useNow } from '@/app/orders/use-now';
import { useOnlineStatus } from '@/app/use-online-status';
import { agoText, OfflinePhoneBadge, ShopFace, TestBadge } from '../look.js';

const O = offlineWords.admin;
const D = adminDeskWords.offline;
const C = D.columns;

const seen = (d: AdminOfflineDevice, now: Date) =>
  d.lastSeenAt ? agoText(d.lastSeenAt, now.getTime()) : O.neverSeen;
/** "A · Counter phone": its letter on the slips, then the name the owner gave it. */
const phoneName = (d: AdminOfflineDevice) => (d.name ? `${d.label} · ${d.name}` : d.label);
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
      <ul className="-mx-4 border-y bg-card">
        {list.data.rows.map((d) => {
          const alarm = offlineDeviceAlarm(d, now);
          const line = detail(d, now);
          return (
            <li key={d.id} className="border-b last:border-b-0">
              <button
                type="button"
                onClick={() => open(d)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left outline-none focus-visible:bg-muted active:bg-muted/60"
              >
                <ShopFace name={d.shopName} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-bold">{d.shopName}</span>
                    {d.isTest ? <TestBadge className="shrink-0" /> : null}
                  </span>
                  <span className="truncate text-sm text-muted-foreground">
                    {phoneName(d)} · {seen(d, now)}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
                    <OfflinePhoneBadge alarm={alarm} queued={d.lastQueued} />
                    {line ? <span>{line}</span> : null}
                  </span>
                  {alarm ? <span className="pt-0.5 text-sm">{D.whatToDo[alarm]}</span> : null}
                </span>
                <ChevronRightIcon
                  className="mt-3 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    );
  } else {
    body = <PhonesGrid rows={list.data.rows} now={now} onOpen={open} />;
  }
  const look = list.data?.rows.filter((d) => offlineDeviceAlarm(d, now) !== null).length ?? 0;

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={O.title} />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {list.data && list.data.rows.length > 0 ? (
            <Badge
              variant={look > 0 ? 'warning-light' : 'success-light'}
              radius="full"
              className="[&_svg]:size-3.5"
            >
              {look > 0 ? <TriangleAlertIcon /> : <CircleCheckIcon />}
              {look > 0 ? D.look(look) : D.fine}
            </Badge>
          ) : null}
          <p className="text-sm text-muted-foreground">{D.line}</p>
        </div>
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
        header: sortHeader<AdminOfflineDevice>(C.phone),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-3">
            <ShopFace name={row.original.shopName} />
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-semibold">{row.original.shopName}</span>
                {row.original.isTest ? <TestBadge /> : null}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {phoneName(row.original)}
              </span>
            </span>
          </span>
        ),
        size: 220,
      },
      {
        id: 'state',
        header: C.state,
        enableSorting: false,
        cell: ({ row }) => {
          const alarm = offlineDeviceAlarm(row.original, now);
          const line = detail(row.original, now);
          return (
            <span className="flex flex-col items-start gap-1 whitespace-normal">
              <OfflinePhoneBadge alarm={alarm} queued={row.original.lastQueued} />
              {line ? <span className="text-xs text-muted-foreground">{line}</span> : null}
              {alarm ? <span className="text-sm">{D.whatToDo[alarm]}</span> : null}
            </span>
          );
        },
        size: 320,
      },
      {
        accessorKey: 'lastSeenAt',
        header: sortHeader<AdminOfflineDevice>(C.seen),
        cell: ({ row }) => (
          <span className="flex flex-col tabular-nums">
            <span className="text-sm">{seen(row.original, now)}</span>
            {row.original.lastSeenAt ? (
              <span className="text-xs text-muted-foreground">
                {formatManila(row.original.lastSeenAt, 'full')}
              </span>
            ) : null}
          </span>
        ),
        size: 130,
      },
      {
        id: 'saved',
        header: C.safe,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col whitespace-normal">
            <span className="text-sm">{saved(row.original)}</span>
            {row.original.build ? (
              <span className="font-mono text-xs text-muted-foreground">
                {O.columns.build} {row.original.build}
              </span>
            ) : null}
          </span>
        ),
        size: 150,
      },
    ],
    [now],
  );
  return <AdminGrid rows={rows} columns={columns} onOpen={onOpen} />;
}
