import * as React from 'react';
import {
  CheckIcon,
  HouseIcon,
  IdCardIcon,
  LayoutListIcon,
  MessageCircleIcon,
  PlusIcon,
  ReceiptTextIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  CASHIER_LIMITS,
  errorWords,
  jobText,
  settingsWords,
  STAFF_ROLES,
  teamWords,
  words,
  type CashierLimit,
  type StaffJob,
  type TeamPerson,
} from '@smartapp/core';
import { errorCodeOf, useSetCashierLimit, useTeam } from '@smartapp/data';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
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
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { JOB_HOME, mayOpen } from '@/app/job-pages';
import { PageError } from '@/app/page-state';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { ACCESS_LOOK, CanDo } from '@/app/team/can-do';
import { abilities, ACCESSES, JOB_ICONS, LIMIT_ICONS } from '@/app/team/job-look';
import { StaffFace } from '@/app/team/staff-face';
import { useTeamTabs } from '../tabs.js';

const W = teamWords;
// The most rights first, the way people read a list of jobs.
const JOBS = ['manager', 'cashier', 'kitchen'] as const satisfies readonly StaffJob[];
const LIMIT_GOOD: CashierLimit = 'small';

// A kitchen login has no menu at all (T228).
const ONLY_BOARD = [{ path: JOB_HOME.kitchen, icon: LayoutListIcon, label: W.onlyBoard }] as const;

// The pages a menu can show; each job sees those it may open, its first page first.
const MENU: readonly { path: string; icon: LucideIcon; label: string; only?: StaffJob }[] = [
  { path: '/', icon: HouseIcon, label: words.nav.home },
  { path: '/orders/new', icon: PlusIcon, label: words.nav.newOrder },
  { path: '/orders', icon: ReceiptTextIcon, label: words.nav.orders },
  { path: '/messages', icon: MessageCircleIcon, label: words.nav.messages },
  { path: '/members', icon: UsersIcon, label: words.nav.members },
  { path: '/drawer', icon: WalletIcon, label: words.nav.drawer, only: 'cashier' },
  { path: '/team/activity', icon: IdCardIcon, label: words.nav.team },
];

/** What each job may do: the menu they see, what they do alone, and what needs someone with more rights. */
export function TeamJobsScreen() {
  const tabs = useTeamTabs();
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={W.tabs.jobs} tabs={tabs} tabsLabel={W.title} />
      <main className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        <ProOnly waiting={<JobsSkeleton />}>
          <Jobs />
        </ProOnly>
      </main>
    </div>
  );
}

function Jobs() {
  const team = useTeam();
  if (team.isPending) return <JobsSkeleton />;
  if (!team.data)
    return (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(team.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={() => void team.refetch()}
      />
    );
  const { limit } = team.data;
  const people = team.data.people.filter((p) => !p.offAt);
  return (
    <>
      <MoneyLimit saved={limit} cashiers={people.filter((p) => p.role === 'cashier')} />
      <div className="grid gap-3 md:gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {JOBS.map((job) => (
          <JobCard key={job} job={job} limit={limit} who={people.filter((p) => p.role === job)} />
        ))}
      </div>
      <SideBySide limit={limit} />
    </>
  );
}

function Faces({ people }: { people: readonly TeamPerson[] }) {
  if (people.length === 0) return null;
  return (
    <span className="flex shrink-0 -space-x-2">
      {people.map((p) => (
        <StaffFace key={p.id} person={p} badge={false} className="ring-2 ring-card" />
      ))}
    </span>
  );
}

function JobCard({
  job,
  limit,
  who,
}: {
  job: StaffJob;
  limit: CashierLimit;
  who: readonly TeamPerson[];
}) {
  const { kind } = useShop();
  const Icon = JOB_ICONS[kind][job];
  const text = jobText(job, kind);
  const first = JOB_HOME[job];
  const own = MENU.filter((m) => mayOpen(job, m.path) && (!m.only || m.only === job)).sort(
    (a, b) => Number(b.path === first) - Number(a.path === first),
  );
  const menu = own.length > 0 ? own : ONLY_BOARD;
  return (
    // Two cards side by side leave the third a row of its own.
    <section className={cn(CARD, 'gap-4 rounded-2xl lg:max-xl:last:col-span-2')}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-foreground text-background"
        >
          <Icon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-extrabold">{text.name}</h2>
          <p className="text-sm text-muted-foreground">{text.line}</p>
        </div>
        <Faces people={who} />
      </div>
      <div>
        <h3 className="pb-1.5 text-xs font-bold text-muted-foreground">{W.menuTitle}</h3>
        <ul
          className={cn(
            'justify-around gap-1 rounded-2xl border bg-background px-1 py-2.5',
            // Six labels do not fit side by side on a phone, nor in a card that shares its row.
            menu.length > 4 ? 'grid grid-cols-3 gap-y-3 sm:max-lg:flex' : 'flex',
          )}
        >
          {menu.map((m, i) => (
            <li
              key={m.path}
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center gap-1 text-center text-xs font-semibold',
                i === 0 ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <m.icon aria-hidden="true" className="size-5" />
              {m.label}
            </li>
          ))}
        </ul>
      </div>
      <CanDo job={job} limit={limit} />
    </section>
  );
}

function SideBySide({ limit }: { limit: CashierLimit }) {
  const { kind } = useShop();
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-xs max-md:hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4 text-sm font-bold text-foreground">{W.sideBySide}</TableHead>
            {STAFF_ROLES.map((role) => {
              const Icon = JOB_ICONS[kind][role];
              return (
                <TableHead key={role} className="w-36 text-center">
                  <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                    {jobText(role, kind).name}
                  </span>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {abilities(limit, kind).map((a) => (
            <TableRow key={a.id}>
              <TableCell className="pl-4 font-semibold">{a.label}</TableCell>
              {STAFF_ROLES.map((role) => {
                const look = ACCESS_LOOK[a.access[role]];
                return (
                  <TableCell key={role} className="text-center">
                    <span
                      className={cn(
                        'inline-flex size-7 items-center justify-center rounded-full',
                        look.tone,
                        a.access[role] === 'no' && 'opacity-60',
                      )}
                    >
                      <look.icon aria-hidden="true" className="size-4" strokeWidth={2.5} />
                      <span className="sr-only">{look.label}</span>
                    </span>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ul className="flex flex-wrap gap-4 border-t px-4 py-3 text-xs text-muted-foreground">
        {ACCESSES.map((k) => {
          const look = ACCESS_LOOK[k];
          return (
            <li key={k} className="flex items-center gap-1.5">
              <look.icon aria-hidden="true" className="size-3.5" />
              {look.label}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The one money question a shop answers: how much may a cashier give back without anyone else? */
function MoneyLimit({ saved, cashiers }: { saved: CashierLimit; cashiers: readonly TeamPerson[] }) {
  const save = useSetCashierLimit();
  // The tapped card lights up at once; a failed save puts the old one back.
  const shown = save.isPending ? (save.variables.limit ?? saved) : saved;
  return (
    <section aria-labelledby="limit-title" className={cn(CARD, 'gap-3.5 rounded-2xl')}>
      <div className="flex items-center gap-3">
        <Faces people={cashiers} />
        <div className="min-w-0 flex-1">
          <h2 id="limit-title" className="text-base leading-tight font-extrabold">
            {W.limit.title}
          </h2>
          <p className="text-sm text-muted-foreground">{W.limit.line}</p>
        </div>
      </div>
      <RadioGroup
        value={shown}
        aria-labelledby="limit-title"
        onValueChange={(value) => {
          const limit = CASHIER_LIMITS.find((l) => l === value);
          if (!limit || limit === shown) return;
          save.mutate(
            { limit },
            {
              onSuccess: () =>
                notify({ title: W.limit.saved(W.limit.options[limit].name), tone: 'success' }),
              onError: (error) => notify({ title: errorWords(errorCodeOf(error)), tone: 'error' }),
            },
          );
        }}
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {CASHIER_LIMITS.map((id) => (
          <LimitChoice key={id} id={id} on={id === shown} />
        ))}
      </RadioGroup>
    </section>
  );
}

function LimitChoice({ id, on }: { id: CashierLimit; on: boolean }) {
  const Icon = LIMIT_ICONS[id];
  const said = W.limit.options[id];
  return (
    <label
      className={cn(
        'relative flex min-h-24 cursor-pointer flex-col gap-2 rounded-2xl border p-3 transition-colors hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring',
        on && 'border-primary bg-primary-soft hover:bg-primary-soft',
      )}
    >
      {/* Hidden by its wrapper: the item's own "relative" would win over sr-only and leave a gap. */}
      <span className="sr-only">
        <RadioGroupItem value={id} />
      </span>
      <span className="flex items-center justify-between">
        <Icon
          aria-hidden="true"
          className={cn('size-6', on ? 'text-primary' : 'text-muted-foreground')}
        />
        {on ? (
          <span
            aria-hidden="true"
            className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <CheckIcon className="size-3.5" strokeWidth={3} />
          </span>
        ) : id === LIMIT_GOOD ? (
          <span className="text-xs font-semibold text-muted-foreground">{W.limit.good}</span>
        ) : null}
      </span>
      <span className="flex flex-col">
        <span className="text-sm font-extrabold">{said.name}</span>
        <span className="text-xs text-muted-foreground">{said.line}</span>
      </span>
    </label>
  );
}

function JobsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 md:gap-4">
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid gap-3 md:gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
