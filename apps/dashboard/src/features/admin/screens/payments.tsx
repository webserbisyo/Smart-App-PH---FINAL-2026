import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CalendarClockIcon,
  CalendarRangeIcon,
  ChevronRightIcon,
  DownloadIcon,
  HourglassIcon,
  ReceiptTextIcon,
  SearchXIcon,
  WalletIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  errorWords,
  formatManila,
  formatPeso,
  manilaDate,
  manilaParts,
  monthName,
  settingsWords,
  words,
  type AdminPayment,
  type AdminShopRow,
} from '@smartapp/core';
import { errorCodeOf, useAdminPayments, useAdminShops } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@smartapp/ui/components/select';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@smartapp/ui/components/table';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { PageHead } from '@/app/shell/page-bar';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import {
  DaysLeft,
  paidForText,
  PaymentBadge,
  planEndOf,
  ShopFace,
  TestBadge,
  yearDay,
  type PlanEnd,
} from '../look.js';
import { PAYMENT_TABS, useAdminPaymentsSearch, useSetAdminPaymentsSearch } from '../search.js';
import { PanelDock, ShopPanel } from '../shop-panel.js';
import { RemindButton } from '../shop-next-step.js';
import { StatRow } from '../stat-row.js';

const A = adminWords;
const P = A.payments;
const D = adminDeskWords.payments;

const method = (p: AdminPayment) => words.shop.paymentMethod[p.method];

/** The day a payment counts in the books: when it was approved, else when it was sent. */
const bookDay = (p: AdminPayment) =>
  manilaDate(p.status === 'approved' && p.reviewedAt ? p.reviewedAt : p.submittedAt);
const isMoney = (p: AdminPayment) => p.status === 'approved' && !p.isTest;
const sum = (rows: readonly AdminPayment[]) =>
  rows.reduce((total, p) => total + (isMoney(p) ? p.amount : 0), 0);
/** "December 2026" from "2026-12-05". */
const monthTitle = (day: string) =>
  `${monthName(`${day.slice(0, 7)}-15T12:00:00+08:00`)} ${day.slice(0, 4)}`;

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): { key: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return Array.from(groups, ([key, list]) => ({ key, rows: list }));
}

/**
 * Payments (decision T88, redrawn in T253): receipts to check first, then every payment by month with its
 * year and total, then the plans that end next. A row opens that shop's chat beside the list, where Approve
 * and Not approved live.
 */
export function AdminPaymentsScreen() {
  const search = useAdminPaymentsSearch();
  const setSearch = useSetAdminPaymentsSearch();
  const online = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';
  const docked = useMediaQuery('(min-width: 1280px)');
  const beside = docked && search.shop !== undefined;
  const view = search.view ?? 'to_check';
  const list = useAdminPayments('all');
  const shops = useAdminShops('all', '');
  const now = useNow(60_000);
  const [q, setQ] = React.useState('');

  // A payment kept from a shop deleted forever (T134) has no panel to open.
  const open = (shopId: string | null) => {
    if (shopId)
      setSearch(
        { shop: shopId, tab: view === 'coming' ? 'overview' : 'billing' },
        { replace: beside },
      );
  };

  const all = React.useMemo(() => list.data?.rows ?? [], [list.data]);
  const toCheck = React.useMemo(
    () =>
      all
        .filter((p) => p.status === 'pending')
        .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
    [all],
  );
  const coming = React.useMemo(
    () => comingUp(shops.data?.rows ?? [], now.getTime()),
    [shops.data, now],
  );

  const thisYear = manilaDate(now).slice(0, 4);
  const years = Array.from(new Set([thisYear, ...all.map((p) => bookDay(p).slice(0, 4))])).sort(
    (a, b) => b.localeCompare(a),
  );
  const year = search.year ? String(search.year) : null;
  const find = q.trim().toLowerCase();
  const shown = all.filter(
    (p) =>
      (year === null || bookDay(p).startsWith(year)) &&
      (find === '' ||
        p.shopName.toLowerCase().includes(find) ||
        (p.reference ?? '').toLowerCase().includes(find)),
  );
  const rows = view === 'to_check' ? toCheck : shown;

  // On a wide laptop the oldest receipt opens by itself, so checking starts at once; closing it stays closed.
  const started = React.useRef(false);
  const first = toCheck[0]?.shopId ?? null;
  React.useEffect(() => {
    if (!docked || view !== 'to_check' || started.current || !first) return;
    started.current = true;
    if (!search.shop) setSearch({ shop: first, tab: 'billing' }, { replace: true });
  }, [docked, view, first, search.shop, setSearch]);

  const query = view === 'coming' ? shops : list;
  let body: React.ReactNode;
  if (query.isPending) {
    body = (
      <div className="flex flex-col gap-2" aria-busy="true" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    );
  } else if (query.isError && !query.data) {
    body = (
      <PageError
        title={A.loadError}
        message={errorWords(errorCodeOf(query.error))}
        retryLabel={A.tryAgain}
        onRetry={() => void query.refetch()}
      />
    );
  } else if (view === 'coming') {
    body =
      coming.length === 0 ? (
        <PageEmpty
          variant="box"
          icon={<CalendarClockIcon className="size-8 text-muted-foreground" />}
          title={D.coming.empty}
          description={D.coming.emptyLine}
        />
      ) : (
        <ComingList rows={coming} openId={beside ? search.shop : undefined} onOpen={open} />
      );
  } else if (rows.length === 0) {
    body =
      find !== '' ? (
        <PageEmpty
          variant="box"
          icon={<SearchXIcon className="size-8 text-muted-foreground" />}
          title={D.noMatch(q.trim())}
        />
      ) : (
        <PageEmpty
          variant="box"
          icon={<ReceiptTextIcon className="size-8 text-muted-foreground" />}
          title={view === 'to_check' ? P.empty : year ? D.noYear(year) : P.emptyAll}
          description={view === 'to_check' ? P.emptyLine : year ? D.noYearLine : P.emptyAllLine}
          action={
            view === 'to_check' ? (
              <Button
                variant="outline"
                className="h-11 md:h-9"
                onClick={() => setSearch({ view: 'all' }, { replace: true })}
              >
                {D.views.all}
              </Button>
            ) : undefined
          }
        />
      );
  } else {
    const groups =
      view === 'to_check'
        ? [{ key: '', rows }]
        : groupBy(
            [...rows].sort((a, b) => bookDay(b).localeCompare(bookDay(a))),
            (p) => bookDay(p).slice(0, 7),
          );
    body = isPhone ? (
      <PaymentRows groups={groups} onOpen={open} />
    ) : (
      <PaymentsTable
        groups={groups}
        openId={beside ? search.shop : undefined}
        short={beside}
        onOpen={open}
      />
    );
  }

  // "Check next" (Payments A): the next receipt waiting in another shop, oldest first.
  const next = view === 'to_check' ? toCheck.find((p) => p.shopId !== search.shop) : undefined;
  const inYear = all.filter((p) => bookDay(p).startsWith(thisYear) && isMoney(p));
  const soon = coming.filter((c) => c.end.left <= 30);
  const yearItems = [
    { value: 'all', label: D.allYears },
    ...years.map((y) => ({ value: y, label: y })),
  ];

  const panel = {
    shopId: search.shop,
    seed: shops.data?.rows.find((r) => r.id === search.shop),
    tab: search.tab ?? 'billing',
    onTab: (tab: NonNullable<typeof search.tab>) => setSearch({ tab }, { replace: true }),
    onClose: () => setSearch({ shop: undefined, tab: undefined }, { replace: docked }),
    next: next ? { shopName: next.shopName, onOpen: () => open(next.shopId) } : null,
  };
  const exportButton = (
    <Button
      variant="outline"
      className="h-11 gap-1.5 bg-card max-sm:flex-1 md:h-10"
      disabled={rows.length === 0}
      onClick={() => {
        saveCsv(rows, now);
        notify({ title: P.exported, tone: 'success' });
      }}
    >
      <DownloadIcon aria-hidden="true" />
      {P.export}
    </Button>
  );

  return (
    <div className={cn('flex flex-col', docked ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title={P.title}
        tabs={PAYMENT_TABS.map((v) => ({
          id: v,
          label: D.views[v],
          count: v === 'to_check' ? toCheck.length : undefined,
          active: view === v,
          link: <Link to="/admin/payments" search={v === 'to_check' ? {} : { view: v }} replace />,
        }))}
        tabsLabel={D.viewsLabel}
        fillTabs={isPhone}
      />
      <main className={cn('flex flex-1 gap-4 px-4 pt-3 md:px-6', docked && 'min-h-0 pb-4')}>
        <div className={cn('flex min-w-0 flex-1 flex-col gap-3', docked && 'min-h-0')}>
          {!online ? (
            <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
              {A.loadError}
            </Notice>
          ) : null}
          {beside ? null : (
            <StatRow
              label={P.title}
              items={[
                {
                  label: D.stats.toCheck,
                  value: String(toCheck.length),
                  icon: HourglassIcon,
                  tone: 'bg-warning-soft text-warning-text',
                },
                {
                  label: D.stats.month(monthName(now)),
                  value: formatPeso(list.data?.monthTotal ?? 0),
                  icon: WalletIcon,
                  tone: 'bg-success-soft text-success-text',
                },
                {
                  label: D.stats.year(thisYear),
                  value: formatPeso(sum(inYear)),
                  note: D.stats.yearNote(inYear.length),
                  icon: CalendarRangeIcon,
                  tone: 'bg-primary/10 text-primary',
                },
                {
                  label: D.stats.next,
                  value: formatPeso(soon.reduce((t, c) => t + c.shop.priceMonthly, 0)),
                  note: D.stats.nextNote(soon.length),
                  icon: CalendarClockIcon,
                  tone: 'bg-info-soft text-info-text',
                },
              ]}
            />
          )}
          {view === 'all' && all.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <SearchField
                value={q}
                onChange={setQ}
                placeholder={D.search}
                clearLabel={D.clearSearch}
                ariaLabel={D.search}
                className="min-w-0 basis-full sm:flex-1 sm:basis-60"
              />
              <Select
                items={yearItems}
                value={year ?? 'all'}
                onValueChange={(value) =>
                  setSearch(
                    { year: value === 'all' || value === null ? undefined : Number(value) },
                    { replace: true },
                  )
                }
              >
                <SelectTrigger aria-label={D.year} className="h-11! max-sm:flex-1 md:h-10!">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearItems.map((item) => (
                    <SelectItem key={item.value} value={item.value} className="min-h-11 md:min-h-9">
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {exportButton}
            </div>
          ) : null}
          <div className={cn(docked && 'scrollbar-fine min-h-0 flex-1 overflow-y-auto')}>
            {body}
          </div>
        </div>
        {beside ? (
          <PanelDock>
            <ShopPanel docked {...panel} />
          </PanelDock>
        ) : null}
      </main>
      {docked ? null : <ShopPanel {...panel} />}
    </div>
  );
}

type Groups = { key: string; rows: AdminPayment[] }[];

const MONTH_BAR =
  'flex items-baseline justify-between gap-3 px-4 py-2 text-sm font-bold tabular-nums';

function MonthBar({ group }: { group: Groups[number] }) {
  const money = group.rows.filter(isMoney);
  return (
    <>
      <span>{monthTitle(`${group.key}-01`)}</span>
      <span className="text-xs font-semibold text-muted-foreground">
        {D.monthTotal(money.length, formatPeso(sum(money)))}
      </span>
    </>
  );
}

const coversText = (p: AdminPayment) =>
  p.coversFrom
    ? `${yearDay(p.coversFrom)} ${D.coversTo(yearDay(p.coversUntil))}`
    : D.coversTo(yearDay(p.coversUntil));

/** Phone: one row per payment; the month and its total head each group. */
function PaymentRows({
  groups,
  onOpen,
}: {
  groups: Groups;
  onOpen: (shopId: string | null) => void;
}) {
  return (
    <div className="-mx-4 border-y bg-card">
      {groups.map((group) => (
        <section key={group.key}>
          {group.key ? (
            <h2 className={cn(MONTH_BAR, 'border-b bg-muted/60')}>
              <MonthBar group={group} />
            </h2>
          ) : null}
          <ul>
            {group.rows.map((p) => (
              <li key={p.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  disabled={!p.shopId}
                  onClick={() => onOpen(p.shopId)}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left outline-none focus-visible:bg-muted active:bg-muted/60"
                >
                  <ShopFace name={p.shopName} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-bold">{p.shopName}</span>
                      <span className="shrink-0 font-bold tabular-nums">
                        {formatPeso(p.amount)}
                      </span>
                    </span>
                    <span className="truncate text-sm text-muted-foreground">
                      {paidForText(p)} · {method(p)}
                      {p.reference ? ` · ${p.reference}` : ''}
                    </span>
                    {p.status === 'approved' ? (
                      <span className="text-sm tabular-nums">{coversText(p)}</span>
                    ) : null}
                    <span className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
                      <PaymentBadge status={p.status} />
                      {p.isTest ? <TestBadge /> : null}
                      {formatManila(p.submittedAt, 'full')}
                      {p.recorded ? ` · ${P.recorded}` : ''}
                      {p.shopId ? '' : ` · ${P.deletedShop}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * Tablet and laptop: one table with a line per month and its total, so a year of payments reads like a
 * statement. Each row says how much, for how long, and the exact days it covers with their year.
 */
function PaymentsTable({
  groups,
  openId,
  short,
  onOpen,
}: {
  groups: Groups;
  openId: string | undefined;
  short: boolean;
  onOpen: (shopId: string | null) => void;
}) {
  // Receipts to check have no covered days yet: when each was sent stands there instead.
  const covers = groups[0]?.key !== '';
  const roomy = useMediaQuery('(min-width: 1024px)') && !short;
  const sent = !covers || roomy;
  const C = D.columns;
  const span = covers && sent ? 5 : 4;
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="ps-4 text-muted-foreground">{C.shop}</TableHead>
            <TableHead className="text-muted-foreground">{C.paid}</TableHead>
            {covers ? <TableHead className="text-muted-foreground">{C.covers}</TableHead> : null}
            {sent ? <TableHead className="text-muted-foreground">{C.sent}</TableHead> : null}
            <TableHead className="pe-4 text-muted-foreground">{C.status}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <React.Fragment key={group.key}>
              {group.key ? (
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead scope="colgroup" colSpan={span} className="h-auto p-0">
                    <span className={MONTH_BAR}>
                      <MonthBar group={group} />
                    </span>
                  </TableHead>
                </TableRow>
              ) : null}
              {group.rows.map((p) => (
                <TableRow
                  key={p.id}
                  onClick={() => onOpen(p.shopId)}
                  className={cn(
                    p.shopId && 'cursor-pointer',
                    p.shopId === openId && openId && 'bg-primary-soft hover:bg-primary-soft',
                  )}
                >
                  <TableCell className="py-3 ps-4">
                    <span className="flex min-w-0 items-center gap-3">
                      <ShopFace name={p.shopName} />
                      <span className="flex max-w-48 min-w-0 flex-col">
                        <button
                          type="button"
                          disabled={!p.shopId}
                          className="truncate rounded-sm text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {p.shopName}
                        </button>
                        {p.isTest ? <TestBadge /> : null}
                        {p.shopId ? null : (
                          <span className="text-xs text-muted-foreground">{P.deletedShop}</span>
                        )}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col tabular-nums">
                      <span className="font-semibold">{formatPeso(p.amount)}</span>
                      <span className="text-xs text-muted-foreground">
                        {paidForText(p)} · {method(p)}
                      </span>
                    </span>
                  </TableCell>
                  {covers ? (
                    <TableCell className="tabular-nums">
                      {p.status === 'approved' ? (
                        p.coversFrom ? (
                          <span className="flex flex-col">
                            <span className="font-medium">{yearDay(p.coversFrom)}</span>
                            <span className="text-xs text-muted-foreground">
                              {D.coversTo(yearDay(p.coversUntil))}
                            </span>
                          </span>
                        ) : (
                          <span className="font-medium">{D.coversTo(yearDay(p.coversUntil))}</span>
                        )
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  ) : null}
                  {sent ? (
                    <TableCell>
                      <span className="flex flex-col tabular-nums">
                        <span>{formatManila(p.submittedAt, 'full')}</span>
                        <span className="max-w-40 truncate text-xs text-muted-foreground">
                          {p.reference ? D.ref(p.reference) : p.recorded ? P.recorded : D.noRef}
                        </span>
                      </span>
                    </TableCell>
                  ) : null}
                  <TableCell className="pe-4">
                    <PaymentBadge status={p.status} />
                  </TableCell>
                </TableRow>
              ))}
            </React.Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------- coming up

interface Coming {
  shop: AdminShopRow;
  end: PlanEnd;
}

/** Live shops by the day their plan or trial ends, the late ones first. Test shops and closing ones stay out. */
function comingUp(shops: readonly AdminShopRow[], now: number): Coming[] {
  return shops
    .flatMap((shop) => {
      const end = planEndOf(shop, now);
      return end && !shop.isTest && shop.closesOn === null ? [{ shop, end }] : [];
    })
    .sort((a, b) => a.end.day.localeCompare(b.end.day));
}

function ComingList({
  rows,
  openId,
  onOpen,
}: {
  rows: Coming[];
  openId: string | undefined;
  onOpen: (shopId: string) => void;
}) {
  const groups = groupBy(rows, (c) => (c.end.left < 0 ? 'late' : c.end.day.slice(0, 7)));
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => (
        <section
          key={group.key}
          className="-mx-4 overflow-hidden border-y bg-card md:mx-0 md:rounded-2xl md:border md:shadow-xs"
        >
          <h2 className={cn(MONTH_BAR, 'border-b bg-muted/60')}>
            <span className={cn(group.key === 'late' && 'text-destructive-text')}>
              {group.key === 'late' ? D.coming.late : monthTitle(`${group.key}-01`)}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">
              {D.coming.total(
                group.rows.length,
                formatPeso(group.rows.reduce((t, c) => t + c.shop.priceMonthly, 0)),
              )}
            </span>
          </h2>
          <ul>
            {group.rows.map(({ shop, end }) => (
              <li
                key={shop.id}
                className={cn(
                  'relative flex items-center gap-3 border-b px-4 py-3 last:border-b-0 hover:bg-muted/40',
                  shop.id === openId && 'bg-primary-soft hover:bg-primary-soft',
                )}
              >
                <ShopFace name={shop.name} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <button
                    type="button"
                    onClick={() => onOpen(shop.id)}
                    className="truncate text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                  >
                    {shop.name}
                  </button>
                  <span className="truncate text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatPeso(shop.priceMonthly)}
                    </span>{' '}
                    · {end.trial ? D.coming.trial : D.coming.renew}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="text-sm font-semibold tabular-nums">{yearDay(end.day)}</span>
                  <DaysLeft end={end} />
                </span>
                {end.left <= 7 ? (
                  <span className="relative z-10 hidden shrink-0 sm:block">
                    <RemindButton shop={shop} />
                  </span>
                ) : null}
                <ChevronRightIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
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
