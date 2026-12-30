import * as React from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import {
  doorWords,
  errorWords,
  formatClock,
  pinProblem,
  STAFF_PIN_LENGTH,
  type DoorPerson,
  type StaffFaceData,
} from '@smartapp/core';
import { errorCodeOf, usePickOwnPin, useStaffLogin } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { staffDoor } from '@/app/data';
import { leftWork } from '@/app/lock';
import { PinPad } from '@/app/team/pin-pad';
import { StaffFace } from '@/app/team/staff-face';

const W = doorWords;

/** One person in the middle of the screen: their face, what to do, and a way back to the faces. */
export function PersonFrame({
  person,
  name,
  title,
  line,
  done = false,
  onBack,
  children,
}: {
  person: StaffFaceData;
  name: string;
  title: string;
  line?: string | undefined;
  // The PIN was right: a check over the face while their page opens.
  done?: boolean;
  onBack?: (() => void) | undefined;
  children?: React.ReactNode;
}) {
  return (
    <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 flex w-full flex-col items-center gap-5 motion-safe:duration-300 short-screen:gap-3">
      <span className="relative">
        <StaffFace
          person={person}
          className="size-24 md:size-28 short-screen:size-16"
          badge={false}
        />
        {done ? (
          <span
            aria-hidden="true"
            className="motion-safe:animate-in motion-safe:zoom-in-50 absolute inset-0 flex items-center justify-center rounded-full bg-success/90 text-success-foreground motion-safe:duration-200"
          >
            <DrawnCheckIcon className="size-14" />
          </span>
        ) : null}
      </span>
      <div className="flex max-w-xs flex-col items-center gap-0.5 text-center">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        {line ? <p className="text-balance text-muted-foreground">{line}</p> : null}
      </div>
      {children}
      {onBack ? (
        <Button
          variant="ghost"
          className="h-11 gap-1.5 text-muted-foreground"
          disabled={done}
          onClick={onBack}
        >
          <ArrowLeftIcon aria-hidden="true" />
          {W.not(name)}
        </Button>
      ) : null}
    </div>
  );
}

function Problem({ id, children }: { id: string; children: string | null }) {
  return (
    // Always there, so a screen reader hears it and the pad never jumps.
    <p
      id={id}
      role="alert"
      className="-my-2 flex min-h-10 max-w-xs items-center text-center text-sm font-semibold text-balance text-destructive-text"
    >
      {children}
    </p>
  );
}

/** Type your PIN. A wrong one never says how many tries are left, only what the API answers. */
export function PinStep({
  person,
  name,
  onBack,
}: {
  person: DoorPerson;
  name: string;
  onBack?: (() => void) | undefined;
}) {
  const login = useStaffLogin(staffDoor);
  const problemId = React.useId();
  const [tries, setTries] = React.useState(0);
  const stopped = person.blocked || person.waitUntil !== null;
  const code = login.isError ? errorCodeOf(login.error) : null;
  const problem = person.blocked
    ? W.blocked
    : person.waitUntil
      ? W.waitUntil(formatClock(person.waitUntil))
      : code && !login.isPending
        ? errorWords(code)
        : null;
  return (
    <PersonFrame
      person={person}
      name={name}
      title={W.hi(name)}
      line={stopped ? undefined : leftWork(person.id) ? W.keep : W.typePin}
      onBack={onBack}
    >
      <Problem id={problemId}>{problem}</Problem>
      {stopped ? null : (
        <PinPad
          key={tries}
          label={W.pin}
          wrong={code !== null}
          errorId={problem ? problemId : undefined}
          disabled={login.isPending || login.isSuccess}
          onDone={(pin) =>
            login.mutate({ staffId: person.id, pin }, { onError: () => setTries((n) => n + 1) })
          }
        />
      )}
    </PersonFrame>
  );
}

/** After the first PIN: four numbers only they know, typed twice. */
export function PickPin({
  person,
  name,
  onBack,
}: {
  person: StaffFaceData;
  name: string;
  onBack: () => void;
}) {
  const save = usePickOwnPin(staffDoor);
  const problemId = React.useId();
  const [first, setFirst] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  // Counts every start over, so the pad begins empty each time.
  const [round, setRound] = React.useState(0);
  const again = (message: string | null) => {
    setFirst(null);
    setProblem(message);
    setRound((n) => n + 1);
  };
  const typed = (pin: string) => {
    if (first === null) {
      if (pinProblem(pin, STAFF_PIN_LENGTH) !== null) return again(W.pick.easy);
      setFirst(pin);
      setProblem(null);
      setRound((n) => n + 1);
      return;
    }
    if (pin !== first) return again(W.pick.different);
    save.mutate({ pin }, { onError: (error) => again(errorWords(errorCodeOf(error))) });
  };
  return (
    <PersonFrame
      person={person}
      name={name}
      title={first === null ? W.pick.title : W.pick.again}
      line={first === null ? W.pick.line : undefined}
      onBack={onBack}
    >
      <Problem id={problemId}>{problem}</Problem>
      <PinPad
        key={round}
        label={first === null ? W.pick.title : W.pick.again}
        wrong={problem !== null}
        errorId={problem ? problemId : undefined}
        disabled={save.isPending || save.isSuccess}
        onDone={typed}
      />
    </PersonFrame>
  );
}
