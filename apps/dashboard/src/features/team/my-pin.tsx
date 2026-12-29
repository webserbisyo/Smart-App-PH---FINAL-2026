import * as React from 'react';
import { doorWords, errorWords, pinProblem, STAFF_PIN_LENGTH } from '@smartapp/core';
import { errorCodeOf, useSetMyPin } from '@smartapp/data';
import { PinPad } from '@/app/team/pin-pad';

const W = doorWords.pick;

/** The owner's own PIN, typed twice. It only opens what a manager sees, on the shop's tablet. */
export function MyPin({ onSaved }: { onSaved: () => void }) {
  const save = useSetMyPin();
  const problemId = React.useId();
  const [first, setFirst] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [round, setRound] = React.useState(0);
  const again = (message: string | null, keep: string | null = null) => {
    setFirst(keep);
    setProblem(message);
    setRound((n) => n + 1);
  };
  const typed = (pin: string) => {
    if (first === null)
      return pinProblem(pin, STAFF_PIN_LENGTH) === null ? again(null, pin) : again(W.easy);
    if (pin !== first) return again(W.different);
    save.mutate(
      { pin },
      { onSuccess: onSaved, onError: (error) => again(errorWords(errorCodeOf(error))) },
    );
  };
  const label = first === null ? W.title : W.again;
  return (
    <div className="flex flex-col items-center gap-3 pb-2">
      <p className="font-bold">{label}</p>
      <p
        id={problemId}
        role="alert"
        className="flex min-h-5 items-center text-center text-sm font-semibold text-balance text-destructive-text"
      >
        {problem}
      </p>
      <PinPad
        key={round}
        label={label}
        wrong={problem !== null}
        errorId={problem ? problemId : undefined}
        disabled={save.isPending || save.isSuccess}
        compact
        onDone={typed}
      />
    </div>
  );
}
