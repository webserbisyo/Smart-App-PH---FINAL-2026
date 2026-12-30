import { ClockIcon, GiftIcon, SparklesIcon, StarIcon, UserIcon } from 'lucide-react';
import { formatPeso, type CustomerRow, type MemberSort } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import type { Point } from '@smartapp/ui/compositions/celebrate';
import { cn } from 'cn';
import { MemberAvatar } from '@/app/members/member-avatar';
import { StampDots } from '@/app/members/stamp-dots';
import { originOf } from '@/app/members/use-counter-actions';
import { useMembersWords } from '@/app/members/use-members-words';
import { lastInLabel } from './when.js';
import { GiveIcon } from '@/app/members/give-icon';

/** The one status a row shows: prize to give first, then ready, almost, new, quiet (icon + word + colour). */
export function RowStatus({ row }: { row: CustomerRow }) {
  const W = useMembersWords();
  if (!row.isMember) {
    return (
      <Badge variant="secondary" radius="full" className="gap-1">
        <UserIcon aria-hidden="true" />
        {W.status.guest}
      </Badge>
    );
  }
  if (row.prizeToGive) {
    return (
      <Badge variant="warning-light" radius="full" className="gap-1">
        <GiftIcon aria-hidden="true" />
        {W.status.prize}
      </Badge>
    );
  }
  if (row.segments.includes('ready')) {
    return (
      <Badge variant="success-light" radius="full" className="gap-1">
        <GiftIcon aria-hidden="true" />
        {W.status.ready}
      </Badge>
    );
  }
  if (row.segments.includes('almost')) {
    return (
      <Badge variant="warning-light" radius="full" className="gap-1 tabular-nums">
        <StarIcon aria-hidden="true" />
        {W.status.more(Math.max(1, row.goal - row.balance))}
      </Badge>
    );
  }
  if (row.segments.includes('new')) {
    return (
      <Badge variant="info-light" radius="full" className="gap-1">
        <SparklesIcon aria-hidden="true" />
        {W.status.new}
      </Badge>
    );
  }
  if (row.segments.includes('quiet')) {
    return (
      <Badge variant="secondary" radius="full" className="gap-1">
        <ClockIcon aria-hidden="true" />
        {W.status.quiet}
      </Badge>
    );
  }
  return null;
}

/** What the counter can do from a row: the same two steps as the member's own page. */
export interface RowActions {
  // New stamps are on and the shop is online.
  canStamp: boolean;
  canUse: boolean;
  // A custom prize is handed over, not taken off an order.
  prize: boolean;
  busyId: string | null;
  onStamp: (row: CustomerRow, origin: Point) => void;
  onRedeem: (row: CustomerRow) => void;
}

function RowButton({ row, actions }: { row: CustomerRow; actions: RowActions }) {
  const W = useMembersWords();
  const busy = actions.busyId === row.id;
  if (row.segments.includes('ready')) {
    const label = actions.prize ? W.panel.givePrize : W.panel.useReward;
    return (
      <Button
        className="h-11 w-full gap-1.5 bg-member px-3 font-bold text-member-foreground hover:bg-member-hover md:h-10"
        disabled={!actions.canUse || actions.busyId !== null}
        aria-label={`${label}, ${row.name}`}
        onClick={() => actions.onRedeem(row)}
      >
        {busy ? <Spinner /> : <GiftIcon aria-hidden="true" />}
        {label}
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      className="h-11 w-full gap-1.5 bg-member-soft px-3 font-bold text-member-text hover:bg-member/20 md:h-10"
      disabled={!actions.canStamp || actions.busyId !== null}
      aria-label={W.near.stampFor(row.name)}
      onClick={(event) => actions.onStamp(row, originOf(event.currentTarget))}
    >
      {busy ? <Spinner /> : <GiveIcon />}
      {W.near.stamp}
    </Button>
  );
}

interface RowsProps {
  rows: readonly CustomerRow[];
  now: Date;
  sort: MemberSort;
  // The member open beside the list.
  activeId: string | undefined;
  actions: RowActions;
  onOpen: (row: CustomerRow) => void;
}

/**
 * The people in the list (T194): who, their card as dots, what they spent and when they were last in, one
 * status, and the stamp button. Phones keep who, the card and the button; the rest is on the member's page.
 */
export function MemberRows({ rows, now, sort, activeId, actions, onOpen }: RowsProps) {
  const W = useMembersWords();
  return (
    <ul className="@container divide-y">
      {rows.map((row) => {
        const active = row.id === activeId;
        const last = lastInLabel(row.lastOrderAt, now);
        const ready = row.segments.includes('ready');
        return (
          <li
            key={row.id}
            data-slot="member-row"
            data-active={active || undefined}
            className={cn(
              'relative flex min-h-19 items-center gap-3 px-3.5 py-2 transition-colors duration-base hover:bg-muted/40',
              // A reward or prize waiting stands out so the counter sees it first (T61).
              (ready || row.prizeToGive) && 'bg-member-soft/40 hover:bg-member-soft/60',
              active && 'bg-primary-soft hover:bg-primary-soft',
            )}
          >
            {/* The whole row opens the member; the stamp button sits on top of it. */}
            <button
              type="button"
              onClick={() => onOpen(row)}
              aria-current={active || undefined}
              aria-label={W.openMember(row.name)}
              className="absolute inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
            />
            <MemberAvatar
              name={row.name}
              avatar={row.avatar}
              className="pointer-events-none relative size-11"
            />
            <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-1 @xl:gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="min-w-0 truncate text-sm font-bold">{row.name}</span>
                {/* The dots and the button already say close and ready; the rest needs its word here. */}
                {ready || (row.segments.includes('almost') && !row.prizeToGive) ? null : (
                  <span className="shrink-0 @2xl:hidden">
                    <RowStatus row={row} />
                  </span>
                )}
              </span>
              <span className="hidden truncate text-xs text-muted-foreground tabular-nums @xl:block">
                {row.phone}
              </span>
              {row.isMember ? (
                <StampDots balance={row.balance} goal={row.goal} className="@xl:hidden" />
              ) : null}
              <span className="truncate text-xs text-muted-foreground tabular-nums @xl:hidden">
                {row.isMember ? W.stamps(row.balance, row.goal) : row.phone}
                {' · '}
                {sort === 'spent' ? formatPeso(row.spent) : last}
              </span>
            </span>
            <span className="pointer-events-none relative hidden w-30 shrink-0 flex-col gap-1.5 @xl:flex">
              {row.isMember ? (
                <>
                  <StampDots balance={row.balance} goal={row.goal} />
                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                    {W.stamps(row.balance, row.goal)}
                  </span>
                </>
              ) : null}
            </span>
            <span className="pointer-events-none relative hidden w-14 shrink-0 flex-col text-xs text-muted-foreground tabular-nums @3xl:flex">
              <span className="text-sm font-bold text-foreground">{row.visits}</span>
              {W.panel.visits(row.visits)}
            </span>
            <span className="pointer-events-none relative hidden w-24 shrink-0 flex-col @xl:flex">
              <span className="text-sm font-bold tabular-nums">{formatPeso(row.spent)}</span>
              <span className="truncate text-xs text-muted-foreground tabular-nums">{last}</span>
            </span>
            <span className="pointer-events-none relative hidden w-20 shrink-0 @2xl:flex">
              <RowStatus row={row} />
            </span>
            <span className={cn('relative shrink-0 @xl:w-32', !row.isMember && 'hidden @xl:block')}>
              {row.isMember ? <RowButton row={row} actions={actions} /> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
