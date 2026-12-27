import * as React from 'react';
import {
  ArrowLeftIcon,
  BanknoteIcon,
  CheckIcon,
  HandCoinsIcon,
  PhoneIcon,
  RepeatIcon,
  SearchCheckIcon,
  TicketPercentIcon,
  TriangleAlertIcon,
  PackageOpenIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';
import { ItemPic } from './photo.js';
import { StaffFace } from './staff-face.js';
import { usePro, type Ask } from './store.js';
import { whenText } from './time.js';
import { findPerson, useMe, usePeople } from './use-pro.js';

const VERB: Readonly<
  Record<Ask['kind'], { can: string; yes: string; icon: LucideIcon; again: string }>
> = {
  give_back: {
    can: 'Can I give back',
    yes: 'Yes, give it back',
    icon: HandCoinsIcon,
    again: 'gave money back',
  },
  discount: {
    can: 'Can I take off',
    yes: 'Yes, take it off',
    icon: TicketPercentIcon,
    again: 'gave a discount',
  },
  cash_out: {
    can: 'Can I take from the drawer',
    yes: 'Yes, take it',
    icon: BanknoteIcon,
    again: 'took cash out',
  },
};

/** What to do instead: one tap sends the no with it, so nobody is left guessing at the counter. */
export const NO_REPLIES: Readonly<
  Record<Ask['kind'], readonly { icon: LucideIcon; label: string }[]>
> = {
  give_back: [
    { icon: RepeatIcon, label: 'Change the item instead' },
    { icon: SearchCheckIcon, label: 'Check the item first' },
    { icon: PackageOpenIcon, label: 'It was already used' },
    { icon: PhoneIcon, label: 'Call me first' },
  ],
  discount: [
    { icon: TicketPercentIcon, label: 'Give a smaller one' },
    { icon: PhoneIcon, label: 'Call me first' },
  ],
  cash_out: [
    { icon: BanknoteIcon, label: 'Take a smaller amount' },
    { icon: PhoneIcon, label: 'Call me first' },
  ],
};

/**
 * Someone asks for a yes, the way they would ask you at the counter: their face and their question, the thing
 * it is about, whether it is their first today, and two buttons. A no asks what to do instead.
 */
export function AskCard({
  ask,
  now,
  onDone,
  className,
}: {
  ask: Ask;
  now: number;
  onDone?: (() => void) | undefined;
  className?: string | undefined;
}) {
  const people = usePeople();
  const me = useMe();
  const answer = usePro((s) => s.answer);
  const log = usePro((s) => s.log);
  const [saysNo, setSaysNo] = React.useState(false);
  const who = findPerson(people, ask.by);
  const verb = VERB[ask.kind];
  const Icon = verb.icon;
  const times = log.filter(
    (l) => l.kind === ask.kind && findPerson(people, l.who).id === who.id,
  ).length;
  const reply = (yes: boolean, instead: string | null = null) => {
    answer(ask.id, yes, me.person.id, 'phone', instead);
    notify({
      title: yes ? `${who.first} can go ahead` : `${who.first} was told no`,
      tone: yes ? 'success' : 'info',
    });
    onDone?.();
  };
  return (
    <section
      aria-label={`${who.first}: ${verb.can} ${formatPeso(ask.amount)}?`}
      className={cn('flex flex-col gap-4', className)}
    >
      <div className="flex items-end gap-3">
        <StaffFace person={who} size="lg" />
        {/* What they would say out loud: a speech bubble with the amount as the loudest thing in it. */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <p className="text-xs text-muted-foreground">
            <span className="font-bold text-foreground">{who.first}</span> · {who.where} ·{' '}
            {whenText(ask.at, now)}
          </p>
          <div className="rounded-3xl rounded-bl-md bg-primary-soft px-4 py-2.5">
            <p className="text-sm font-semibold">{verb.can}</p>
            <p className="text-4xl leading-none font-extrabold tabular-nums">
              {formatPeso(ask.amount)}?
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        {ask.order ? (
          <div className="flex items-center gap-3 border-b px-3 py-2.5">
            <CustomerAvatar order={ask.order} withType />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">{customerTitle(ask.order)}</span>
              <OrderMeta order={ask.order} />
            </span>
            <span className="text-xs font-semibold text-muted-foreground">{ask.how}</span>
          </div>
        ) : null}
        <div className="flex items-center gap-3 p-3">
          {ask.photo ? (
            <ItemPic name={ask.what} photo={ask.photo} width={128} className="size-14" />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
            >
              <Icon className="size-6" />
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <span className="line-clamp-2 text-sm font-bold">{ask.what}</span>
            <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning-text">
              {ask.why}
            </span>
          </span>
        </div>
      </div>

      <p
        className={cn(
          'flex items-center gap-2 text-sm',
          times >= 2 ? 'font-semibold text-warning-text' : 'text-muted-foreground',
        )}
      >
        {times >= 2 ? (
          <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
        ) : (
          <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
        )}
        {times === 0
          ? `First time ${who.first} asks this today.`
          : `${who.first} already ${verb.again} ${times} ${times === 1 ? 'time' : 'times'} today.`}
      </p>

      {saysNo ? (
        <div className="motion-safe:animate-in motion-safe:fade-in flex flex-col gap-2.5">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2 size-11"
              aria-label="Back"
              onClick={() => setSaysNo(false)}
            >
              <ArrowLeftIcon aria-hidden="true" />
            </Button>
            <h3 className="text-base font-bold">What should {who.first} do instead?</h3>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {NO_REPLIES[ask.kind].map((r) => (
              <li key={r.label}>
                <Button
                  variant="outline"
                  className="h-auto min-h-14 w-full justify-start gap-2.5 rounded-2xl px-3 text-left font-semibold whitespace-normal"
                  onClick={() => reply(false, r.label)}
                >
                  <r.icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                  {r.label}
                </Button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            className="h-11 font-semibold text-muted-foreground"
            onClick={() => reply(false)}
          >
            Just say no
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-2">
          <Button
            variant="outline"
            className="col-span-2 h-14 gap-1.5 rounded-2xl text-base font-bold"
            onClick={() => setSaysNo(true)}
          >
            <XIcon aria-hidden="true" />
            No
          </Button>
          <Button
            className="col-span-3 h-14 gap-1.5 rounded-2xl font-bold"
            onClick={() => reply(true)}
          >
            <CheckIcon aria-hidden="true" />
            {verb.yes}
          </Button>
        </div>
      )}
    </section>
  );
}
