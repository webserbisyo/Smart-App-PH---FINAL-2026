import { CheckIcon } from 'lucide-react';
import { askWords, discountWords, formatPeso, type StaffFaceData } from '@smartapp/core';
import { AsyncButton, type AsyncStatus } from '@smartapp/ui/compositions/async-button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { StaffFace } from '../team/staff-face.js';
import { firstName } from './ask-card.js';

const W = discountWords;

/** The yes to pesos off (T231): who said it, how much comes off, and one tap that puts it on. */
export function DiscountYes({
  amount,
  yes,
  button,
  less,
  status,
  disabled,
  onTake,
}: {
  amount: number;
  yes: StaffFaceData | null;
  // What they pay with it.
  button: string;
  // The sale got smaller after the yes, so less comes off.
  less: boolean;
  status: AsyncStatus;
  disabled: boolean;
  onTake: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      {yes ? (
        <p
          role="status"
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 flex items-center gap-2 rounded-full bg-success-soft py-1.5 pr-3 pl-1.5 text-sm font-bold text-success-text"
        >
          <StaffFace person={yes} size="sm" badge={false} />
          {askWords.saidYes(firstName(yes))}
          <DrawnCheckIcon className="size-5" />
        </p>
      ) : null}
      <p className="text-6xl leading-tight font-extrabold tabular-nums">−{formatPeso(amount)}</p>
      {less ? <p className="text-sm text-muted-foreground">{W.yesBody}</p> : null}
      <AsyncButton
        status={status}
        busyLabel={W.saving}
        doneLabel={W.saved(formatPeso(amount))}
        disabled={disabled}
        className="h-14 w-full gap-2 text-base font-bold tabular-nums"
        onClick={onTake}
      >
        <CheckIcon aria-hidden="true" />
        {button}
      </AsyncButton>
    </div>
  );
}
