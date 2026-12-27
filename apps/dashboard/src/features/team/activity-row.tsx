import * as React from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import { StoreIcon } from 'lucide-react';
import {
  activityAmount,
  activityWords,
  formatClock,
  formatPeso,
  type ActivityLine,
  type Actor,
} from '@smartapp/core';
import { Avatar, AvatarFallback } from '@smartapp/ui/components/avatar';
import { cn } from 'cn';
import { MyAvatar } from '@/app/owner-avatar';
import { useOwnerFirstName } from '@/app/use-owner-name';
import { SmartAppLogo } from '@/app/smart-app-logo';
import { useSupport } from '@/app/support';
import { lineLook, lineWords } from './line-look.js';

const W = activityWords;
const ROW = 'flex items-start gap-3 px-3.5 py-3';

/** Who did it: the owner's own face, or our logo. The founder helping in a shop is not the owner. */
function ActorFace({ actor }: { actor: Actor }) {
  const helping = useSupport() !== null;
  const name = useOwnerFirstName();
  if (actor.kind === 'support') return <SmartAppLogo className="size-11" />;
  if (helping)
    return (
      <Avatar className="size-11">
        <AvatarFallback>
          <StoreIcon aria-hidden="true" className="size-5" />
        </AvatarFallback>
      </Avatar>
    );
  return <MyAvatar fallbackName={name ?? ''} className="size-11" />;
}

function actorName(actor: Actor, helping: boolean): string {
  if (actor.kind === 'support') return W.support;
  return helping ? W.owner : W.you;
}

/** The order, member or item a line is about, so one tap shows the rest of the story. */
function lineLink(line: ActivityLine): LinkProps | null {
  if ('order' in line) return { to: '/orders', search: { order: line.order.id } };
  if ('member' in line)
    return line.member ? { to: '/members', search: { member: line.member.id } } : null;
  if ('itemId' in line)
    return line.itemId ? { to: '/catalog/$itemId', params: { itemId: line.itemId } } : null;
  return { to: '/settings/payments' };
}

/** One thing that was done, as a sentence with a face: "You gave money back ₱189". */
export const ActivityRow = React.memo(function ActivityRow({
  line,
  now,
  isToday,
}: {
  line: ActivityLine;
  // Milliseconds, rounded to the minute by the list, so an old line never draws again.
  now: number;
  isToday: boolean;
}) {
  const helping = useSupport() !== null;
  const look = lineLook(line);
  const said = lineWords(line);
  const amount = activityAmount(line);
  const link = lineLink(line);
  const body = (
    <>
      <span className="relative shrink-0">
        <ActorFace actor={line.by} />
        <span
          aria-hidden="true"
          className={cn(
            'absolute -right-1.5 -bottom-1 flex size-6 items-center justify-center rounded-full ring-2 ring-card *:size-3.5',
            look.tone,
          )}
        >
          <look.icon />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm wrap-anywhere">
          <span className="font-bold">{actorName(line.by, helping)}</span> {said.text}
          {amount !== null ? (
            <span className="font-extrabold tabular-nums"> {formatPeso(amount)}</span>
          ) : null}
        </span>
        {said.detail ? (
          <span className="text-xs wrap-anywhere text-muted-foreground tabular-nums">
            {said.detail}
          </span>
        ) : null}
      </span>
      <time
        dateTime={line.at}
        className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums"
      >
        {whenText(line.at, now, isToday)}
      </time>
    </>
  );
  return (
    <li>
      {link ? (
        <Link
          {...link}
          className={cn(
            ROW,
            'transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={ROW}>{body}</div>
      )}
    </li>
  );
});

/** "Now", "6 min ago", then the clock. */
function whenText(at: string, now: number, isToday: boolean): string {
  const minutes = Math.floor((now - new Date(at).getTime()) / 60_000);
  if (isToday && minutes < 1) return W.now;
  if (isToday && minutes < 60) return W.minutesAgo(minutes);
  return formatClock(at);
}
