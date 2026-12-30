import * as React from 'react';
import {
  ArrowLeftIcon,
  BadgePercentIcon,
  Clock3Icon,
  KeyRoundIcon,
  MegaphoneIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  ASK_PATIENCE_MINUTES,
  askWords,
  discountWords,
  errorWords,
  formatPeso,
  ordersWords,
  type Ask,
  type AskHelper,
} from '@smartapp/core';
import { errorCodeOf, useAskHelpers, usePinYes } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
} from '@smartapp/ui/components/circular-progress';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { cn } from 'cn';
import { useNow } from '../orders/use-now.js';
import { PinPad } from '../team/pin-pad.js';
import { StaffFace } from '../team/staff-face.js';
import { useOnlineStatus } from '../use-online-status.js';
import { firstName } from './ask-card.js';

const W = askWords;
const PATIENCE_MS = ASK_PATIENCE_MINUTES * 60_000;

/** A face inside a ring that empties while we wait for them. */
function Waiting({ person, left }: { person: AskHelper; left: number }) {
  const name = firstName(person);
  return (
    <li className="flex flex-col items-center gap-2">
      <span className="relative flex size-24 items-center justify-center">
        <CircularProgress
          value={left}
          size={96}
          thickness={4}
          aria-label={W.waitingFor(name)}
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
        {person.rings ? (
          <SmartphoneIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
        ) : null}
        {name}
      </span>
    </li>
  );
}

/** The boss who stands beside the cashier types their own PIN, on the cashier's device. */
function PinHere({ ask, person, onBack }: { ask: Ask; person: AskHelper; onBack: () => void }) {
  const yes = usePinYes();
  const problemId = React.useId();
  // Counts the wrong tries, so the pad begins empty each time.
  const [tries, setTries] = React.useState(0);
  const name = firstName(person);
  const code = yes.isError ? errorCodeOf(yes.error) : null;
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="flex items-center gap-3">
        <StaffFace person={person} size="lg" badge={false} />
        <div>
          <h3 className="text-lg font-extrabold">{W.typePin(name)}</h3>
          <p className="text-sm text-muted-foreground">
            {W.to(ask.cause)}{' '}
            <span className="font-bold text-foreground tabular-nums">{formatPeso(ask.amount)}</span>
          </p>
        </div>
      </div>
      <p
        id={problemId}
        role="alert"
        className="min-h-5 text-center text-sm font-semibold text-destructive-text"
      >
        {code && !yes.isPending ? errorWords(code) : null}
      </p>
      <PinPad
        key={tries}
        compact
        label={W.pinOf(name)}
        wrong={code !== null}
        errorId={code ? problemId : undefined}
        disabled={yes.isPending || yes.isSuccess}
        onDone={(pin) =>
          yes.mutate(
            { id: ask.id, staffId: person.id, pin },
            { onError: () => setTries((n) => n + 1) },
          )
        }
      />
      <Button variant="ghost" className="h-11 gap-1.5" onClick={onBack}>
        <ArrowLeftIcon aria-hidden="true" />
        {W.back}
      </Button>
    </div>
  );
}

/** The answer was no: what to say to the customer, and what happens to the money. */
function NotThisTime({ ask, onAgain, onClose }: EndProps & { ask: Ask }) {
  const boss = ask.answer?.by;
  const reply = ask.answer?.reply ?? null;
  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="flex items-end gap-3">
        {boss ? <StaffFace person={boss} size="lg" /> : null}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          {boss ? (
            <p className="text-xs text-muted-foreground">{W.answered(firstName(boss))}</p>
          ) : null}
          <div
            role="status"
            className="rounded-3xl rounded-bl-md bg-destructive-soft px-4 py-2.5 text-destructive-text"
          >
            <p className="text-2xl leading-tight font-extrabold">{W.notThisTime}</p>
            {reply ? <p className="text-sm font-bold">{W.replies[reply].button}.</p> : null}
          </div>
        </div>
      </div>
      {reply ? (
        <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3.5">
          <MegaphoneIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          <p className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">{W.youCanSay}</span>
            <span className="text-sm font-bold">{W.replies[reply].say}</span>
          </p>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {ask.cause === 'discount'
          ? W.fullPrice
          : (ask.cause === 'cash_out' ? W.staysInside : W.stays)(formatPeso(ask.amount))}
      </p>
      <EndButtons onAgain={onAgain} onClose={onClose} />
    </div>
  );
}

interface EndProps {
  // Back to the first step, with another reason or amount.
  onAgain?: (() => void) | undefined;
  onClose: () => void;
}

function EndButtons({ onAgain, onClose }: EndProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {onAgain ? (
        <Button
          variant="outline"
          className="h-12 gap-1.5 text-base font-bold"
          onClick={() => onAgain()}
        >
          <RotateCcwIcon aria-hidden="true" />
          {W.again}
        </Button>
      ) : null}
      <Button className="h-12 text-base font-bold only:col-span-2" onClick={onClose}>
        {W.ok}
      </Button>
    </div>
  );
}

/** What to do instead of waiting: one tap, stronger once the wait is too long. */
interface WayOut {
  icon: LucideIcon;
  title: string;
  line: string;
  onClick: () => void;
}
function WayOutRow({ icon: Icon, title, line, onClick, strong }: WayOut & { strong: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-16 w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
        strong && 'border-primary bg-primary-soft',
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-bold tabular-nums">{title}</span>
        <span className="text-xs text-muted-foreground">{line}</span>
      </span>
    </button>
  );
}

/** Whose phones ring, and who stands beside the counter and can type a PIN. */
function Helpers({
  helpers,
  left,
  noPins,
  onPin,
}: {
  helpers: ReturnType<typeof useAskHelpers>;
  left: number;
  noPins: string;
  onPin: (id: string) => void;
}) {
  const people = helpers.data ?? [];
  const tooLong = left === 0;
  const rung = people.filter((p) => p.rings).map(firstName);
  const pins = people.filter((p) => p.pin === 'ready');
  return (
    <>
      <div className="flex flex-col items-center gap-3 text-center">
        {helpers.data ? (
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3">
            {people.map((p) => (
              <Waiting key={p.id} person={p} left={left} />
            ))}
          </ul>
        ) : helpers.isError ? (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">{W.noOne}</p>
            <Button variant="outline" className="h-11" onClick={() => void helpers.refetch()}>
              {ordersWords.states.tryAgain}
            </Button>
          </div>
        ) : (
          <div className="flex gap-6" aria-hidden="true">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="size-24 rounded-full" />
          </div>
        )}
        <div>
          <h3 className="text-xl font-extrabold" role="status">
            {tooLong ? W.late : W.waiting}
          </h3>
          <p className="text-sm text-muted-foreground">
            {tooLong ? W.dontKeep : rung.length > 0 ? W.rang(rung) : W.onScreen}
          </p>
        </div>
      </div>
      {pins.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h4 className="flex items-center gap-1.5 text-sm font-bold">
            <KeyRoundIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            {W.beside}
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {pins.map((p) => (
              <Button
                key={p.id}
                variant="outline"
                className="h-14 min-w-0 justify-start gap-2.5 rounded-2xl px-3 font-bold"
                onClick={() => onPin(p.id)}
              >
                <StaffFace person={p} size="sm" badge={false} />
                <span className="truncate">{firstName(p)}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : helpers.data ? (
        <p className="text-center text-sm text-muted-foreground">{noPins}</p>
      ) : null}
    </>
  );
}

/**
 * Between asking and the answer (T230): whose phone it went to, a way to say yes right here with a PIN when that
 * person stands beside you, and what to do when nobody answers.
 */
export function AskWait({
  ask,
  since,
  onStop,
  onClose,
  onAgain,
  onLater,
  alone,
}: {
  ask: Ask;
  // When this device asked; the clock of a cheap tablet can be minutes off from ours.
  since: number;
  // "Never mind": takes the question back.
  onStop: () => void;
  onClose: () => void;
  onAgain?: (() => void) | undefined;
  // Nobody answered: promise it for later instead.
  onLater?: (() => void) | undefined;
  // Nobody answered: what this person may take off without anyone (T231).
  alone?: { amount: number; onTake: () => void } | undefined;
}) {
  const discount = ask.cause === 'discount';
  let out: WayOut | null = null;
  if (onLater) out = { icon: Clock3Icon, title: W.later, line: W.laterLine, onClick: onLater };
  else if (alone)
    out = {
      icon: BadgePercentIcon,
      title: discountWords.instead(formatPeso(alone.amount)),
      line: discountWords.insteadLine,
      onClick: alone.onTake,
    };
  const online = useOnlineStatus();
  const now = useNow(1_000).getTime();
  const helpers = useAskHelpers({ enabled: ask.status === 'waiting' });
  // Who stands beside the counter and types their PIN.
  const [here, setHere] = React.useState<string | null>(null);
  const beside = helpers.data?.find((p) => p.id === here);
  if (ask.status === 'no') return <NotThisTime ask={ask} onAgain={onAgain} onClose={onClose} />;
  if (ask.status !== 'waiting') {
    const [title, body] =
      ask.status === 'ended'
        ? [ask.answer ? W.over.stopped : W.over.title, ask.answer ? W.over.unused : W.over.body]
        : [W.over.stopped, W.over.stoppedBody];
    return (
      <div className="flex flex-col gap-4 py-2">
        <div role="status" className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-xl font-extrabold">{title}</h3>
          <p className="text-sm text-muted-foreground">{body}</p>
        </div>
        {out && ask.status === 'ended' && !ask.answer ? <WayOutRow {...out} strong /> : null}
        <EndButtons onAgain={onAgain} onClose={onClose} />
      </div>
    );
  }
  if (beside) return <PinHere ask={ask} person={beside} onBack={() => setHere(null)} />;
  const left = Math.max(0, 100 - Math.round(((now - since) / PATIENCE_MS) * 100));
  return (
    <div className="flex flex-col gap-5 pt-1 pb-2">
      {online ? null : (
        <p role="alert" className="rounded-2xl bg-warning-soft p-3 text-sm text-warning-text">
          {W.offline}
        </p>
      )}
      <Helpers
        helpers={helpers}
        left={Math.min(100, left)}
        // Only money for a customer can be promised for later.
        noPins={discount || ask.cause === 'cash_out' ? W.noPinsDiscount : W.noPins}
        onPin={setHere}
      />
      {out ? <WayOutRow {...out} strong={left === 0} /> : null}
      <Button variant="ghost" className="h-11 text-muted-foreground" onClick={onStop}>
        {discount ? discountWords.full : W.neverMind}
      </Button>
    </div>
  );
}
