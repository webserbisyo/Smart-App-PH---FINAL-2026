import * as React from 'react';
import {
  ActivityIcon,
  EyeOffIcon,
  HandCoinsIcon,
  KeyRoundIcon,
  LockIcon,
  PackageIcon,
  ReceiptTextIcon,
  SearchXIcon,
  ShieldCheckIcon,
  StampIcon,
} from 'lucide-react';
import { formatPeso, startWords } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { Scroller } from '@smartapp/ui/components/scroller';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty } from '@/app/page-state';
import { LOG_LOOK, LogRow, type LogGroup } from '@/app/pro/log-look';
import { StaffFace } from '@/app/pro/staff-face';
import type { StaffPerson } from '@/app/pro/people';
import { usePro, type LogKind, type LogLine } from '@/app/pro/store';
import { findPerson, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { StartPage } from '@/app/start-page';
import { useTeamTabs } from '../tabs.js';

const START_ICONS = [KeyRoundIcon, ShieldCheckIcon, LockIcon] as const;

type Pick = 'all' | Exclude<LogGroup, 'people'>;

/** Everything people did, newest first, as sentences with faces. Tap a face or a kind to see only that. */
export function TeamActivityScreen() {
  const tabs = useTeamTabs();
  const people = usePeople();
  const now = useNow(15_000).getTime();
  const log = usePro((s) => s.log);
  const [kind, setKind] = React.useState<Pick>('all');
  const [who, setWho] = React.useState<string | null>(null);
  const rows = log.filter(
    (l) =>
      (kind === 'all' || LOG_LOOK[l.kind].group === kind) &&
      (who === null || findPerson(people, l.who).id === who),
  );
  const chip = (Icon: typeof ActivityIcon, text: string) => (
    <>
      <Icon aria-hidden="true" />
      {text}
    </>
  );
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title="Team activity" tabs={tabs} tabsLabel="Team" />
      {log.length === 0 ? (
        <StartPage
          className="px-4 pt-3 md:px-6"
          picture="activity"
          page="Activity"
          title={startWords.activity.title}
          body={startWords.activity.body}
          steps={startWords.activity.steps}
          icons={START_ICONS}
        />
      ) : (
        <main className="grid w-full gap-3 px-4 pt-3 md:gap-4 md:px-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
            <Scroller orientation="horizontal" hideScrollbar className="-mx-4 px-4">
              <ToggleGroup
                value={who ? [who] : []}
                onValueChange={(next) => setWho(next[0] ?? null)}
                aria-label="Who"
                spacing={2}
                className="w-max"
              >
                {people.map((p) => (
                  <ToggleGroupItem
                    key={p.id}
                    value={p.id}
                    className="group/face h-auto w-18 flex-col gap-1.5 rounded-2xl px-1 py-2 aria-pressed:bg-primary-soft"
                  >
                    <StaffFace
                      person={p}
                      className={cn(
                        'size-13 transition-opacity',
                        who !== null && who !== p.id && 'opacity-45',
                      )}
                    />
                    <span className="w-full truncate text-xs font-semibold">{p.first}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Scroller>
            <ChoiceChips<Pick>
              label="Kind"
              value={kind}
              onChange={setKind}
              choices={[
                { value: 'all', label: chip(ActivityIcon, 'All') },
                { value: 'money', label: chip(HandCoinsIcon, 'Money') },
                { value: 'orders', label: chip(ReceiptTextIcon, 'Orders') },
                { value: 'stamps', label: chip(StampIcon, 'Stamps') },
                { value: 'stock', label: chip(PackageIcon, 'Stock') },
              ]}
            />
            <section className="rounded-2xl border bg-card px-3.5 shadow-xs">
              {rows.length === 0 ? (
                <PageEmpty
                  icon={<SearchXIcon />}
                  title="Nothing here today"
                  description="Pick another face or kind."
                />
              ) : (
                <ul className="divide-y">
                  {rows.map((l) => (
                    <LogRow key={l.id} line={l} people={people} now={now} />
                  ))}
                </ul>
              )}
            </section>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
              <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
              Nobody can delete or change this list, not even you.
            </p>
          </div>
          <MoneyOut log={log} people={people} />
        </main>
      )}
    </div>
  );
}

const OUT = ['give_back', 'discount', 'cash_out'] as const satisfies readonly LogKind[];
const OUT_WORDS: Readonly<Record<(typeof OUT)[number], string>> = {
  give_back: 'Given back',
  discount: 'Discounts',
  cash_out: 'Taken from the drawer',
};

/** Money that went out today, by reason and by person: the part of the list that estafa hides in. */
function MoneyOut({ log, people }: { log: readonly LogLine[]; people: readonly StaffPerson[] }) {
  const out = log.filter((l) => OUT.some((k) => k === l.kind));
  const sum = (rows: readonly LogLine[]) => rows.reduce((n, l) => n + (l.amount ?? 0), 0);
  const total = sum(out);
  const names = [...new Set(out.map((l) => findPerson(people, l.who).id))]
    .map((id) => {
      const rows = out.filter((l) => findPerson(people, l.who).id === id);
      return { person: findPerson(people, id), amount: sum(rows), times: rows.length };
    })
    .sort((a, b) => b.amount - a.amount);
  return (
    <aside className="order-first flex flex-col gap-3 md:gap-4 lg:order-none lg:col-span-4">
      <section
        aria-labelledby="out-title"
        className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs"
      >
        <div>
          <h2 id="out-title" className="text-sm font-bold text-muted-foreground">
            Money that went out today
          </h2>
          <p className="text-3xl font-extrabold tabular-nums">{formatPeso(total)}</p>
        </div>
        <ul className="flex flex-col gap-2 max-lg:hidden">
          {OUT.map((k) => {
            const rows = out.filter((l) => l.kind === k);
            const look = LOG_LOOK[k];
            return (
              <li key={k} className="flex items-center gap-3 rounded-xl bg-muted/50 p-2.5">
                <span
                  aria-hidden="true"
                  className={cn('flex size-9 items-center justify-center rounded-lg', look.tone)}
                >
                  <look.icon className="size-4.5" />
                </span>
                <span className="flex-1 text-sm font-semibold">{OUT_WORDS[k]}</span>
                <span className="text-sm font-extrabold tabular-nums">
                  {rows.length === 0 ? 'None' : formatPeso(sum(rows))}
                </span>
              </li>
            );
          })}
        </ul>
        {names.length === 0 ? null : (
          <ul className="flex flex-col gap-2 border-t pt-3 max-lg:hidden">
            {names.map((n) => (
              <li key={n.person.id} className="flex items-center gap-3">
                <StaffFace person={n.person} size="sm" badge={false} />
                <span className="flex-1 text-sm font-semibold">{n.person.first}</span>
                <span className="text-xs text-muted-foreground">
                  {n.times} {n.times === 1 ? 'time' : 'times'}
                </span>
                <span className="w-16 text-right text-sm font-extrabold tabular-nums">
                  {formatPeso(n.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <StampsByHand log={log} people={people} />
      <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs max-lg:hidden">
        <h2 className="text-sm font-bold">How your money stays safe</h2>
        <ol className="flex flex-col gap-3">
          {RULES.map((r) => (
            <li key={r.title} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
              >
                <r.icon className="size-4.5" />
              </span>
              <span className="flex flex-col text-sm">
                <span className="font-bold">{r.title}</span>
                <span className="text-muted-foreground">{r.line}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

const RULES = [
  {
    icon: KeyRoundIcon,
    title: 'Everyone has their own PIN',
    line: 'So every peso has a name on it.',
  },
  {
    icon: ShieldCheckIcon,
    title: 'Big amounts need a yes',
    line: 'From you or your manager. Small ones are written down.',
  },
  {
    icon: EyeOffIcon,
    title: 'The drawer is counted blind',
    line: 'The right amount stays hidden.',
  },
] as const;

/** Stamps nobody bought: who gave them by hand today, and to whom. A stamp is money too. */
function StampsByHand({
  log,
  people,
}: {
  log: readonly LogLine[];
  people: readonly StaffPerson[];
}) {
  const rows = log.filter((l) => l.kind === 'stamp');
  const names = [...new Set(rows.map((l) => findPerson(people, l.who).id))].map((id) => ({
    person: findPerson(people, id),
    times: rows.filter((l) => findPerson(people, l.who).id === id).length,
  }));
  return (
    <section
      aria-labelledby="stamps-title"
      className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs max-lg:hidden"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-lg bg-member-soft text-member-text"
        >
          <StampIcon className="size-4.5" />
        </span>
        <h2 id="stamps-title" className="flex-1 text-sm font-bold">
          Stamps by hand today
        </h2>
        <span className="text-xl font-extrabold tabular-nums">{rows.length}</span>
      </div>
      {names.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {names.map((n) => (
            <li key={n.person.id} className="flex items-center gap-3">
              <StaffFace person={n.person} size="sm" badge={false} />
              <span className="flex-1 text-sm font-semibold">{n.person.first}</span>
              <span className="text-sm font-extrabold tabular-nums">{n.times}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t pt-3 text-xs text-muted-foreground">
        One member gets 3 by hand a day at most, each with a reason.
      </p>
    </section>
  );
}
