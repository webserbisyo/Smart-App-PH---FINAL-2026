import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  FileSpreadsheetIcon,
  HourglassIcon,
  ShieldCheckIcon,
  WalletIcon,
} from 'lucide-react';
import {
  errorWords,
  formatPeso,
  salesWords,
  sharePercent,
  type HomePlace,
  type PeriodDates,
  type SalesData,
} from '@smartapp/core';
import { errorCodeOf, useDrawers, useSalesFile } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { notify } from '@smartapp/ui/compositions/notify';
import { DrawerRow } from '@/app/drawers/drawer-row';
import { HomeCard } from '@/app/home/home-card';
import { useCan } from '@/app/me';
import { PLACE_ICON, placeName } from '@/app/pay-place';
import { useCostsSheet } from '@/app/sales/costs-sheet';
import { useSupport } from '@/app/support';
import { SalesTabPage } from '../frame.js';
import { AskCosts, MoneyPath } from '../money-path.js';

const W = salesWords.money;
const DRAWERS_SHOWN = 4;

/** Sales › Money: from the menu price to what is left, where the money is now, the drawers and the Excel file. */
export function SalesMoneyScreen() {
  return (
    <SalesTabPage tab="money">
      {({ data, dates, now }) => <Money data={data} dates={dates} now={now} />}
    </SalesTabPage>
  );
}

function PlaceMark({ place }: { place: HomePlace }) {
  if (place.kind === 'gcash' || place.kind === 'maya')
    return (
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-card">
        <BrandMark name={place.kind} className={place.kind === 'maya' ? 'h-2.5 w-8' : 'size-6'} />
      </span>
    );
  const Icon = PLACE_ICON[place.kind];
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-text">
      <Icon aria-hidden="true" className="size-5" />
    </span>
  );
}

function Places({ money }: { money: SalesData['money'] }) {
  const places = money.places.filter((p) => p.sales > 0);
  const { toCheck, toCheckOrders, notPaid, notPaidOrders, sales } = money;
  return (
    <HomeCard id="places" title={W.where} className="rounded-2xl lg:col-span-5">
      {places.length === 0 ? (
        <p className="flex min-h-40 flex-1 items-center justify-center text-sm text-muted-foreground">
          {salesWords.best.none}
        </p>
      ) : (
        <ul className="flex flex-1 flex-col gap-1">
          {places.map((p) => (
            <li key={p.key} className="flex min-h-14 items-center gap-3">
              <PlaceMark place={p} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">
                  {placeName(p.kind, p.bank)}
                  {p.ending ? (
                    <span className="font-medium text-muted-foreground"> ···{p.ending}</span>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {W.share(p.orders, sharePercent(p.sales, sales))}
                </span>
              </span>
              <span className="text-base font-extrabold tabular-nums">{formatPeso(p.sales)}</span>
            </li>
          ))}
        </ul>
      )}
      {toCheck > 0 ? (
        <Link
          to="/messages"
          className="flex min-h-14 items-center gap-3 rounded-xl bg-warning-soft p-2.5 text-warning-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShieldCheckIcon aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="font-bold">{W.toCheck(formatPeso(toCheck))}</span>
            {' · '}
            {W.waiting(toCheckOrders)}
          </span>
          <ArrowRightIcon aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      ) : null}
      {notPaid > 0 ? (
        <p className="flex min-h-11 items-center gap-3 rounded-xl bg-muted/60 p-2.5 text-sm">
          <HourglassIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="font-bold">{W.toCollect(formatPeso(notPaid))}</span>
            <span className="text-muted-foreground"> · {W.orders(notPaidOrders)}</span>
          </span>
        </p>
      ) : null}
    </HomeCard>
  );
}

/** The drawers that need a look first, then the newest ones; a tap opens it on Team. */
function Drawers({ now }: { now: Date }) {
  const navigate = useNavigate();
  const { data, isPending } = useDrawers({ enabled: true });
  const first = data?.pages[0];
  const seen = new Set(first?.look.map((d) => d.id));
  const shown = first
    ? [...first.look, ...first.drawers.filter((d) => !seen.has(d.id))].slice(0, DRAWERS_SHOWN)
    : [];
  return (
    <section
      aria-labelledby="drawers-title"
      className="overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <div className="flex items-center justify-between gap-3 px-3.5 pt-3 pb-1">
        <h2 id="drawers-title" className="text-base font-bold">
          {W.drawers}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          className="-mr-2 h-11 gap-1 font-bold text-primary md:h-8"
          nativeButton={false}
          render={<Link to="/team/drawers" preload="intent" />}
        >
          {W.allDrawers}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
      {isPending ? (
        <Skeleton className="mx-3.5 mb-3.5 h-16 rounded-xl" />
      ) : shown.length === 0 ? (
        <p className="flex items-center gap-2.5 px-3.5 pt-1 pb-4 text-sm text-muted-foreground">
          <WalletIcon aria-hidden="true" className="size-5 shrink-0" />
          {W.noDrawers}
        </p>
      ) : (
        <ul className="divide-y">
          {shown.map((d) => (
            <DrawerRow
              key={d.id}
              drawer={d}
              now={now}
              onOpen={() => void navigate({ to: '/team/drawers', search: { drawer: d.id } })}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Bookkeeper({ dates }: { dates: PeriodDates }) {
  const file = useSalesFile();
  const download = async () => {
    try {
      const made = await file.mutateAsync({ from: dates.from, to: dates.to });
      const link = document.createElement('a');
      link.href = made.url;
      link.download = made.fileName;
      link.click();
      notify({ title: W.downloaded, tone: 'success' });
    } catch (error) {
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    }
  };
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-xs">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-success-soft text-success-text"
      >
        <FileSpreadsheetIcon className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="block font-bold">{W.book}</span>
        <span className="text-muted-foreground">{W.bookLine}</span>
      </p>
      <Button
        variant="outline"
        className="h-11 gap-1.5 font-bold max-sm:w-full md:h-10"
        disabled={file.isPending}
        onClick={() => void download()}
      >
        {file.isPending ? <Spinner /> : null}
        {W.download}
      </Button>
    </section>
  );
}

function Money({ data, dates, now }: { data: SalesData; dates: PeriodDates; now: Date }) {
  const costs = useCostsSheet();
  // The file names every order, so it goes to the owner alone, and never to our help.
  const helped = useSupport() !== null;
  const mayTake = useCan('files:manage') && !helped;
  const missing = data.path.left === null ? (data.costs?.missing ?? 0) : 0;
  return (
    <>
      <div className="grid gap-3 md:gap-4 lg:grid-cols-12">
        <HomeCard id="path" title={W.title} className="rounded-2xl lg:col-span-7">
          <MoneyPath path={data.path} fill={missing === 0} />
          {missing > 0 ? <AskCosts missing={missing} onCosts={() => costs.open()} /> : null}
        </HomeCard>
        <Places money={data.money} />
      </div>
      <Drawers now={now} />
      {mayTake ? <Bookkeeper dates={dates} /> : null}
      {costs.sheet}
    </>
  );
}
