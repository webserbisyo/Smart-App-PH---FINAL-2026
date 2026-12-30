import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, ChevronRightIcon, IdCardIcon } from 'lucide-react';
import {
  callName,
  formatPeso,
  formatPesoShort,
  jobText,
  salesWords,
  weekView,
  type SalesData,
  type StaffFaceData,
  type Team,
} from '@smartapp/core';
import { useSales, useSalesWeek, useTeam } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { CARD, HomeCard } from '../home/home-card.js';
import { useCan } from '../me.js';
import { useShopKind } from '../shop.js';
import { StaffFace, staffName } from '../team/staff-face.js';
import { useIsPro } from '../use-is-pro.js';
import { GoalRing } from './goal-ring.js';

const W = salesWords.home;
const FACES_MAX = 6;

/** What Pro adds to Home (T233): who works today and what they did, and how far this week is. */
export function ProHome({ today }: { today: string }) {
  const may = useCan('sales:view');
  const { pro } = useIsPro();
  if (!may || !pro) return null;
  return (
    <div className="grid gap-3 md:gap-4 lg:grid-cols-8 lg:items-stretch">
      <TeamToday today={today} className="lg:col-span-5" />
      <GoalCard today={today} className="lg:col-span-3" />
    </div>
  );
}

interface Helper {
  face: StaffFaceData;
  // Orders they took and orders they made today.
  took: number;
  made: number;
  onNow: boolean;
}

/** Everyone who did something today or is logged in now: whoever is here first, then who did the most. */
function helpersOf(data: SalesData, team: Team | undefined): Helper[] {
  const out = new Map<string, Helper>();
  const at = (face: StaffFaceData): Helper => {
    const found = out.get(face.id) ?? { face, took: 0, made: 0, onNow: false };
    out.set(face.id, found);
    return found;
  };
  for (const { who, orders } of data.sellers) if (who.kind === 'person') at(who.face).took = orders;
  for (const { face, orders } of data.makers) at(face).made = orders;
  for (const person of team?.people ?? [])
    if (person.onNow && person.role !== 'owner') at(person).onNow = true;
  return [...out.values()].sort(
    (a, b) => Number(b.onNow) - Number(a.onNow) || b.took + b.made - (a.took + a.made),
  );
}

function TeamToday({ today, className }: { today: string; className: string }) {
  const owner = useCan('team:manage');
  // Who is on now is the owner's to see; a manager sees what each one did.
  const team = useTeam({ enabled: owner }).data;
  const { data, isError } = useSales({ from: today, to: today }, today);
  const kind = useShopKind();
  if (!isError && (!data || (owner && !team)))
    return <Skeleton className={cn('h-40 rounded-xl', className)} />;
  const helpers = data ? helpersOf(data, team) : [];
  const names = helpers.map((h) => staffName(h.face));
  const alone = owner && !team?.people.some((p) => p.role !== 'owner' && p.offAt === null);
  return (
    <HomeCard
      id="team-today"
      title={W.team}
      className={className}
      action={
        <Button
          variant="ghost"
          size="sm"
          className="-my-1.5 -mr-2 h-11 gap-1 font-bold text-primary md:h-8"
          nativeButton={false}
          render={<Link to={owner ? '/team' : '/sales/team'} preload="intent" />}
        >
          {owner ? W.toTeam : W.toSales}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      }
    >
      {helpers.length > 0 ? (
        <ul
          className={cn(
            'grid flex-1 content-center gap-2',
            // Two or four people sit in two columns, so nobody leaves an empty corner.
            helpers.length === 2 || helpers.length === 4
              ? 'grid-cols-2'
              : helpers.length > 2 && 'grid-cols-3',
          )}
        >
          {helpers.slice(0, FACES_MAX).map((h) => (
            <li key={h.face.id}>
              <Link
                to="/sales/team"
                search={{ period: 'today' }}
                className="flex h-full flex-col items-center gap-2 rounded-2xl bg-muted/50 px-1 py-3 text-center transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:px-3 sm:text-left"
              >
                <StaffFace person={h.face} />
                <span className="flex max-w-full min-w-0 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold max-sm:justify-center">
                    <span className="truncate">{callName(staffName(h.face), names)}</span>
                    {h.onNow ? (
                      <span className="size-2 shrink-0 rounded-full bg-success">
                        <span className="sr-only">{W.now}</span>
                      </span>
                    ) : null}
                  </span>
                  <span className="truncate text-xs text-muted-foreground tabular-nums">
                    {h.made > h.took ? W.made(h.made) : W.orders(h.took)}
                    <span className="max-sm:hidden"> · {jobText(h.face.role, kind).name}</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : alone ? (
        <Link
          to="/team"
          className="flex min-h-16 flex-1 items-center gap-3 rounded-2xl bg-muted/50 p-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-chart-3/15 text-chart-3"
          >
            <IdCardIcon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col text-sm">
            <span className="font-bold">{salesWords.team.addTitle}</span>
            <span className="text-muted-foreground">{salesWords.team.addLine}</span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </Link>
      ) : (
        <p className="flex min-h-16 flex-1 items-center text-sm text-muted-foreground">
          {W.nobody}
        </p>
      )}
    </HomeCard>
  );
}

function GoalCard({ today, className }: { today: string; className: string }) {
  const { data: week, isError } = useSalesWeek();
  if (!week) {
    if (isError) return null;
    return <Skeleton className={cn('h-32 rounded-xl', className)} />;
  }
  const view = weekView(week, today);
  return (
    <Link
      to="/sales"
      preload="intent"
      className={cn(
        CARD,
        'flex-row items-center gap-4 transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <GoalRing view={view} size={96} thickness={10}>
        <span className="text-xl font-extrabold tabular-nums">{view.percent}%</span>
      </GoalRing>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-bold">{W.goal}</span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {salesWords.goal.of(formatPesoShort(view.sales), formatPesoShort(view.goal))}
        </span>
        <span className="text-sm font-semibold">
          {view.toGo === 0
            ? salesWords.goal.reachedShort
            : salesWords.goal.toGo(formatPeso(view.toGo))}
        </span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
