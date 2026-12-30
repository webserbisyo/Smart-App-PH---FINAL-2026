import * as React from 'react';
import { DeleteIcon } from 'lucide-react';
import { doorWords, STAFF_PIN_LENGTH } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@smartapp/ui/components/input-otp';
import { cn } from 'cn';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
// Long enough to see the fourth dot.
const LAST_DOT_MS = 180;

/**
 * Four dots and a big number pad (T227), for a shared counter tablet: the phone's own keyboard never opens, and a
 * laptop's keys work too. Give it a new `key` after a wrong PIN to start again.
 */
export function PinPad({
  label,
  onDone,
  disabled = false,
  wrong = false,
  errorId,
  compact = false,
}: {
  label: string;
  onDone: (pin: string) => void;
  disabled?: boolean;
  // The last try was wrong: the empty dots show it and nudge.
  wrong?: boolean;
  errorId?: string | undefined;
  compact?: boolean;
}) {
  const [pin, setPin] = React.useState('');
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const full = pin.length === STAFF_PIN_LENGTH;
  const off = disabled || full;
  const change = (next: string) => {
    if (off) return;
    const digits = next.replace(/\D/g, '').slice(0, STAFF_PIN_LENGTH);
    setPin(digits);
    if (digits.length === STAFF_PIN_LENGTH)
      timer.current = window.setTimeout(() => onDone(digits), LAST_DOT_MS);
  };
  const key = cn(
    'w-full rounded-2xl text-2xl font-bold tabular-nums',
    compact ? 'h-12' : 'h-16 short-screen:h-12 md:short-screen:h-14',
  );
  return (
    <div className="mx-auto flex w-full max-w-72 flex-col items-center gap-4">
      <InputOTP
        maxLength={STAFF_PIN_LENGTH}
        value={pin}
        onChange={change}
        inputMode="none"
        pattern="[0-9]*"
        autoComplete="off"
        autoFocus
        aria-label={label}
        aria-invalid={wrong && pin === '' ? true : undefined}
        aria-describedby={errorId}
      >
        <InputOTPGroup
          className={cn(
            'gap-3',
            wrong &&
              'motion-safe:animate-in motion-safe:slide-in-from-left-4 motion-safe:duration-200',
          )}
        >
          {Array.from({ length: STAFF_PIN_LENGTH }, (_, i) => (
            <span key={i} className="relative">
              <InputOTPSlot
                index={i}
                className={cn(
                  'size-12 rounded-xl border bg-card text-transparent first:rounded-xl last:rounded-xl',
                  wrong && pin === '' && 'border-destructive',
                )}
              />
              {pin.length > i ? (
                <span
                  aria-hidden="true"
                  className="motion-safe:animate-in motion-safe:zoom-in-50 pointer-events-none absolute inset-0 z-20 m-auto size-3.5 rounded-full bg-foreground motion-safe:duration-150"
                />
              ) : null}
            </span>
          ))}
        </InputOTPGroup>
      </InputOTP>
      <div className="grid w-full grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <Button
            key={k}
            type="button"
            variant="outline"
            className={key}
            disabled={disabled}
            onClick={() => change(pin + k)}
          >
            {k}
          </Button>
        ))}
        <span />
        <Button
          type="button"
          variant="outline"
          className={key}
          disabled={disabled}
          onClick={() => change(`${pin}0`)}
        >
          0
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={key}
          disabled={disabled}
          aria-label={doorWords.erase}
          onClick={() => change(pin.slice(0, -1))}
        >
          <DeleteIcon aria-hidden="true" className="size-6" />
        </Button>
      </div>
    </div>
  );
}
