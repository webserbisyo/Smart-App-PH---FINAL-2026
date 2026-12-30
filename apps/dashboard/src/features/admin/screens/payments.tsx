import * as React from 'react';
import { DownloadIcon, ReceiptTextIcon, WalletIcon, WifiOffIcon } from 'lucide-react';
import {
  ADMIN_PAYMENT_VIEWS,
  adminWords,
  errorWords,
  formatManila,
  formatPeso,
  manilaParts,
  monthName,
  settingsWords,
  words,
  type AdminPayment,
} from '@smartapp/core';
import { errorCodeOf, useAdminPayments } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { PageHeader } from '@smartapp/ui/compositions/page-header';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { dayText } from '@/app/billing-preview';
import { Notice } from '@/app/notice';
import { PageEmpty, PageError } from '@/app/page-state';
import { useOnlineStatus } from '@/app/use-online-status';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { paidForText, PaymentBadge, TestBadge } from '../look.js';
import { useAdminPaymentsSearch, useSetAdminPaymentsSearch } from '../search.js';
import { ShopPanel } from '../shop-panel.js';

const A = adminWords;
const P = A.payments;
const C = P.columns;

const CHIP =
  'h-10 gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-semibold text-muted-foreground aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-foreground md:h-10';

const method = (p: AdminPayment) => words.shop.paymentMethod[p.method];

/**
 * Payments (decision T88): receipts to check first, then every plan payment, the month's total and a CSV
 * for the books. A row opens that shop's Billing chat, where Approve and Not approved live.
 */
export function AdminPaymentsScreen() {
  const search = useAdminPaymentsSearch();
  const setSearch = useSetAdminPaymentsSearch();
  const online = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';
  const view = search.view ?? 'to_check';
  const list = useAdminPayments(view);
  const now = new Date();

  // A payment kept from a shop deleted forever (T134) has no panel to open.
  const open = (p: AdminPayment) => {
    if (p.shopId) setSearch({ shop: p.shopId, tab: 'billing' });
  };

  let body: React.ReactNode;
  if (list.isPending) {
    body = (
      <div className="flex flex-col gap-2" aria-busy="true" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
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
    body = (
      <PageEmpty
        variant="box"
        icon={<ReceiptTextIcon className="size-8 text-muted-foreground" />}
        title={view === 'to_check' ? P.empty : P.emptyAll}
        description={view === 'to_check' ? P.emptyLine : P.emptyAllLine}
        action={
          view === 'to_check' ? (
            <Button
              variant="outline"
              className="h-11 md:h-9"
              onClick={() => setSearch({ view: 'all' }, { replace: true })}
            >
              {P.views.all}
            </Button>
          ) : undefined
        }
      />
    );
  } else if (isPhone) {
    // Payments A (T132): one Item per payment on a phone; the whole row opens the shop's Billing.
    body = (
      <ItemGroup className="gap-2">
        {list.data.rows.map((p) => (
          <Item
            key={p.id}
            variant="outline"
            className="relative flex-nowrap items-center gap-3 rounded-xl bg-card px-3 py-2.5 shadow-xs focus-within:ring-2 focus-within:ring-ring"
          >
            <ItemMedia
              variant="icon"
              aria-hidden="true"
              className="size-10 shrink-0 rounded-xl border-0 bg-muted text-muted-foreground [&_svg]:size-5"
            >
              <WalletIcon />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="w-full justify-between gap-2">
                {p.shopId ? (
                  <button
                    type="button"
                    onClick={() => open(p)}
                    className="min-w-0 truncate text-left font-semibold after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {p.shopName}
                  </button>
                ) : (
                  <span className="min-w-0 truncate font-semibold">{p.shopName}</span>
                )}
                <span className="shrink-0 font-bold tabular-nums">{formatPeso(p.amount)}</span>
              </ItemTitle>
              <ItemDescription className="truncate">
                {paidForText(p)} · {method(p)}
                {p.reference ? ` · ${p.reference}` : ''}
              </ItemDescription>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <PaymentBadge status={p.status} />
                {p.isTest ? <TestBadge /> : null}
                {formatManila(p.submittedAt, 'date')}
                {p.recorded ? ` · ${P.recorded}` : ''}
                {p.shopId ? '' : ` · ${P.deletedShop}`}
              </span>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
    );
  } else {
    body = <PaymentsGrid rows={list.data.rows} onOpen={open} />;
  }

  // "Check next" (Payments A): the next receipt waiting in another shop, oldest first.
  const waiting = list.data?.rows.filter((p) => p.status === 'pending' && p.shopId !== search.shop);
  const nextPayment = view === 'to_check' ? (waiting?.[0] ?? null) : null;

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHeader
        title={P.title}
        actions={
          <Button
            variant="outline"
            className="h-11 gap-1.5 md:h-9"
            disabled={!list.data || list.data.rows.length === 0}
            onClick={() => {
              if (!list.data) return;
              saveCsv(list.data.rows, now);
              notify({ title: P.exported, tone: 'success' });
            }}
          >
            <DownloadIcon aria-hidden="true" />
            <span className="hidden sm:inline">{P.export}</span>
            <span className="sr-only sm:hidden">{P.export}</span>
          </Button>
        }
      />
      <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6 md:pt-4">
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {A.loadError}
          </Notice>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ToggleGroup
            value={[view]}
            onValueChange={(next) => {
              const picked = ADMIN_PAYMENT_VIEWS.find((v) => v === next[0]);
              if (picked)
                setSearch({ view: picked === 'to_check' ? undefined : picked }, { replace: true });
            }}
            aria-label={P.title}
            spacing={1.5}
          >
            {ADMIN_PAYMENT_VIEWS.map((v) => (
              <ToggleGroupItem key={v} value={v} className={CHIP}>
                {P.views[v]}
                {v === 'to_check' && list.data ? (
                  <span
                    className={cn('tabular-nums', list.data.toCheck > 0 && 'text-warning-text')}
                  >
                    {list.data.toCheck}
                  </span>
                ) : null}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {list.data ? (
            <p className="text-sm text-muted-foreground">
              {P.monthTotal(monthName(now), formatPeso(list.data.monthTotal))}
            </p>
          ) : null}
        </div>
        {body}
      </div>
      <ShopPanel
        shopId={search.shop}
        seed={undefined}
        tab={search.tab ?? 'billing'}
        onTab={(tab) => setSearch({ tab }, { replace: true })}
        onClose={() => setSearch({ shop: undefined, tab: undefined })}
        next={
          nextPayment
            ? {
                shopName: nextPayment.shopName,
                onOpen: () => open(nextPayment),
              }
            : null
        }
      />
    </div>
  );
}

/** Tablet and laptop (Payments A, T132): the ReUI Data Grid; a row opens that shop's Billing chat. */
function PaymentsGrid({
  rows,
  onOpen,
}: {
  rows: AdminPayment[];
  onOpen: (p: AdminPayment) => void;
}) {
  const columns = React.useMemo<AdminColumn<AdminPayment>[]>(
    () => [
      {
        accessorKey: 'shopName',
        header: sortHeader<AdminPayment>(C.shop),
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-semibold">{row.original.shopName}</span>
            {row.original.isTest ? <TestBadge /> : null}
            {row.original.shopId ? null : (
              <span className="shrink-0 text-xs text-muted-foreground">{P.deletedShop}</span>
            )}
          </span>
        ),
        size: 200,
      },
      {
        accessorKey: 'amount',
        header: sortHeader<AdminPayment>(C.amount, true),
        cell: ({ row }) => (
          <span className="block text-right font-semibold tabular-nums">
            {formatPeso(row.original.amount)}
          </span>
        ),
        size: 110,
      },
      {
        accessorKey: 'method',
        header: sortHeader<AdminPayment>(C.method),
        cell: ({ row }) => (
          <span className="text-sm">
            {paidForText(row.original)} · {method(row.original)}
          </span>
        ),
        size: 160,
      },
      {
        accessorKey: 'reference',
        header: C.reference,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.reference ?? '—'}</span>
        ),
        size: 140,
      },
      {
        accessorKey: 'submittedAt',
        header: sortHeader<AdminPayment>(C.sent),
        cell: ({ row }) => (
          <span className="text-sm tabular-nums">
            {formatManila(row.original.submittedAt, 'date')}
          </span>
        ),
        size: 110,
      },
      {
        id: 'status',
        header: C.status,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex flex-col items-start gap-0.5">
            <PaymentBadge status={row.original.status} />
            {row.original.recorded ? (
              <span className="text-xs text-muted-foreground">{P.recorded}</span>
            ) : null}
          </span>
        ),
        size: 140,
      },
      {
        id: 'covers',
        header: C.covers,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-sm tabular-nums">
            {row.original.status === 'approved' ? dayText(row.original.coversUntil) : '—'}
          </span>
        ),
        size: 120,
      },
      {
        id: 'open',
        header: () => <span className="sr-only">{P.open}</span>,
        enableSorting: false,
        cell: ({ row }) =>
          row.original.shopId ? (
            <span className="flex justify-end">
              <Button
                variant={row.original.status === 'pending' ? 'default' : 'ghost'}
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(row.original);
                }}
              >
                {row.original.status === 'pending' ? A.shops.check : P.open}
              </Button>
            </span>
          ) : null,
        size: 90,
      },
    ],
    [onOpen],
  );
  return <AdminGrid rows={rows} columns={columns} onOpen={onOpen} />;
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The rows on screen as a CSV for the books: pesos with 2 decimals, Manila dates. */
function saveCsv(rows: AdminPayment[], now: Date) {
  const lines = [
    P.csvHeader.map(csvCell).join(','),
    ...rows.map((p) =>
      [
        p.shopName,
        (p.amount / 100).toFixed(2),
        String(p.months),
        method(p),
        p.reference ?? '',
        formatManila(p.submittedAt, 'long'),
        P.status[p.status],
        p.status === 'approved' ? p.coversUntil : '',
        p.recorded ? 'yes' : '',
        p.note ?? '',
        p.receiptNo ?? '',
        settingsWords.plan.tier[p.tier],
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  const { year, month, day } = manilaParts(now);
  const stamp = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const url = URL.createObjectURL(new Blob([`${lines.join('\n')}\n`], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = A.csvName(stamp);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
