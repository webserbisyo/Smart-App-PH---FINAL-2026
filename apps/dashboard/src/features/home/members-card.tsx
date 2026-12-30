import { ChevronRightIcon, GiftIcon, StampIcon } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { homeWords, pointsWords, type HomeMembers } from '@smartapp/core';
import { useMembersOverview, useStampCard } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { cn } from 'cn';
import { HomeCard } from '@/app/home/home-card';
import { useCan } from '@/app/me';
import { MemberAvatar } from '@/app/members/member-avatar';
import { RecentStampDialog } from '@/app/members/recent-stamp-dialog';
import { StampDots } from '@/app/members/stamp-dots';
import { originOf, useCounterActions } from '@/app/members/use-counter-actions';
import { useMembersWords } from '@/app/members/use-members-words';
import { GiveIcon } from '@/app/members/give-icon';

const STAMPS = homeWords.members;
const POINTS:
  typeof STAMPS | (Omit<typeof STAMPS, keyof typeof pointsWords.home> & typeof pointsWords.home) = {
  ...STAMPS,
  ...pointsWords.home,
};
const NEAR_SHOWN = 3;

/**
 * Members (H11, T194): the ones a stamp or two from their reward, each with its Stamp button, then today's
 * stamps, joins and rewards in one line. The same numbers and the same 10 second Undo as the Members page.
 */
export function MembersCard({
  members,
  now,
  online,
  className,
}: {
  members: HomeMembers;
  now: Date;
  online: boolean;
  className?: string | undefined;
}) {
  const overview = useMembersOverview();
  const counter = useCounterActions();
  const M = useMembersWords();
  const W = useStampCard().data?.points ? POINTS : STAMPS;
  const manage = useCan('members:manage');
  if (!members.cardOn) {
    return (
      <HomeCard id="members" title={W.title} className={className}>
        <p className="text-sm text-muted-foreground">{W.off}</p>
        {manage ? (
          <Button
            variant="outline"
            className="h-11 gap-1.5 self-start md:h-9"
            nativeButton={false}
            render={<Link to="/members/stamp-card" />}
          >
            <StampIcon aria-hidden="true" />
            {W.turnOn}
          </Button>
        ) : null}
      </HomeCard>
    );
  }
  const view = overview.data;
  const near = view?.near ?? [];
  const canStamp = online && view?.cardStatus === 'on';
  return (
    <HomeCard
      id="members"
      title={W.title}
      hint={
        near.length > 0
          ? W.near(near.length, (view?.goal ?? 10) <= 5)
          : members.memberShare > 0
            ? W.share(members.memberShare)
            : W.plain
      }
      className={className}
      action={
        <Button
          variant="link"
          className="-my-1 h-11 px-0 font-bold md:h-9"
          nativeButton={false}
          render={<Link to="/members" />}
        >
          {W.open}
        </Button>
      }
    >
      {overview.isPending ? (
        <div className="flex flex-col gap-2" aria-hidden="true">
          {Array.from({ length: NEAR_SHOWN }, (_, i) => (
            <Skeleton key={i} className="h-11 rounded-lg" />
          ))}
        </div>
      ) : near.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {near.slice(0, NEAR_SHOWN).map((m) => (
            <li key={m.id} className="flex min-h-12 items-center gap-3">
              <Link
                to="/members"
                search={{ member: m.id }}
                aria-label={M.openMember(m.name)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <MemberAvatar name={m.name} avatar={m.avatar} />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-sm font-bold">{m.name}</span>
                  <StampDots balance={m.balance} goal={m.goal} className="flex-nowrap" />
                </span>
              </Link>
              <Button
                variant="secondary"
                className="h-11 shrink-0 gap-1.5 bg-member-soft px-3 font-bold text-member-text hover:bg-member/20 md:h-10"
                disabled={!canStamp || counter.busyId === m.id}
                aria-label={M.near.stampFor(m.name)}
                onClick={(event) => void counter.stamp(m, false, originOf(event.currentTarget))}
              >
                {counter.busyId === m.id ? <Spinner /> : <GiveIcon />}
                {M.near.stamp}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {members.ready > 0 ? (
        <Link
          to="/members"
          search={{ filter: 'ready' }}
          className={cn(
            'flex min-h-11 items-center gap-2 rounded-lg border border-member/30 px-3 py-2 text-sm',
            'transition-colors hover:bg-member-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          )}
        >
          <GiftIcon aria-hidden="true" className="size-4 shrink-0 text-member-text" />
          <span className="min-w-0 flex-1">{W.ready(members.ready)}</span>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ) : null}
      <p className="mt-auto border-t pt-3 text-xs text-muted-foreground tabular-nums">
        {W.today(members.stamps, members.joined, members.rewardsUsed)}
      </p>
      <RecentStampDialog
        ask={counter.recent}
        now={now}
        busy={counter.busyId !== null}
        onConfirm={(ask) => void counter.stamp({ id: ask.customerId, name: ask.name }, true)}
        onClose={counter.closeRecent}
      />
    </HomeCard>
  );
}
