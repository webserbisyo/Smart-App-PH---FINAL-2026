import * as React from 'react';
import {
  CheckIcon,
  ChefHatIcon,
  HouseIcon,
  LayoutListIcon,
  MessageCircleIcon,
  PlusIcon,
  ReceiptTextIcon,
  UsersIcon,
  WalletIcon,
  ChartNoAxesColumnIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@smartapp/ui/components/table';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';
import { ACCESS_LOOK, CanDo } from '@/app/pro/can-do';
import { limitOf, LIMITS, type LimitId } from '@/app/pro/limit';
import { abilityRows, roleLook, STAFF_ROLES, type StaffRole } from '@/app/pro/people';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro } from '@/app/pro/store';
import { useMe, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { useTeamTabs } from '../tabs.js';

const JOBS = ['manager', 'cashier', 'kitchen'] as const satisfies readonly StaffRole[];

// The menu each job sees, first page first.
const SEES: Readonly<
  Record<(typeof JOBS)[number], readonly { icon: LucideIcon; label: string }[]>
> = {
  manager: [
    { icon: HouseIcon, label: 'Home' },
    { icon: ReceiptTextIcon, label: 'Orders' },
    { icon: MessageCircleIcon, label: 'Messages' },
    { icon: UsersIcon, label: 'Members' },
    { icon: ChartNoAxesColumnIcon, label: 'Sales' },
  ],
  cashier: [
    { icon: PlusIcon, label: 'New order' },
    { icon: ReceiptTextIcon, label: 'Orders' },
    { icon: MessageCircleIcon, label: 'Messages' },
    { icon: UsersIcon, label: 'Members' },
    { icon: WalletIcon, label: 'My drawer' },
  ],
  kitchen: [{ icon: LayoutListIcon, label: 'Only the board' }],
};

/** The three jobs a person can have: the menu they see, what they do alone, and what asks you first. */
export function TeamJobsScreen() {
  const tabs = useTeamTabs();
  const shop = useShop();
  const people = usePeople();
  const each = limitOf(usePro((s) => s.limit)).each;
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title="Jobs" tabs={tabs} tabsLabel="Team" />
      <main className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        <MoneyLimit />
        <div className="grid gap-3 md:gap-4 xl:grid-cols-3">
          {JOBS.map((job) => {
            const look = roleLook(job, shop.kind);
            const who = people.filter((p) => p.role === job);
            const JobIcon = job === 'kitchen' ? (look.icon ?? ChefHatIcon) : look.icon;
            return (
              <section key={job} className={cn(CARD, 'gap-4 rounded-2xl')}>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-foreground text-background"
                  >
                    <JobIcon className="size-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-tight font-extrabold">{look.name}</h2>
                    <p className="text-sm text-muted-foreground">{look.line}</p>
                  </div>
                  <span className="flex -space-x-2">
                    {who.map((p) => (
                      <StaffFace key={p.id} person={p} badge={false} className="ring-2 ring-card" />
                    ))}
                  </span>
                </div>
                <div>
                  <h3 className="pb-1.5 text-xs font-bold text-muted-foreground">Their menu</h3>
                  <ul className="flex justify-around gap-1 rounded-2xl border bg-background px-1 py-2.5">
                    {SEES[job].map((s, i) => (
                      <li
                        key={s.label}
                        className={cn(
                          'flex min-w-0 flex-1 flex-col items-center gap-1 text-center text-xs font-semibold',
                          i === 0 ? 'text-primary' : 'text-muted-foreground',
                        )}
                      >
                        <s.icon aria-hidden="true" className="size-5" />
                        {s.label}
                      </li>
                    ))}
                  </ul>
                </div>
                <CanDo role={job} />
              </section>
            );
          })}
        </div>
        <section className="overflow-hidden rounded-2xl border bg-card shadow-xs max-md:hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4 text-sm font-bold text-foreground">
                  Everything, side by side
                </TableHead>
                {STAFF_ROLES.map((r) => {
                  const look = roleLook(r, shop.kind);
                  return (
                    <TableHead key={r} className="w-36 text-center">
                      <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                        <look.icon aria-hidden="true" className="size-4" />
                        {look.name}
                      </span>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {abilityRows('cashier', each).map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="pl-4 font-semibold">{a.label}</TableCell>
                  {STAFF_ROLES.map((r) => {
                    const look = ACCESS_LOOK[a.access[r]];
                    return (
                      <TableCell key={r} className="text-center">
                        <span
                          className={cn(
                            'inline-flex size-7 items-center justify-center rounded-full',
                            look.tone,
                            a.access[r] === 'no' && 'opacity-60',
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
            {(['yes', 'ask', 'see', 'no'] as const).map((k) => {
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
      </main>
    </div>
  );
}

/** The one money question a shop answers: how much may a cashier let out without asking? */
function MoneyLimit() {
  const people = usePeople();
  const me = useMe();
  const limit = usePro((s) => s.limit);
  const setLimit = usePro((s) => s.setLimit);
  const cashiers = people.filter((p) => p.role === 'cashier');
  // The first-day card on Home ticks "Pick the money limit" once the owner has been here.
  const seeLimit = usePro((s) => s.seeLimit);
  React.useEffect(() => seeLimit(), [seeLimit]);
  return (
    <section aria-labelledby="limit-title" className={cn(CARD, 'gap-3.5 rounded-2xl')}>
      <div className="flex items-center gap-3">
        <span className="flex shrink-0 -space-x-2">
          {cashiers.map((p) => (
            <StaffFace key={p.id} person={p} badge={false} className="ring-2 ring-card" />
          ))}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="limit-title" className="text-base leading-tight font-extrabold">
            How much can a cashier give back alone?
          </h2>
          <p className="text-sm text-muted-foreground">
            Bigger amounts ring your phone and your manager’s.
          </p>
        </div>
      </div>
      <RadioGroup
        value={limit}
        aria-labelledby="limit-title"
        disabled={me.role !== 'owner'}
        onValueChange={(value) => {
          const next = LIMITS.find((l) => l.id === value);
          if (!next) return;
          setLimit(next.id, me.person.id);
          notify({ title: `Saved: ${next.name.toLowerCase()}`, tone: 'success' });
        }}
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {LIMITS.map((l) => (
          <LimitChoice key={l.id} id={l.id} on={l.id === limit} />
        ))}
      </RadioGroup>
    </section>
  );
}

function LimitChoice({ id, on }: { id: LimitId; on: boolean }) {
  const look = LIMITS.find((l) => l.id === id);
  if (!look) return null;
  return (
    <label
      className={cn(
        'relative flex min-h-24 cursor-pointer flex-col gap-2 rounded-2xl border p-3 transition-colors hover:bg-muted/50 has-focus-visible:ring-2 has-focus-visible:ring-ring',
        on && 'border-primary bg-primary-soft hover:bg-primary-soft',
      )}
    >
      <RadioGroupItem value={id} className="sr-only" />
      <span className="flex items-center justify-between">
        <look.icon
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
        ) : id === 'small' ? (
          <span className="text-xs font-semibold text-muted-foreground">Good start</span>
        ) : null}
      </span>
      <span className="flex flex-col">
        <span className="text-sm font-extrabold">{look.name}</span>
        <span className="text-xs text-muted-foreground">{look.line}</span>
      </span>
    </label>
  );
}
