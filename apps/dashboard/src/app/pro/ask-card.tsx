import { BanknoteIcon, CheckIcon, HandCoinsIcon, TicketPercentIcon, XIcon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { ItemPic } from './photo.js';
import { StaffFace } from './staff-face.js';
import { usePro, type Ask } from './store.js';
import { whenText } from './time.js';
import { findPerson, useMe, usePeople } from './use-pro.js';

const VERB: Readonly<Record<Ask['kind'], { wants: string; yes: string; icon: typeof XIcon }>> = {
  give_back: { wants: 'wants to give back', yes: 'Yes, give it back', icon: HandCoinsIcon },
  discount: { wants: 'wants to take off', yes: 'Yes, give the discount', icon: TicketPercentIcon },
  cash_out: { wants: 'wants to take from the drawer', yes: 'Yes, take it', icon: BanknoteIcon },
};

/**
 * Someone asks for a yes (the owner's or manager's side of "money going out needs a yes"): who, how much, the
 * item's photo, why, and two buttons. Everything needed to decide is on the card.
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
  const who = findPerson(people, ask.by);
  const verb = VERB[ask.kind];
  const Icon = verb.icon;
  const reply = (yes: boolean) => {
    answer(ask.id, yes, me.person.id, 'phone');
    notify({
      title: yes ? `${who.first} can go ahead` : `${who.first} was told no`,
      tone: yes ? 'success' : 'info',
    });
    onDone?.();
  };
  return (
    <section
      aria-label={`${who.first} ${verb.wants} ${formatPeso(ask.amount)}`}
      className={cn('flex flex-col gap-3', className)}
    >
      <div className="flex items-center gap-3">
        <StaffFace person={who} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm text-muted-foreground">
            <span className="font-bold text-foreground">{who.first}</span> {verb.wants}
          </p>
          <p className="text-3xl leading-tight font-extrabold tabular-nums">
            {formatPeso(ask.amount)}
          </p>
          <p className="text-xs text-muted-foreground">{whenText(ask.at, now)}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-2.5">
        {ask.photo ? (
          <ItemPic name={ask.what} photo={ask.photo} width={128} className="size-14" />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-card text-muted-foreground"
          >
            <Icon className="size-6" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col text-sm">
          <span className="font-bold">{ask.what}</span>
          <span className="font-semibold text-warning-text">{ask.why}</span>
          <span className="truncate text-xs text-muted-foreground">
            {[ask.orderNo ? `Order ${ask.orderNo}` : null, ask.customer, ask.how]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-5 gap-2">
        <Button
          variant="outline"
          className="col-span-2 h-12 gap-1.5 text-base font-bold"
          onClick={() => reply(false)}
        >
          <XIcon aria-hidden="true" />
          No
        </Button>
        <Button className="col-span-3 h-12 gap-1.5 font-bold" onClick={() => reply(true)}>
          <CheckIcon aria-hidden="true" />
          {verb.yes}
        </Button>
      </div>
    </section>
  );
}
