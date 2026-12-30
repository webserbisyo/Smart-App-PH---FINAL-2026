import * as React from 'react';
import { Link, type LinkProps } from '@tanstack/react-router';
import { TriangleAlertIcon, StoreIcon } from 'lucide-react';
import {
  activityAmount,
  activityWords,
  callName,
  formatPeso,
  type ActivityLine,
  type Actor,
  type StaffRole,
} from '@smartapp/core';
import { Avatar, AvatarFallback } from '@smartapp/ui/components/avatar';
import { cn } from 'cn';
import { mayOpen } from '../job-pages.js';
import { jobOf, useStaff } from '../me.js';
import { MyAvatar } from '../owner-avatar.js';
import { SmartAppLogo } from '../smart-app-logo.js';
import { useSupport } from '../support.js';
import { StaffFace } from '../team/staff-face.js';
import { useOwnerFirstName } from '../use-owner-name.js';
import { lineLook, lineWords } from './line-look.js';

const W = activityWords;
const ROW = 'flex items-start gap-3 px-3.5 py-3';

/** Everyone's names, so two people called Jen read as "Jen F." and "Jen R.". */
export const EveryoneContext = React.createContext<readonly string[]>([]);

/** Who reads the list: only the owner's own login sees their own lines as "You". */
export function useActorName(): (actor: Actor) => string {
  const helping = useSupport() !== null;
  const me = useStaff()?.person ?? null;
  const everyone = React.use(EveryoneContext);
  return (actor) => {
    if (actor.kind === 'support') return W.support;
    if (actor.kind === 'staff')
      return actor.person.id === me?.id ? W.you : callName(actor.person.name, everyone);
    return helping || (me && me.role !== 'owner') ? W.owner : W.you;
  };
}

/**
 * Who did it: a person's own face, the owner's, or our logo. For the team and for our support the owner is the
 * shop itself: their own picture belongs to their own login.
 */
export function ActorFace({ actor, className }: { actor: Actor; className?: string }) {
  const helping = useSupport() !== null;
  const me = useStaff()?.person ?? null;
  const name = useOwnerFirstName();
  const look = cn('size-11', className);
  if (actor.kind === 'support') return <SmartAppLogo className={look} />;
  if (actor.kind === 'staff')
    return <StaffFace person={actor.person} badge={false} className={look} />;
  if (me?.role === 'owner') return <StaffFace person={me} badge={false} className={look} />;
  if (helping || me)
    return (
      <Avatar className={look}>
        <AvatarFallback>
          <StoreIcon aria-hidden="true" className="size-5" />
        </AvatarFallback>
      </Avatar>
    );
  return <MyAvatar fallbackName={name ?? ''} className={look} />;
}

/** What a line is about, so one tap shows the rest of the story; nothing to tap where this job may not go. */
function lineLink(line: ActivityLine, job: StaffRole): LinkProps | null {
  if ('order' in line)
    // Pesos off a sale that never became an order has none (T231).
    return line.order ? { to: '/orders', search: { order: line.order.id } } : null;
  if ('member' in line)
    return line.member ? { to: '/members', search: { member: line.member.id } } : null;
  if ('itemId' in line)
    return line.itemId && mayOpen(job, '/catalog/x')
      ? { to: '/catalog/$itemId', params: { itemId: line.itemId } }
      : null;
  switch (line.kind) {
    case 'account_added':
    case 'account_changed':
    case 'account_removed':
      return mayOpen(job, '/settings/payments') ? { to: '/settings/payments' } : null;
    case 'voucher_added':
    case 'voucher_changed':
    case 'voucher_off':
    case 'voucher_on':
    case 'voucher_removed':
      return mayOpen(job, '/members/vouchers') ? { to: '/members/vouchers' } : null;
    case 'cash_out':
    case 'cash_in':
    case 'drawer_opened':
    case 'drawer_closed':
      return mayOpen(job, '/team/drawers') ? { to: '/team/drawers' } : null;
    case 'limit_changed':
      return mayOpen(job, '/team/jobs') ? { to: '/team/jobs' } : null;
    default:
      return mayOpen(job, '/team') ? { to: '/team' } : null;
  }
}

/** One thing that was done, as a sentence with a face: "Jen gave money back ₱189". */
export const ActivityRow = React.memo(function ActivityRow({
  line,
  when,
  face = true,
}: {
  line: ActivityLine;
  // Already written ("6 min ago"), so an old line never draws again.
  when: string;
  // Off on a person's own page, where every line is theirs: only what they did.
  face?: boolean;
}) {
  const nameOf = useActorName();
  const job = jobOf(useStaff());
  const look = lineLook(line);
  const said = lineWords(line, nameOf);
  const amount = activityAmount(line);
  const link = lineLink(line, job);
  const body = (
    <>
      {face ? (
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
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl *:size-4.5',
            look.tone,
          )}
        >
          <look.icon />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm wrap-anywhere">
          {face ? <span className="font-bold">{nameOf(line.by)}</span> : null}{' '}
          <span className={face ? undefined : 'inline-block font-semibold first-letter:uppercase'}>
            {said.text}
          </span>
          {amount !== null ? (
            <span className="font-extrabold tabular-nums"> {formatPeso(amount)}</span>
          ) : null}
        </span>
        {said.detail ? (
          <span className="text-xs wrap-anywhere text-muted-foreground tabular-nums">
            {said.detail}
          </span>
        ) : null}
        {said.look ? (
          <span className="flex items-start gap-1.5 text-xs font-semibold wrap-anywhere text-warning-text">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {said.look}
          </span>
        ) : null}
      </span>
      <time
        dateTime={line.at}
        className="shrink-0 pt-0.5 text-xs text-muted-foreground tabular-nums"
      >
        {when}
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
