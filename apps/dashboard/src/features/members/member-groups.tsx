import * as React from 'react';
import {
  ClockIcon,
  KeyRoundIcon,
  GiftIcon,
  MegaphoneIcon,
  QrCodeIcon,
  RepeatIcon,
  SparklesIcon,
  StarIcon,
  UserIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { CUSTOMER_FILTERS, type CustomerFilter, type MembersOverview } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { cn } from 'cn';
import { useMembersWords } from '@/app/members/use-members-words';

const LOOK: Record<CustomerFilter, { icon: LucideIcon; tone: string }> = {
  all: { icon: UsersIcon, tone: 'bg-accent text-primary' },
  ready: { icon: GiftIcon, tone: 'bg-member-soft text-member-text' },
  almost: { icon: StarIcon, tone: 'bg-warning-soft text-warning-text' },
  quiet: { icon: ClockIcon, tone: 'bg-muted text-muted-foreground' },
  regulars: { icon: RepeatIcon, tone: 'bg-success-soft text-success-text' },
  new: { icon: SparklesIcon, tone: 'bg-info-soft text-info-text' },
  guests: { icon: UserIcon, tone: 'bg-muted text-muted-foreground' },
  waiting: { icon: KeyRoundIcon, tone: 'bg-warning-soft text-warning-text' },
};

// The four an owner acts on show as cards on a laptop; the rest are in the list's group menu.
const CARDS = ['all', 'ready', 'almost', 'quiet'] as const;

/** How many are in a group. Everyone counts members, and Not logged in yet has its own number (T218). */
export function groupCount(view: MembersOverview, group: CustomerFilter): number {
  if (group === 'all') return view.members;
  if (group === 'waiting') return view.waiting;
  return view.counts[group];
}

/** Every group but Not logged in yet, which only shows while someone is in it. */
export function shownGroups(view: MembersOverview | undefined, picked: CustomerFilter) {
  return CUSTOMER_FILTERS.filter(
    (f) => f !== 'waiting' || picked === f || (view?.waiting ?? 0) > 0,
  );
}

export interface MemberGroupsProps {
  view: MembersOverview;
  value: CustomerFilter;
  smallCard: boolean;
  onChange: (value: CustomerFilter) => void;
  // Phone: one swipeable line with every group.
  phone: boolean;
}

/**
 * The groups above the list (T194): the number and its word, tap to see only them. One Toggle Group, four
 * cards on tablets and laptops, a swipeable line on phones.
 */
export function MemberGroups({ view, value, smallCard, onChange, phone }: MemberGroupsProps) {
  const W = useMembersWords();
  const scrollerRef = useScrollerRecheck<HTMLDivElement>();
  // A group picked elsewhere (See guests, Home) can sit past the edge of a phone.
  React.useEffect(() => {
    scrollerRef.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value, scrollerRef]);
  // Phones swipe through every group, the four first.
  const pills = [...CARDS, ...shownGroups(view, value).filter((f) => !CARDS.some((c) => c === f))];
  const noteOf = (f: CustomerFilter) =>
    f === 'all' ? W.stats.joined(view.pulse.joined) : W.groups[f].note(smallCard);
  const group = (
    <ToggleGroup
      value={[value]}
      onValueChange={(next) => onChange(CUSTOMER_FILTERS.find((f) => f === next[0]) ?? 'all')}
      aria-label={W.filtersLabel}
      spacing={2.5}
      className={phone ? 'w-max py-0.5' : 'grid w-full grid-cols-4'}
    >
      {(phone ? pills : CARDS).map((f) => {
        const { icon: Icon, tone } = LOOK[f];
        const n = groupCount(view, f);
        return (
          <ToggleGroupItem
            key={f}
            value={f}
            className={cn(
              'h-16 min-w-0 justify-start gap-3 rounded-2xl border border-border bg-card px-3 text-left shadow-xs hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft',
              phone && 'min-w-36 shrink-0 pe-4',
            )}
          >
            <span
              aria-hidden="true"
              className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', tone)}
            >
              <Icon className="size-4.5" />
            </span>
            {phone ? (
              <span className="flex min-w-0 flex-col">
                <span className="text-lg leading-tight font-extrabold tabular-nums">{n}</span>
                <span className="truncate text-sm leading-tight font-semibold">
                  {W.groups[f].label(n)}
                </span>
              </span>
            ) : (
              <span className="flex min-w-0 flex-col">
                {/* Beside an open member the four are narrow: the word goes under its number and the note waits. */}
                <span className="flex min-w-0 flex-col @2xl:flex-row @2xl:items-baseline @2xl:gap-1">
                  <span className="text-xl leading-tight font-extrabold tabular-nums">{n}</span>
                  <span className="truncate text-sm leading-tight font-semibold">
                    {W.groups[f].label(n)}
                  </span>
                </span>
                <span className="hidden truncate text-xs font-normal text-muted-foreground @2xl:block">
                  {noteOf(f)}
                </span>
              </span>
            )}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
  if (!phone) return <div className="@container shrink-0">{group}</div>;
  return (
    <Scroller ref={scrollerRef} orientation="horizontal" hideScrollbar className="-mx-4 px-4">
      {group}
    </Scroller>
  );
}

/** Guests who ordered without a card: the next members, with the QR that gets them in (T194). */
export function NotJoinedCard({
  guests,
  onSee,
  onShare,
}: {
  guests: number;
  onSee: () => void;
  // Phones have no room for the button in the top bar, so it sits here.
  onShare: (() => void) | undefined;
}) {
  const W = useMembersWords();
  if (guests === 0) return null;
  return (
    <section
      aria-labelledby="not-joined-title"
      className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-xs"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
      >
        <MegaphoneIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="not-joined-title" className="text-sm font-bold">
          {W.notJoined.title(guests)}
        </h2>
        <p className="text-sm text-muted-foreground">{W.notJoined.body}</p>
      </div>
      <div className="flex w-full gap-2 md:w-auto">
        {onShare ? (
          <Button variant="outline" className="h-11 flex-1 gap-2 font-bold" onClick={onShare}>
            <QrCodeIcon aria-hidden="true" />
            {W.shareJoin}
          </Button>
        ) : null}
        <Button variant="outline" className="h-11 flex-1 font-bold md:h-10" onClick={onSee}>
          {W.notJoined.see}
        </Button>
      </div>
    </section>
  );
}
