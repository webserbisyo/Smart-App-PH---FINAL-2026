import * as React from 'react';
import { ArrowLeftIcon, KeyRoundIcon, SmartphoneIcon, XIcon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { type StaffPerson } from './people.js';
import { PinPad } from './pin-pad.js';
import { StaffFace } from './staff-face.js';
import { usePro, type Ask } from './store.js';
import { findPerson, usePeople } from './use-pro.js';

const VERB: Readonly<Record<Ask['kind'], string>> = {
  give_back: 'to give back',
  discount: 'to take off',
  cash_out: 'to take out',
};

/** A face with a soft ring that breathes while we wait for them. */
function Waiting({ person }: { person: StaffPerson }) {
  return (
    <li className="flex flex-col items-center gap-2">
      <span className="relative">
        <span
          aria-hidden="true"
          className="absolute -inset-1.5 rounded-full bg-primary/15 motion-safe:animate-pulse"
        />
        <StaffFace person={person} size="xl" className="relative" />
      </span>
      <span className="flex items-center gap-1 text-sm font-bold">
        <SmartphoneIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
        {person.first}
      </span>
    </li>
  );
}

/**
 * Between asking and the answer: whose phone it went to, and a way to say yes right here with a PIN when that
 * person stands beside you.
 */
export function AskWait({ ask, onStop }: { ask: Ask; onStop: () => void }) {
  const people = usePeople();
  const answer = usePro((s) => s.answer);
  const [here, setHere] = React.useState<StaffPerson | null>(null);
  const bosses = people.filter((p) => p.role === 'owner' || p.role === 'manager');

  if (ask.state === 'no')
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="relative">
          <StaffFace
            person={findPerson(people, ask.answeredBy ?? 'owner')}
            size="xl"
            badge={false}
          />
          <span
            aria-hidden="true"
            className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-destructive text-destructive-foreground ring-4 ring-popover"
          >
            <XIcon className="size-4.5" strokeWidth={3} />
          </span>
        </span>
        <h3 className="text-xl font-extrabold">
          {findPerson(people, ask.answeredBy ?? 'owner').first} said no
        </h3>
        <p className="text-sm text-muted-foreground">
          {ask.kind === 'discount'
            ? 'Charge the full price, or pick a smaller amount.'
            : `Keep the ${formatPeso(ask.amount)}. You can ask again with another reason.`}
        </p>
        <Button className="mt-2 h-12 w-full text-base font-bold" onClick={onStop}>
          OK
        </Button>
      </div>
    );

  if (here)
    return (
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="flex items-center gap-3">
          <StaffFace person={here} size="lg" badge={false} />
          <div>
            <h3 className="text-lg font-extrabold">{here.first}, type your PIN</h3>
            <p className="text-sm text-muted-foreground">
              {VERB[ask.kind]}{' '}
              <span className="font-bold text-foreground">{formatPeso(ask.amount)}</span>
            </p>
          </div>
        </div>
        <PinPad
          compact
          label={`${here.first}'s PIN`}
          onDone={() => answer(ask.id, true, here.id, 'pin')}
        />
        <Button variant="ghost" className="h-11 gap-1.5" onClick={() => setHere(null)}>
          <ArrowLeftIcon aria-hidden="true" />
          Back
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col items-center gap-6 py-4 text-center">
      <ul className="flex justify-center gap-8">
        {bosses.map((p) => (
          <Waiting key={p.id} person={p} />
        ))}
      </ul>
      <div>
        <h3 className="text-xl font-extrabold" role="status">
          Waiting for a yes
        </h3>
        <p className="text-sm text-muted-foreground">
          Their phones just rang. The first to answer is enough.
        </p>
      </div>
      <div className="w-full rounded-2xl bg-muted/60 p-3.5">
        <p className="flex items-center justify-center gap-1.5 pb-3 text-sm font-bold">
          <KeyRoundIcon aria-hidden="true" className="size-4" />
          Is one of them beside you?
        </p>
        <div className="grid grid-cols-2 gap-2">
          {bosses.map((p) => (
            <Button
              key={p.id}
              variant="outline"
              className="h-14 justify-start gap-2.5 px-3 font-bold"
              onClick={() => setHere(p)}
            >
              <StaffFace person={p} size="sm" badge={false} />
              <span className="flex flex-col items-start leading-tight">
                {p.first}
                <span className="text-xs font-normal text-muted-foreground">Type PIN</span>
              </span>
            </Button>
          ))}
        </div>
      </div>
      <Button variant="ghost" className={cn('h-11 text-muted-foreground')} onClick={onStop}>
        Never mind
      </Button>
    </div>
  );
}
