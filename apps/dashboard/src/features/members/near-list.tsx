import { type CustomerRow } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import type { Point } from '@smartapp/ui/compositions/celebrate';
import { MemberAvatar } from '@/app/members/member-avatar';
import { StampDots } from '@/app/members/stamp-dots';
import { originOf } from '@/app/members/use-counter-actions';
import { useMembersWords } from '@/app/members/use-members-words';
import { lastInLabel } from './when.js';
import { GiveIcon } from '@/app/members/give-icon';

export interface NearListProps {
  rows: readonly CustomerRow[];
  smallCard: boolean;
  now: Date;
  // Folded to the first few; See all opens the Almost group.
  shown: number;
  canStamp: boolean;
  busyId: string | null;
  onStamp: (row: CustomerRow, origin: Point) => void;
  onOpen: (row: CustomerRow) => void;
  onSeeAll: () => void;
}

/** "1 or 2 stamps away": the members worth a word at the counter, each with its own Stamp button. */
export function NearList({
  rows,
  smallCard,
  now,
  shown,
  canStamp,
  busyId,
  onStamp,
  onOpen,
  onSeeAll,
}: NearListProps) {
  const W = useMembersWords();
  if (rows.length === 0) return null;
  return (
    <section
      aria-labelledby="near-title"
      className="flex flex-col rounded-xl border border-border bg-card p-3 shadow-xs md:p-4"
    >
      <header className="mb-1 flex items-baseline gap-2">
        <h2 id="near-title" className="text-sm font-semibold">
          {W.near.title(smallCard)}
        </h2>
        <span className="hidden text-xs text-muted-foreground sm:inline">{W.near.hint}</span>
      </header>
      <ul className="flex flex-col divide-y divide-border">
        {rows.slice(0, shown).map((row) => (
          <li key={row.id} className="flex items-center gap-3 py-2">
            <button
              type="button"
              onClick={() => onOpen(row)}
              aria-label={W.openMember(row.name)}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <MemberAvatar name={row.name} avatar={row.avatar} />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-sm font-semibold">
                  {row.name}
                  <span className="font-normal text-muted-foreground">
                    {' · '}
                    {lastInLabel(row.lastOrderAt, now)}
                  </span>
                </span>
                <StampDots balance={row.balance} goal={row.goal} />
              </span>
            </button>
            <Button
              variant="ghost"
              className="h-11 shrink-0 gap-1.5 bg-member-soft px-3 font-bold text-member-text hover:bg-member/20 md:h-10"
              disabled={!canStamp || busyId === row.id}
              aria-label={W.near.stampFor(row.name)}
              onClick={(event) => onStamp(row, originOf(event.currentTarget))}
            >
              {busyId === row.id ? <Spinner /> : <GiveIcon />}
              {W.near.stamp}
            </Button>
          </li>
        ))}
      </ul>
      {rows.length > shown ? (
        <Button variant="link" className="h-11 self-start px-0 md:h-10" onClick={onSeeAll}>
          {W.near.seeAll(rows.length)}
        </Button>
      ) : null}
    </section>
  );
}
