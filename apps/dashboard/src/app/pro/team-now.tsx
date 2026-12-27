import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, ChevronRightIcon, WalletIcon } from 'lucide-react';
import { formatPeso, formatPesoShort, manilaDate } from '@smartapp/core';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
  CircularProgressValueText,
} from '@smartapp/ui/components/circular-progress';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { CARD, HomeCard } from '../home/home-card.js';
import { useShop } from '../shop.js';
import { AskCard } from './ask-card.js';
import { GiveLaterList } from './give-later.js';
import { drawerDay } from './drawer-row.js';
import { roleLook } from './people.js';
import { StaffFace } from './staff-face.js';
import { usePro } from './store.js';
import { useWeekGoal } from './use-week-goal.js';
import { findPerson, usePeople } from './use-pro.js';

/** What Pro adds to Home: who is on now, anything that needs a yes or a talk, and the week's goal. */
export function ProHome({ now }: { now: Date }) {
  const shop = useShop();
  const people = usePeople();
  const asks = usePro((s) => s.asks).filter((a) => a.state === 'waiting');
  const short = usePro((s) => s.drawers).find((d) => !d.looked && d.counted < d.expected);
  const week = useWeekGoal(manilaDate(now));
  const on = people.filter((p) => p.shift?.on);
  // Nobody on the team yet: the first-day card at the top of Home says what to do.
  if (people.length < 2) return null;
  return (
    <div className="grid gap-3 md:gap-4 lg:grid-cols-8">
      <HomeCard
        id="team-now"
        title="Your team now"
        className="lg:col-span-5"
        action={
          <Button
            variant="ghost"
            size="sm"
            className="-my-1.5 -mr-2 h-11 gap-1 font-bold text-primary md:h-8"
            nativeButton={false}
            render={<Link to="/team" preload="intent" />}
          >
            Team
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        }
      >
        {asks.map((a) => (
          <AskCard
            key={a.id}
            ask={a}
            now={now.getTime()}
            className="rounded-2xl border border-warning/50 p-3.5"
          />
        ))}
        <GiveLaterList now={now.getTime()} />
        <ul className="grid grid-cols-3 gap-2">
          {on.map((p) => (
            <li key={p.id}>
              <Link
                to="/team"
                search={{ person: p.id }}
                className="flex flex-col items-center gap-2 rounded-2xl bg-muted/50 px-1 py-3 text-center transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:px-3 sm:text-left"
              >
                <StaffFace person={p} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-bold">{p.first}</span>
                  <span className="truncate text-xs text-muted-foreground tabular-nums">
                    {p.orders} {p.role === 'kitchen' ? 'made' : 'orders'}
                    <span className="max-sm:hidden"> · {roleLook(p.role, shop.kind).name}</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {short ? (
          <Link
            to="/team/drawers"
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-destructive-soft px-3.5 py-2 text-destructive-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <WalletIcon aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-bold">
                {findPerson(people, short.who).first}’s drawer was{' '}
                {formatPeso(short.expected - short.counted)} short
              </span>{' '}
              {drawerDay(short.day).toLowerCase()}
            </span>
            <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        ) : null}
      </HomeCard>
      {week ? (
        <Link
          to="/sales"
          className={cn(
            CARD,
            'flex-row items-center gap-4 transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring lg:col-span-3',
          )}
        >
          <CircularProgress
            value={week.percent}
            size={96}
            thickness={10}
            getValueText={() => `${week.percent}%`}
            aria-label="This week’s goal"
            className="shrink-0"
          >
            <CircularProgressIndicator>
              <CircularProgressTrack className="text-muted" />
              <CircularProgressRange
                className={week.left === 0 ? 'text-success' : 'text-chart-1'}
              />
            </CircularProgressIndicator>
            <CircularProgressValueText className="text-xl font-extrabold text-foreground tabular-nums" />
          </CircularProgress>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-base font-bold">This week’s goal</span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {formatPesoShort(week.sales)} of {formatPesoShort(week.goal)}
            </span>
            <span className="text-sm font-semibold">
              {week.left === 0 ? 'Reached. Great week!' : `${formatPeso(week.left)} to go`}
            </span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      ) : (
        <Skeleton className="h-32 rounded-xl lg:col-span-3" />
      )}
    </div>
  );
}
