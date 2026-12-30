import { GiftIcon, StarIcon, UsersIcon, WalletIcon } from 'lucide-react';
import {
  changeOf,
  formatPeso,
  percentChange,
  type Change as ChangeValue,
  sharePercent,
  type CustomerFilter,
  type MembersOverview,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Scroller } from '@smartapp/ui/components/scroller';
import {
  Stat,
  StatDescription,
  StatIndicator,
  StatLabel,
  StatValue,
} from '@smartapp/ui/components/stat';
import { cn } from 'cn';
import { useMembersWords } from '@/app/members/use-members-words';

export type StatPick = CustomerFilter | 'sales';

/**
 * One story line above the number cards (T61). No greeting: Home already says hello (T77 part 7), so
 * the first fact is the heading.
 */
export function MembersHello({
  view,
  smallCard,
  compact = false,
}: {
  view: MembersOverview;
  smallCard: boolean;
  // Phone: only the first sentence, so the list starts higher up.
  compact?: boolean;
}) {
  const W = useMembersWords();
  const { sales, salesBefore } = view.pulse;
  const near = view.counts.almost ?? 0;
  const ready = view.counts.ready ?? 0;
  const lines =
    view.members === 0
      ? [W.hello.quietStart]
      : [
          ready > 0 ? W.hello.ready(ready) : W.hello.near(near, smallCard),
          sales.members > 0
            ? W.hello.sales(
                formatPeso(sales.members),
                percentChange(sales.members, salesBefore.members),
              )
            : '',
        ].filter(Boolean);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <h2 className="text-lg font-bold tracking-tight text-balance md:text-xl">{lines[0]}</h2>
      {!compact && lines.length > 1 ? (
        <p className="text-sm text-muted-foreground">{lines.slice(1).join(' ')}</p>
      ) : null}
    </div>
  );
}

interface CardProps {
  label: string;
  icon: React.ReactNode;
  tone: string;
  value: React.ReactNode;
  note: React.ReactNode;
  pressed?: boolean | undefined;
  onClick: () => void;
  aria: string;
}

function StatCard({
  label,
  icon,
  tone,
  value,
  note,
  pressed,
  onClick,
  aria,
  line,
}: CardProps & { line: boolean }) {
  if (line) {
    // Phone (T93): one short pill per number, all on one line under the headline.
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={pressed}
        aria-label={aria}
        className={cn(
          'flex h-11 shrink-0 items-center gap-2 rounded-full border bg-card py-1 pr-3.5 pl-1 text-left shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          pressed && 'border-primary ring-1 ring-primary',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex size-8 items-center justify-center rounded-full [&_svg]:size-4',
            tone,
          )}
        >
          {icon}
        </span>
        <span className="text-base font-extrabold tabular-nums">{value}</span>
        <span className="text-sm text-muted-foreground">{label}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={aria}
      className="group min-w-0 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Stat
        className={cn(
          'h-full gap-y-0.5 rounded-xl p-3 shadow-xs transition duration-base group-hover:-translate-y-0.5 group-hover:shadow-md motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 md:p-4',
          pressed && 'border-primary ring-1 ring-primary',
        )}
      >
        <StatLabel className="truncate text-xs md:text-sm">{label}</StatLabel>
        <StatIndicator
          variant="icon"
          aria-hidden="true"
          className={cn('size-8 rounded-lg border-0 md:size-9', tone)}
        >
          {icon}
        </StatIndicator>
        <StatValue className="text-2xl font-extrabold tabular-nums md:text-3xl">{value}</StatValue>
        <StatDescription className="flex min-w-0 flex-wrap items-center gap-1.5">
          {note}
        </StatDescription>
      </Stat>
    </button>
  );
}

// A plain "+3" on small counts, a percent only on real bases (changeOf, T77): never "+100%" for 3 to 6.
function Change({ value }: { value: ChangeValue | null }) {
  const W = useMembersWords();
  if (value === null || value.kind === 'same' || value.value === 0) return null;
  const n = value.value;
  return (
    <Badge
      variant={n > 0 ? 'success-light' : 'secondary'}
      radius="full"
      aria-label={value.kind === 'percent' ? W.stats.changeAria(n) : W.stats.diffAria(n)}
      className="tabular-nums"
    >
      {value.kind === 'percent' ? W.stats.change(n) : W.stats.diff(n)}
    </Badge>
  );
}

/**
 * Members at a glance (T61): four number cards that count up. Tapping Ready or Almost opens that group,
 * Members shows everyone, and Member sales scrolls to the sales card.
 */
export function MembersStats({
  view,
  filter,
  smallCard,
  onPick,
  row = false,
}: {
  view: MembersOverview;
  filter: CustomerFilter;
  smallCard: boolean;
  onPick: (pick: StatPick) => void;
  // Phone: one swipeable line of small pills instead of a 2 × 2 grid, so the list starts higher up.
  row?: boolean;
}) {
  const W = useMembersWords();
  const { pulse } = view;
  const ready = view.counts.ready ?? 0;
  const almost = view.counts.almost ?? 0;
  const total = pulse.sales.members + pulse.sales.guests;
  const pesos = Math.round(pulse.sales.members / 100);
  return (
    <Wrap row={row}>
      <StatCard
        label={W.stats.members}
        aria={W.stats.open(W.stats.members)}
        icon={<UsersIcon />}
        tone="bg-accent text-primary"
        value={view.members}
        note={
          <>
            <Change value={changeOf(pulse.joined, pulse.joinedBefore, true)} />
            <span className="truncate">{W.stats.joined(pulse.joined)}</span>
          </>
        }
        onClick={() => onPick('all')}
        line={row}
      />
      <StatCard
        label={W.stats.ready}
        aria={W.stats.open(W.stats.ready)}
        icon={<GiftIcon />}
        tone="bg-member-soft text-member-text"
        value={ready}
        note={<span className="truncate">{W.stats.readyNote(ready)}</span>}
        pressed={filter === 'ready'}
        onClick={() => onPick(filter === 'ready' ? 'all' : 'ready')}
        line={row}
      />
      <StatCard
        label={W.stats.almost}
        aria={W.stats.open(W.stats.almost)}
        icon={<StarIcon />}
        tone="bg-warning-soft text-warning-text"
        value={almost}
        note={<span className="truncate">{W.stats.almostNote(smallCard)}</span>}
        pressed={filter === 'almost'}
        onClick={() => onPick(filter === 'almost' ? 'all' : 'almost')}
        line={row}
      />
      <StatCard
        label={W.stats.sales}
        aria={W.stats.openSales}
        icon={<WalletIcon />}
        tone="bg-info-soft text-info-text"
        // Whole pesos, shown at once (T110): the page headline already carries the moment.
        value={formatPeso(pesos * 100)}
        note={
          <>
            <Change value={changeOf(pulse.sales.members, pulse.salesBefore.members, false)} />
            <span className="truncate">
              {W.stats.salesNote(sharePercent(pulse.sales.members, total))}
            </span>
          </>
        }
        onClick={() => onPick('sales')}
        line={row}
      />
    </Wrap>
  );
}

function Wrap({ row, children }: { row: boolean; children: React.ReactNode }) {
  const W = useMembersWords();
  if (!row) {
    return (
      <section
        aria-label={W.stats.label}
        className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4"
      >
        {children}
      </section>
    );
  }
  return (
    <section aria-label={W.stats.label}>
      <Scroller orientation="horizontal" hideScrollbar className="-mx-4 px-4">
        <div className="flex w-max gap-2 py-0.5">{children}</div>
      </Scroller>
    </section>
  );
}
