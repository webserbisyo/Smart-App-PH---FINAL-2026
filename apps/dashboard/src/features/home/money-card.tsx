import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, WalletIcon } from 'lucide-react';
import {
  formatPeso,
  homeWords,
  sharePercent,
  type HomeMoney,
  type HomePeriodData,
  type HomePlace,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { IconTile } from '@smartapp/ui/components/reui/icon-tile';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { CountUp } from '@smartapp/ui/compositions/count-up';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { useCan } from '@/app/me';
import { PLACE_ICON, placeName, placeTone, type PlaceTone } from '@/app/pay-place';
import { HomeCard } from '@/app/home/home-card';
import { OrderBars } from './order-bars.js';

const W = homeWords.money;
// Recharts loads only when Home shows (T57).
const MoneyRing = React.lazy(() => import('./money-rings.js'));

/**
 * A peso amount. Only the period's big total counts up (`count`, decision T110); every other amount shows
 * its final value at once, so the page settles as soon as the data arrives.
 */
export function PesoTicker({
  centavos,
  count = false,
  className,
}: {
  centavos: number;
  count?: boolean;
  className?: string;
}) {
  if (!count) return <span className={cn('tabular-nums', className)}>{formatPeso(centavos)}</span>;
  const whole = centavos % 100 === 0;
  return (
    <span className={cn('tabular-nums', className)}>
      <span aria-hidden="true">
        {centavos < 0 ? '−' : ''}₱
        <CountUp value={Math.abs(centavos) / 100} decimalPlaces={whole ? 0 : 2} />
      </span>
      <span className="sr-only">{formatPeso(centavos)}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Paid, To check, Not paid yet: one thin bar and its legend (T84). Status colours only ever mean status.

function StatusBar({ money }: { money: HomeMoney }) {
  const parts = [
    { key: 'paid', value: money.paid, className: 'bg-success' },
    { key: 'check', value: money.toCheck, className: 'bg-warning' },
    { key: 'not', value: money.notPaid, className: 'bg-muted-foreground/40' },
  ].filter((p) => p.value > 0);
  return (
    <div
      role="img"
      aria-label={W.statusAria(
        formatPeso(money.paid),
        formatPeso(money.toCheck),
        formatPeso(money.notPaid),
      )}
      className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
    >
      {parts.map((p) => (
        <span
          key={p.key}
          style={cssVars({ '--part': `${(p.value / Math.max(1, money.sales)) * 100}%` })}
          className={cn('block h-full w-(--part) min-w-1 rounded-full', p.className)}
        />
      ))}
    </div>
  );
}

function StatusRow({
  dot,
  label,
  value,
  to,
}: {
  dot: string;
  label: string;
  value: number;
  // To check opens the photos in Messages.
  to?: boolean;
}) {
  const row = (
    <>
      <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', dot)} />
      <span className="flex min-w-0 flex-1 items-center gap-1 font-semibold text-muted-foreground">
        <span className="truncate">{label}</span>
        {to ? <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" /> : null}
      </span>
      <PesoTicker centavos={value} className="font-bold" />
    </>
  );
  const line = 'flex items-center gap-2.5 text-sm';
  if (to)
    return (
      <li>
        <Link
          to="/messages"
          className={cn(
            line,
            '-mx-2 min-h-11 rounded-lg px-2 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8',
          )}
        >
          {row}
        </Link>
      </li>
    );
  return <li className={cn(line, 'min-h-8')}>{row}</li>;
}

function Status({ money }: { money: HomeMoney }) {
  return (
    <div className="flex flex-col gap-2">
      <StatusBar money={money} />
      <ul className="flex flex-col">
        <StatusRow dot="bg-success" label={W.received} value={money.paid} />
        <StatusRow
          dot="bg-warning"
          label={W.checkRow}
          value={money.toCheck}
          to={money.toCheckOrders > 0}
        />
        <StatusRow dot="bg-muted-foreground/40" label={W.collectRow} value={money.notPaid} />
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Where it is: one ring per place and one row each (T84). Colours follow the place, never its size.

function nameOf(place: HomePlace): string {
  return placeName(place.kind, place.bank);
}

/** The row's one line: what came in and what is still out, nothing the ring already says. */
function stateLine(place: HomePlace, live: boolean): string {
  if (place.orders === 0) return W.nothingYet;
  if (place.kind === 'drawer') {
    const held = live ? W.inDrawer(formatPeso(place.paid)) : W.taken(formatPeso(place.paid));
    return place.notPaidOrders > 0
      ? `${held} · ${W.collectLine(place.notPaidOrders, formatPeso(place.notPaid))}`
      : held;
  }
  const out: string[] = [];
  if (place.toCheckOrders > 0)
    out.push(W.checkLine(place.toCheckOrders, formatPeso(place.toCheck)));
  if (place.notPaidOrders > 0)
    out.push(W.notSentLine(place.notPaidOrders, formatPeso(place.notPaid)));
  return out.length > 0 ? out.join(' · ') : W.allIn;
}

// Ring cells: four fit a phone row, more wrap three to a row; wider screens keep them on one line.
const RING_BASIS: Readonly<Record<number, string>> = {
  1: 'basis-1/3 sm:basis-1/4',
  2: 'basis-1/3 sm:basis-1/4',
  3: 'basis-1/3 sm:basis-1/4',
  4: 'basis-1/4',
  5: 'basis-1/3 sm:basis-1/5',
  6: 'basis-1/3 sm:basis-1/6',
};

export interface ShareRing {
  key: string;
  label: string;
  // Share of the total, 0 to 100.
  percent: number;
  tone: PlaceTone;
}

/** Labelled rings, one per share (T84), shared by the Sales card and Where the money came from. */
export function ShareRings({ rings, label }: { rings: readonly ShareRing[]; label: string }) {
  const basis = RING_BASIS[rings.length] ?? 'basis-1/3';
  return (
    <ul aria-label={label} className="flex flex-wrap justify-center gap-y-3">
      {rings.map((r) => (
        <li
          key={r.key}
          aria-hidden="true"
          className={cn('flex min-w-0 flex-col items-center gap-1.5 px-1', basis)}
        >
          <div className="relative size-18 sm:size-20">
            <React.Suspense fallback={<Skeleton className="size-full rounded-full" />}>
              <MoneyRing slice={{ key: r.key, percent: r.percent, color: r.tone.color }} />
            </React.Suspense>
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-extrabold tabular-nums">
              {r.percent}%
            </span>
          </div>
          <span className="flex max-w-full min-w-0 items-center gap-1 text-xs font-semibold">
            <span className={cn('size-2 shrink-0 rounded-full', r.tone.bg)} />
            <span className="truncate">{r.label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Rings({ places, sales }: { places: readonly HomePlace[]; sales: number }) {
  return (
    <ShareRings
      label={places
        .map((p) => W.ringAria(nameOf(p), sharePercent(p.sales, sales), formatPeso(p.sales)))
        .join(', ')}
      rings={places.map((p) => ({
        key: p.key,
        label: nameOf(p),
        percent: sharePercent(p.sales, sales),
        tone: placeTone(p.slot),
      }))}
    />
  );
}

function ShareBar({ places, sales }: { places: readonly HomePlace[]; sales: number }) {
  return (
    <div
      role="img"
      aria-label={places
        .map((p) => W.ringAria(nameOf(p), sharePercent(p.sales, sales), formatPeso(p.sales)))
        .join(', ')}
      className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
    >
      {places
        .filter((p) => p.sales > 0)
        .map((p) => (
          <span
            key={p.key}
            style={cssVars({ '--part': `${(p.sales / Math.max(1, sales)) * 100}%` })}
            className={cn('block h-full w-(--part) min-w-1 rounded-full', placeTone(p.slot).bg)}
          />
        ))}
    </div>
  );
}

function PlaceRow({
  place,
  live,
  day,
  compact = false,
}: {
  place: HomePlace;
  live: boolean;
  // On the Sales card: the name, how many orders and the total; the rest is in the details.
  compact?: boolean;
  // The one day the card shows ("today" or a date), so the row can open that day's orders; null for a range.
  day: string | null;
}) {
  const Icon = PLACE_ICON[place.kind];
  const tone = placeTone(place.slot);
  const name = nameOf(place);
  const state = stateLine(place, live);
  const linked = day !== null && place.kind !== 'other' && place.orders > 0;
  const inner = (
    <>
      <ItemMedia>
        {place.kind === 'gcash' || place.kind === 'maya' ? (
          // T156: GCash and Maya show their own marks, on white as the brands ask.
          <IconTile
            variant="outline"
            size="default"
            aria-hidden="true"
            className="border-brand-chip-edge bg-brand-chip dark:bg-brand-chip"
          >
            <BrandMark name={place.kind} className={place.kind === 'maya' ? 'h-2 w-7' : 'size-5'} />
          </IconTile>
        ) : (
          <IconTile variant="soft" size="default" aria-hidden="true" className={tone.text}>
            <Icon />
          </IconTile>
        )}
      </ItemMedia>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="w-full min-w-0 font-semibold">
          <span className="truncate">{name}</span>
          {compact ? null : place.ending ? (
            <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
              {W.ending(place.ending)}
            </span>
          ) : place.kind === 'drawer' ? (
            <span className="shrink-0 text-xs font-medium text-muted-foreground">
              {W.drawerHint}
            </span>
          ) : null}
        </ItemTitle>
        <ItemDescription className="line-clamp-2 text-xs">
          {compact ? W.orders(place.orders) : state}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="flex-col items-end gap-0">
        <PesoTicker centavos={place.sales} className="text-sm font-bold" />
        {compact ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {W.orders(place.orders)}
          </span>
        )}
      </ItemActions>
      {linked ? (
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
    </>
  );
  const label = W.rowAria(name, formatPeso(place.sales), state);
  if (linked)
    return (
      <li>
        <Item
          size="sm"
          className="flex-nowrap px-2"
          render={
            <Link
              to="/orders"
              search={{ view: 'list', day: day ?? undefined, pay: place.key }}
              aria-label={label}
            />
          }
        >
          {inner}
        </Item>
      </li>
    );
  return (
    <li aria-label={label}>
      <Item size="sm" className="flex-nowrap px-2">
        {inner}
      </Item>
    </li>
  );
}

/** A shop that only takes cash sees where GCash, Maya or a bank would show. */
function OnlyCash() {
  const canSet = useCan('settings:manage');
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-muted/50 p-3">
      <WalletIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">{W.onlyCash}</p>
      {canSet ? (
        <Button
          variant="outline"
          className="h-11 md:h-8"
          nativeButton={false}
          render={<Link to="/settings/payments" />}
        >
          {W.addPayments}
        </Button>
      ) : null}
    </div>
  );
}

/** Where the money is (T84), in the sales details (T194): a ring and a row per place, empty ones too. */
export function WhereCard({
  money,
  live,
  day,
  periodText,
  className,
}: {
  money: HomeMoney;
  live: boolean;
  day: string | null;
  periodText: string;
  className?: string | undefined;
}) {
  const places = money.places;
  const isPhone = useFormFactor() === 'phone';
  return (
    <HomeCard id="where" title={W.where} hint={periodText} className={className}>
      {money.orders === 0 ? (
        <p className="flex min-h-40 flex-1 items-center justify-center text-center text-sm text-muted-foreground">
          {W.empty}
        </p>
      ) : (
        <>
          {/* Phones: one thin bar over the rows; the rings repeated the rows (T93). */}
          {isPhone ? (
            <ShareBar places={places} sales={money.sales} />
          ) : (
            <Rings places={places} sales={money.sales} />
          )}
          <ul className="flex flex-col gap-1">
            {places.map((p) => (
              <PlaceRow key={p.key} place={p} live={live} day={day} />
            ))}
          </ul>
        </>
      )}
    </HomeCard>
  );
}

/**
 * Sales for the picked period (T83, T194): what came in out of what is due, one bar for received, to check
 * and to collect, a row per place that took money, then the orders by hour. No comparisons.
 */
export function MoneyCard({
  data,
  periodText,
  live,
  day,
  action,
  className,
}: {
  data: HomePeriodData;
  periodText: string;
  // The period picker, top right.
  action: React.ReactNode;
  // Today: the drawer holds the cash now; a past period only took it.
  live: boolean;
  // The one day shown ("today" or a date), for the rows' Orders links; null for more than one day.
  day: string | null;
  className?: string | undefined;
}) {
  const { money } = data;
  const used = money.places.filter((p) => p.orders > 0);
  const onlyCash = money.places.length > 0 && money.places.every((p) => p.kind === 'drawer');
  return (
    <HomeCard
      id="sales-total"
      title={live ? W.titleToday : W.title}
      hint={
        <>
          <span className="sr-only">{periodText}: </span>
          {W.orders(money.orders)}
          {money.average === null ? null : (
            <>
              {' · '}
              {W.average.toLowerCase()} {formatPeso(money.average)}
            </>
          )}
        </>
      }
      action={action}
      className={className}
    >
      <p className="flex flex-wrap items-baseline gap-x-2.5">
        <PesoTicker
          centavos={money.paid}
          count
          className={cn(
            'text-4xl font-extrabold tracking-tight',
            money.orders === 0 && 'text-muted-foreground',
          )}
        />
        {money.orders > 0 ? (
          <span className="text-sm font-semibold text-muted-foreground tabular-nums">
            {W.receivedOf(formatPeso(money.sales))}
          </span>
        ) : null}
      </p>
      {money.orders > 0 ? <Status money={money} /> : null}
      {used.length > 0 ? (
        <div className="border-t pt-2">
          <ul className="-mx-2 flex flex-col">
            {used.map((p) => (
              <PlaceRow key={p.key} place={p} live={live} day={day} compact />
            ))}
          </ul>
        </div>
      ) : null}
      {onlyCash ? <OnlyCash /> : null}
      <OrderBars data={data} />
    </HomeCard>
  );
}

/** The card's shape while the numbers load, so nothing moves when they arrive. */
export function MoneyCardSkeleton() {
  return (
    <>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-2.5 w-full rounded-full" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-6 rounded-md" />
        ))}
      </div>
      <div className="flex flex-col gap-2 border-t pt-3">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-12 rounded-lg" />
        ))}
      </div>
      <Skeleton className="mt-auto h-24 rounded-lg" />
    </>
  );
}
