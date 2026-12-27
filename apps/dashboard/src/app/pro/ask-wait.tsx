import * as React from 'react';
import {
  ArrowLeftIcon,
  Clock3Icon,
  KeyRoundIcon,
  MegaphoneIcon,
  RotateCcwIcon,
  SmartphoneIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
} from '@smartapp/ui/components/circular-progress';
import { cn } from 'cn';
import { useNow } from '../orders/use-now.js';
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

// After this nobody should keep a customer standing at the counter.
const PATIENCE_MS = 2 * 60_000;

/** What the cashier can say to the customer after a no. */
const SAY: Readonly<Record<string, string>> = {
  'Change the item instead': '“We’ll make you a new one right away.”',
  'Check the item first': '“Let me check it with you first.”',
  'It was already used': '“Sorry, we can’t give money back once it’s used.”',
  'Call me first': '“One moment, I’m calling the owner.”',
  'Give a smaller one': '“I can take a little less off for you.”',
};

/** A face inside a ring that empties while we wait for them. */
function Waiting({ person, left }: { person: StaffPerson; left: number }) {
  return (
    <li className="flex flex-col items-center gap-2">
      <span className="relative flex size-24 items-center justify-center">
        <CircularProgress
          value={left}
          size={96}
          thickness={4}
          aria-label={`Waiting for ${person.first}`}
          className="absolute inset-0"
        >
          <CircularProgressIndicator>
            <CircularProgressTrack className="text-muted" />
            <CircularProgressRange className={left > 0 ? 'text-primary' : 'text-muted'} />
          </CircularProgressIndicator>
        </CircularProgress>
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
 * Between asking and the answer: whose phone it went to, a way to say yes right here with a PIN when that
 * person stands beside you, and what to do when nobody answers.
 */
export function AskWait({
  ask,
  onStop,
  onAgain,
  onLater,
}: {
  ask: Ask;
  onStop: () => void;
  // Back to the first step, with another reason or amount.
  onAgain?: (() => void) | undefined;
  // Nobody answered: promise it for later instead (give backs only).
  onLater?: (() => void) | undefined;
}) {
  const people = usePeople();
  const answer = usePro((s) => s.answer);
  const now = useNow(1_000).getTime();
  const [here, setHere] = React.useState<StaffPerson | null>(null);
  const bosses = people.filter((p) => p.role === 'owner' || p.role === 'manager');

  if (ask.state === 'no') {
    const boss = findPerson(people, ask.answeredBy ?? 'owner');
    const say = ask.reply ? SAY[ask.reply] : undefined;
    return (
      <div className="flex flex-col gap-4 py-2">
        <div className="flex items-end gap-3">
          <StaffFace person={boss} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <p className="text-xs text-muted-foreground">
              <span className="font-bold text-foreground">{boss.first}</span> answered
            </p>
            <div className="rounded-3xl rounded-bl-md bg-destructive-soft px-4 py-2.5 text-destructive-text">
              <p className="text-2xl leading-tight font-extrabold">Not this time</p>
              {ask.reply ? <p className="text-sm font-bold">{ask.reply}.</p> : null}
            </div>
          </div>
        </div>
        {say ? (
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3.5">
            <MegaphoneIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <p className="flex min-w-0 flex-col">
              <span className="text-xs text-muted-foreground">You can say</span>
              <span className="text-sm font-bold">{say}</span>
            </p>
          </div>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {ask.kind === 'discount'
            ? 'They pay the full price for now.'
            : `The ${formatPeso(ask.amount)} stays in the drawer.`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-12 gap-1.5 text-base font-bold"
            onClick={onAgain ?? onStop}
          >
            <RotateCcwIcon aria-hidden="true" />
            Ask again
          </Button>
          <Button className="h-12 text-base font-bold" onClick={onStop}>
            OK
          </Button>
        </div>
      </div>
    );
  }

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

  const passed = Math.max(0, now - ask.at);
  const left = Math.max(0, 100 - Math.round((passed / PATIENCE_MS) * 100));
  const tooLong = left === 0;
  return (
    <div className="flex flex-col gap-5 pt-1 pb-2">
      <div className="flex flex-col items-center gap-3 text-center">
        <ul className="flex justify-center gap-6">
          {bosses.map((p) => (
            <Waiting key={p.id} person={p} left={left} />
          ))}
        </ul>
        <div>
          <h3 className="text-xl font-extrabold" role="status">
            {tooLong ? 'No answer yet' : 'Waiting for a yes'}
          </h3>
          <p className="text-sm text-muted-foreground">
            {tooLong
              ? 'Don’t keep your customer standing. Pick one below.'
              : 'Their phones just rang. The first to answer is enough.'}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h4 className="flex items-center gap-1.5 text-sm font-bold">
          <KeyRoundIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          Beside you? They can type their PIN
        </h4>
        <div className="grid grid-cols-2 gap-2">
          {bosses.map((p) => (
            <Button
              key={p.id}
              variant="outline"
              className="h-14 justify-start gap-2.5 rounded-2xl px-3 font-bold"
              onClick={() => setHere(p)}
            >
              <StaffFace person={p} size="sm" badge={false} />
              {p.first}
            </Button>
          ))}
        </div>
      </div>
      {onLater ? (
        <button
          type="button"
          onClick={onLater}
          className={cn(
            'flex min-h-16 w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
            tooLong && 'border-primary bg-primary-soft',
          )}
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
          >
            <Clock3Icon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-bold">Nobody can answer? Give it back later</span>
            <span className="text-xs text-muted-foreground">
              Take their number. The owner sends it when they see this.
            </span>
          </span>
        </button>
      ) : null}
      <Button variant="ghost" className="h-11 text-muted-foreground" onClick={onStop}>
        Never mind
      </Button>
    </div>
  );
}
