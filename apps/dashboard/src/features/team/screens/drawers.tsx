import { CalculatorIcon, CoinsIcon, LockOpenIcon, TrophyIcon, WalletIcon } from 'lucide-react';
import { formatClock, formatPeso, startWords } from '@smartapp/core';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { PageEmpty } from '@/app/page-state';
import { DrawerRow } from '@/app/pro/drawer-row';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro, type DrawerRecord } from '@/app/pro/store';
import { findPerson, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { StartPage } from '@/app/start-page';
import { useTeamTabs } from '../tabs.js';

const W = startWords.drawers;
const START_ICONS = [CoinsIcon, WalletIcon, CalculatorIcon] as const;

/** Who closed exact the most times in a row, newest first; one good day is not a streak yet. */
function exactStreak(drawers: readonly DrawerRecord[]): { who: string; days: number } | null {
  let best: { who: string; days: number } | null = null;
  for (const who of new Set(drawers.map((d) => d.who))) {
    const mine = drawers.filter((d) => d.who === who).sort((a, b) => a.day - b.day);
    const miss = mine.findIndex((d) => d.counted !== d.expected);
    const days = miss === -1 ? mine.length : miss;
    if (days >= 2 && (best === null || days > best.days)) best = { who, days };
  }
  return best;
}

/** Cash drawers: what is open now, how often they match, and every closed one with who counted it. */
export function TeamDrawersScreen() {
  const tabs = useTeamTabs();
  const people = usePeople();
  const open = usePro((s) => s.open);
  const drawers = usePro((s) => s.drawers);
  const sorted = [...drawers].sort((a, b) => Number(a.looked) - Number(b.looked) || a.day - b.day);
  const streak = exactStreak(drawers);
  const exact = drawers.filter((d) => d.counted === d.expected).length;
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title="Cash drawers" tabs={tabs} tabsLabel="Team" />
      {open.length === 0 && drawers.length === 0 ? (
        <StartPage
          className="px-4 pt-3 md:px-6"
          picture="drawers"
          page="Drawers"
          title={W.title}
          body={W.body}
          steps={W.steps}
          icons={START_ICONS}
        />
      ) : (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
          <div className="grid gap-3 md:grid-cols-2 md:gap-4">
            {open.length === 0 ? (
              <PageEmpty
                variant="box"
                className="py-6 md:py-6"
                icon={<WalletIcon />}
                title="No drawer is open"
                description="A cashier counts the starting cash to open one."
              />
            ) : (
              open.map((d) => {
                const person = findPerson(people, d.who);
                return (
                  <section key={d.who} className={cn(CARD, 'rounded-2xl')}>
                    <div className="flex items-center gap-3.5">
                      <StaffFace person={person} size="lg" />
                      <div className="min-w-0 flex-1">
                        <h2 className="flex items-center gap-1.5 text-sm font-bold text-success-text">
                          <LockOpenIcon aria-hidden="true" className="size-4" />
                          {person.first}’s drawer is open
                        </h2>
                        <p className="text-2xl font-extrabold tabular-nums">{formatPeso(d.cash)}</p>
                        <p className="text-xs text-muted-foreground">
                          Should be inside now · since {formatClock(new Date(d.since))}
                        </p>
                      </div>
                    </div>
                  </section>
                );
              })
            )}
            <section className={cn(CARD, 'rounded-2xl')}>
              <div className="flex items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="flex size-16 shrink-0 items-center justify-center rounded-full bg-highlight/20 text-warning-text"
                >
                  <TrophyIcon className="size-7" />
                </span>
                <div>
                  <h2 className="text-sm font-bold">Exact drawers</h2>
                  <p className="text-2xl font-extrabold tabular-nums">
                    {exact} of {drawers.length}
                  </p>
                  {streak ? (
                    <p className="text-xs text-muted-foreground">
                      {findPerson(people, streak.who).first} was exact {streak.days} days in a row
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          </div>
          {drawers.length === 0 ? null : (
            <section
              aria-label="Closed drawers"
              className="overflow-hidden rounded-2xl border bg-card shadow-xs"
            >
              <h2 className="px-3.5 pt-3 text-base font-bold">Closed drawers</h2>
              <ul className="divide-y">
                {sorted.map((d) => (
                  <DrawerRow key={d.id} drawer={d} people={people} />
                ))}
              </ul>
            </section>
          )}
        </main>
      )}
    </div>
  );
}
