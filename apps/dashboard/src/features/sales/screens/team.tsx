import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ChefHatIcon,
  ClockIcon,
  IdCardIcon,
  PackageCheckIcon,
  ReceiptTextIcon,
  ShoppingBasketIcon,
  SparklesIcon,
  StampIcon,
  UserPlusIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  formatPeso,
  formatPesoShort,
  salesWords,
  sharePercent,
  type SalesData,
  type SalesMaker,
  type SalesSeller,
  type StaffFaceData,
  pointsWords,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { useCan } from '@/app/me';
import { PageEmpty } from '@/app/page-state';
import { useShopKind } from '@/app/shop';
import { JobTag, StaffFace, staffName } from '@/app/team/staff-face';
import { SalesTabPage } from '../frame.js';
import { TeamGrid } from '../team-grid.js';
import { SellerFace, sellerRows } from '../team-look.js';
import { useStampCard } from '@smartapp/data';

const W = salesWords.team;

/** Sales › Team: who took the orders, with faces, and what each person did well. */
export function SalesTeamScreen() {
  return <SalesTabPage tab="team">{({ data }) => <Team data={data} />}</SalesTabPage>;
}

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl bg-muted/60 px-1 py-2.5 text-center">
      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      <span className="text-sm font-extrabold tabular-nums">{value}</span>
      <span className="w-full truncate text-xs text-muted-foreground">{label}</span>
    </li>
  );
}

function Line({
  icon: Icon,
  tone,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  children: string;
}) {
  return (
    <p className="flex items-start gap-2 text-sm">
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', tone)} />
      <span className="font-semibold">{children}</span>
    </p>
  );
}

interface Worker {
  face: StaffFaceData;
  sold: SalesSeller | null;
  made: SalesMaker | null;
}

/** Everyone who did something on these days once, whether they sold, made or both. */
function workersOf(data: SalesData): Worker[] {
  const out = new Map<string, Worker>();
  for (const sold of data.sellers)
    if (sold.who.kind === 'person')
      out.set(sold.who.face.id, { face: sold.who.face, sold, made: null });
  for (const made of data.makers) {
    const known = out.get(made.face.id);
    out.set(made.face.id, known ? { ...known, made } : { face: made.face, sold: null, made });
  }
  return [...out.values()];
}

/** The cards fill their rows on a laptop, so three, four or five people never leave a hole. */
function cardsList(count: number): string {
  if (count === 1) return '';
  if (count === 2) return 'md:grid-cols-2';
  if (count === 4) return 'md:grid-cols-2 xl:grid-cols-4';
  return count === 5 ? 'md:grid-cols-2 xl:grid-cols-6' : 'md:grid-cols-2 xl:grid-cols-3';
}
function cardWidth(count: number, index: number): string {
  if (count < 3 || count === 4) return '';
  const pair = 'md:max-xl:last:odd:col-span-2';
  if (count !== 5) return pair;
  return cn(pair, index < 3 ? 'xl:col-span-2' : 'xl:col-span-3');
}

function WorkerCard({ worker, orders }: { worker: Worker; orders: number }) {
  const { face, sold, made } = worker;
  const MadeIcon = useShopKind() === 'food' ? ChefHatIcon : PackageCheckIcon;
  const sells = sold !== null && sold.orders > 0;
  const points = Boolean(useStampCard().data?.points);
  return (
    <>
      <div className="flex items-center gap-3">
        <StaffFace person={face} size="lg" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-base font-extrabold">{staffName(face)}</span>
          <JobTag job={face.role} />
        </span>
      </div>
      <ul className="flex gap-2">
        {sells ? (
          <>
            <Fact icon={ReceiptTextIcon} value={String(sold.orders)} label={W.orders} />
            <Fact
              icon={ShoppingBasketIcon}
              value={formatPesoShort(Math.round(sold.sales / sold.orders / 100) * 100)}
              label={W.average}
            />
          </>
        ) : null}
        {made && !sells ? (
          <>
            <Fact icon={MadeIcon} value={String(made.orders)} label={W.made} />
            {made.minutes === null ? null : (
              <Fact icon={ClockIcon} value={W.minutes(made.minutes)} label={W.toReady} />
            )}
          </>
        ) : null}
        {sold && (sells || sold.stamps > 0 || !made) ? (
          <Fact
            icon={StampIcon}
            value={String(sold.stamps)}
            label={points ? pointsWords.unit(sold.stamps) : W.stamps}
          />
        ) : null}
      </ul>
      <div className="mt-auto flex flex-col gap-1.5">
        {sold?.top ? (
          <Line icon={SparklesIcon} tone="text-highlight">
            {W.bestAt(sold.top.name, sold.top.qty)}
          </Line>
        ) : sold && !sells && !made ? (
          <Line icon={SparklesIcon} tone="text-highlight">
            {W.helped}
          </Line>
        ) : null}
        {sold && sold.joined > 0 ? (
          <Line icon={UserPlusIcon} tone="text-member-text">
            {W.joinedLine(sold.joined)}
          </Line>
        ) : null}
        {made && sells ? (
          <Line icon={MadeIcon} tone="text-muted-foreground">
            {W.alsoMade(made.orders)}
          </Line>
        ) : null}
        {made && !sells ? (
          <Line icon={SparklesIcon} tone="text-highlight">
            {made.minutes === null ? W.noTimes : W.madeShare(sharePercent(made.orders, orders))}
          </Line>
        ) : null}
      </div>
    </>
  );
}

function Team({ data }: { data: SalesData }) {
  const rows = sellerRows(data);
  const workers = workersOf(data);
  const total = data.numbers.sales;
  const top = rows.find((r) => r.key !== 'app' && r.seller.sales > 0);
  const app = rows.find((r) => r.key === 'app' && r.seller.orders > 0);
  // Nobody but the owner sold yet: say what a name on every sale is good for.
  const alone = !workers.some((w) => w.face.role !== 'owner');

  if (total === 0 && workers.length === 0)
    return (
      <>
        <PageEmpty
          icon={<UsersIcon className="size-8 text-muted-foreground" />}
          title={salesWords.states.empty}
          description={salesWords.states.emptyLine}
        />
        <AddTeam />
      </>
    );
  const sold = rows.filter((r) => r.seller.orders > 0);
  return (
    <>
      <section aria-labelledby="who-title" className={cn(CARD, 'gap-4 rounded-2xl')}>
        <div className="flex flex-col">
          <h2 id="who-title" className="text-lg font-extrabold">
            {top ? W.most(top.name, formatPeso(top.seller.sales)) : W.who}
          </h2>
          <p className="text-sm text-muted-foreground">
            {app ? W.fromApp(formatPeso(app.seller.sales)) : W.noApp}
          </p>
        </div>
        {total > 0 ? (
          <div aria-hidden="true" className="flex h-4 gap-0.5 overflow-hidden rounded-full">
            {sold.map((r) => (
              <span
                key={r.key}
                style={cssVars({ '--part': `${(r.seller.sales / total) * 100}%` })}
                className={cn('w-(--part) min-w-1', r.bar)}
              />
            ))}
          </div>
        ) : null}
        <ul
          className={cn(
            'grid gap-x-6 gap-y-1 sm:grid-cols-2',
            // One line for everybody, up to a whole team with the owner and the app.
            sold.length > 6
              ? 'xl:grid-cols-4'
              : 'xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none',
          )}
        >
          {sold.map((r) => (
            <li key={r.key} className="flex min-h-14 items-center gap-3">
              <SellerFace seller={r.seller} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span
                    aria-hidden="true"
                    className={cn('size-2.5 shrink-0 rounded-full', r.bar)}
                  />
                  <span className="truncate">{r.name}</span>
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  <span className="font-bold text-foreground">{formatPeso(r.seller.sales)}</span> ·{' '}
                  {W.share(sharePercent(r.seller.sales, total))}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {alone ? <AddTeam /> : null}
      {workers.length > 0 ? (
        <ul className={cn('grid gap-3 md:gap-4', cardsList(workers.length))}>
          {workers.map((worker, i) => (
            <li
              key={worker.face.id}
              className={cn(CARD, 'rounded-2xl', staggerIn(i), cardWidth(workers.length, i))}
            >
              <WorkerCard worker={worker} orders={data.numbers.orders} />
            </li>
          ))}
        </ul>
      ) : null}
      <TeamGrid rows={sold} data={data} />
    </>
  );
}

/** Only for the owner, who adds people: the page tells more once each helper has a PIN. */
function AddTeam(): React.ReactNode {
  if (!useCan('team:manage')) return null;
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3.5 shadow-xs">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-chart-3/15 text-chart-3"
      >
        <IdCardIcon className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm">
        <span className="block font-bold">{W.addTitle}</span>
        <span className="text-muted-foreground">{W.addLine}</span>
      </p>
      <Button
        className="h-11 font-bold max-sm:w-full md:h-10"
        nativeButton={false}
        render={<Link to="/team" />}
      >
        {W.add}
      </Button>
    </section>
  );
}
