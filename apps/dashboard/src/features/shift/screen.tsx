import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  BanknoteArrowUpIcon,
  CheckIcon,
  ClockIcon,
  EyeOffIcon,
  FlameIcon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  SearchIcon,
  StampIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatClock, formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { rewardReady } from '@smartapp/ui/compositions/celebrate';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { useNow } from '@/app/orders/use-now';
import { LogRow } from '@/app/pro/log-look';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro, type DrawerRecord } from '@/app/pro/store';
import { findPerson, useMe, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { CashCount, countTotal, piecesOf, type Count } from './cash-count.js';
import { TakeCash } from './take-cash.js';

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="flex flex-1 flex-col items-center gap-1 rounded-2xl bg-muted/60 px-2 py-3 text-center">
      <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
      <span className="text-xl font-extrabold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </li>
  );
}

/** Sample buttons: the demo has no real cash to count, so these tap the bills for you. */
function SampleFill({ options }: { options: readonly { label: string; fill: () => void }[] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed p-2.5 text-xs text-muted-foreground">
      Only in this demo:
      {options.map((o) => (
        <Button key={o.label} variant="secondary" size="sm" className="h-9" onClick={o.fill}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

/** How many of my last drawers were exact, newest first. */
function streakOf(drawers: readonly DrawerRecord[], mine: (d: DrawerRecord) => boolean): number {
  let n = 0;
  for (const d of drawers.filter(mine)) {
    if (d.counted !== d.expected) break;
    n += 1;
  }
  return n;
}

/**
 * My drawer (cashier): count the starting cash, see how the day goes, count again at the end. The amount
 * that should be there is never shown, so a short drawer can't be hidden by typing the right number.
 */
export function ShiftScreen() {
  const me = useMe();
  const people = usePeople();
  const now = useNow(30_000);
  const drawer = usePro((s) => s.open.find((d) => findPerson(people, d.who).id === me.person.id));
  const drawers = usePro((s) => s.drawers);
  const log = usePro((s) => s.log);
  const openDrawer = usePro((s) => s.openDrawer);
  const closeDrawer = usePro((s) => s.closeDrawer);
  const lock = usePro((s) => s.lock);
  const [count, setCount] = React.useState<Count>({});
  const [closing, setClosing] = React.useState(false);
  const [tries, setTries] = React.useState(0);
  const [result, setResult] = React.useState<'exact' | 'off' | null>(null);
  const [taking, setTaking] = React.useState(false);
  const total = countTotal(count);
  const isMine = (d: DrawerRecord) => findPerson(people, d.who).id === me.person.id;
  const streak = streakOf(drawers, isMine);
  const boss = people.find((p) => p.role === 'owner');

  const finish = () => {
    if (!drawer) return;
    const exact = total === drawer.cash;
    // One quiet second try before it is saved; it never says how much or which way.
    if (!exact && tries === 0) {
      setTries(1);
      return;
    }
    closeDrawer(drawer.who, total);
    setResult(exact ? 'exact' : 'off');
    setClosing(false);
    setCount({});
    setTries(0);
    if (exact) void rewardReady();
  };

  const frame = (title: string, body: React.ReactNode, wide = false) => (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={title} />
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col gap-4 px-4 pt-4 md:px-6',
          wide ? 'max-w-6xl lg:grid lg:grid-cols-2 lg:items-start lg:gap-5' : 'max-w-2xl',
        )}
      >
        {body}
      </main>
    </div>
  );

  if (result)
    return frame(
      'My drawer',
      <section className="m-auto flex w-full max-w-md flex-col items-center gap-4 py-8 text-center">
        <span className="relative">
          <StaffFace person={me.person} className="size-28" badge={false} />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -right-1 -bottom-1 flex size-11 items-center justify-center rounded-full ring-4 ring-background',
              result === 'exact'
                ? 'bg-success text-success-foreground'
                : 'bg-foreground text-background',
            )}
          >
            {result === 'exact' ? (
              <DrawnCheckIcon className="size-6" />
            ) : (
              <CheckIcon className="size-6" />
            )}
          </span>
        </span>
        <div>
          <h2 className="text-3xl font-extrabold">
            {result === 'exact' ? 'Exact!' : 'Drawer closed'}
          </h2>
          <p className="text-muted-foreground">
            {result === 'exact'
              ? `${streak} in a row. Nice work, ${me.person.first}.`
              : `Thank you, ${me.person.first}. ${boss?.first ?? 'The owner'} will check the count.`}
          </p>
        </div>
        <ul className="flex w-full gap-2">
          <Fact icon={ReceiptTextIcon} value={String(me.person.orders)} label="orders" />
          <Fact icon={StampIcon} value={String(me.person.stamps)} label="stamps" />
          <Fact icon={ClockIcon} value={`${me.person.minutes} min`} label="each" />
        </ul>
        <Button className="h-13 w-full gap-2 text-base font-bold" onClick={lock}>
          <ArrowLeftRightIcon aria-hidden="true" />
          Done, next person
        </Button>
        <Button variant="ghost" className="h-11" onClick={() => setResult(null)}>
          Open the drawer again
        </Button>
      </section>,
    );

  if (!drawer)
    return frame(
      'My drawer',
      <>
        <div className="flex items-center gap-3">
          <StaffFace person={me.person} size="lg" />
          <div>
            <h2 className="text-xl font-extrabold">Good day, {me.person.first}</h2>
            <p className="text-sm text-muted-foreground">
              Count the cash inside before the first order. Tap once for each bill.
            </p>
          </div>
        </div>
        <CashCount count={count} onChange={setCount} />
        <SampleFill
          options={[{ label: 'Fill ₱1,000', fill: () => setCount({ 100: 5, 50: 6, 20: 10 }) }]}
        />
        <Button
          className="sticky bottom-24 z-10 h-14 gap-2 text-base font-bold md:bottom-4"
          disabled={total === 0}
          onClick={() => {
            openDrawer(me.person.id, total);
            setCount({});
          }}
        >
          <LockOpenIcon aria-hidden="true" />
          {total === 0 ? 'Tap the bills to count' : `Start with ${formatPeso(total)}`}
        </Button>
      </>,
    );

  if (closing)
    return frame(
      'Count and close',
      <>
        <div className="flex items-start gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 size-11 shrink-0"
            aria-label="Back"
            onClick={() => {
              setClosing(false);
              setCount({});
              setTries(0);
            }}
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          {tries === 0 ? (
            <div className="pt-1.5">
              <h2 className="text-xl font-extrabold">Count all the cash inside</h2>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <EyeOffIcon aria-hidden="true" className="size-4 shrink-0" />
                What it should be stays hidden until you finish
              </p>
            </div>
          ) : (
            <div
              role="alert"
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 flex flex-1 items-start gap-3 rounded-2xl bg-warning-soft p-3.5 text-warning-text"
            >
              <RefreshCwIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <div className="text-sm">
                <h2 className="text-base font-extrabold">Not the same yet. Count once more</h2>
                <p>Look for bills stuck together, coins in the corner, and the ₱20 coins.</p>
              </div>
            </div>
          )}
        </div>
        <CashCount count={count} onChange={setCount} />
        <SampleFill
          options={[
            { label: 'Fill the right count', fill: () => setCount(piecesOf(drawer.cash)) },
            { label: '₱50 short', fill: () => setCount(piecesOf(drawer.cash - 5_000)) },
          ]}
        />
        <Button
          className="sticky bottom-24 z-10 h-14 gap-2 text-base font-bold md:bottom-4"
          disabled={total === 0}
          onClick={finish}
        >
          <LockIcon aria-hidden="true" />
          {total === 0
            ? 'Tap the bills to count'
            : tries === 0
              ? `Close with ${formatPeso(total)}`
              : `Yes, it is ${formatPeso(total)}`}
        </Button>
      </>,
    );

  const mine = log.filter((l) => findPerson(people, l.who).id === me.person.id).slice(0, 6);
  return frame(
    'My drawer',
    <>
      <div className="flex flex-col gap-4">
        <section className={cn(CARD, 'gap-4 rounded-2xl')}>
          <div className="flex items-center gap-3.5">
            <StaffFace person={me.person} size="xl" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-extrabold">Hi {me.person.first}</h2>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-success-text">
                <LockOpenIcon aria-hidden="true" className="size-4" />
                Drawer open since {formatClock(new Date(drawer.since))}
              </p>
              {streak > 1 ? (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <FlameIcon aria-hidden="true" className="size-4 text-highlight" />
                  Exact {streak} times in a row
                </p>
              ) : null}
            </div>
          </div>
          <ul className="flex gap-2">
            <Fact icon={ReceiptTextIcon} value={String(me.person.orders)} label="orders" />
            <Fact icon={StampIcon} value={String(me.person.stamps)} label="stamps given" />
            <Fact icon={ClockIcon} value={`${me.person.minutes} min`} label="each order" />
          </ul>
          <Button
            nativeButton={false}
            render={<Link to="/orders/new" />}
            className="h-13 gap-2 text-base font-bold"
          >
            <PlusIcon aria-hidden="true" />
            New order
          </Button>
        </section>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Button
            variant="outline"
            className="h-auto justify-start gap-3.5 rounded-2xl bg-card p-4 text-left whitespace-normal"
            onClick={() => setTaking(true)}
          >
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
            >
              <BanknoteArrowUpIcon className="size-6" />
            </span>
            <span className="flex flex-col">
              <span className="text-base font-bold">Take cash out</span>
              <span className="text-sm font-normal text-muted-foreground">
                Supplies, a rider. Needs a yes
              </span>
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto justify-start gap-3.5 rounded-2xl bg-card p-4 text-left whitespace-normal"
            onClick={() => setClosing(true)}
          >
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground"
            >
              <LockIcon className="size-6" />
            </span>
            <span className="flex flex-col">
              <span className="text-base font-bold">Count and close</span>
              <span className="text-sm font-normal text-muted-foreground">End of your shift</span>
            </span>
          </Button>
        </div>
      </div>
      <section className={cn(CARD, 'gap-1 rounded-2xl')}>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <SearchIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          What you did today
        </h2>
        <ul className="divide-y">
          {mine.map((l) => (
            <LogRow
              key={l.id}
              line={{ ...l, look: false }}
              people={people}
              now={now.getTime()}
              face={false}
            />
          ))}
        </ul>
      </section>
      <TakeCash open={taking} onOpenChange={setTaking} />
    </>,
    true,
  );
}
