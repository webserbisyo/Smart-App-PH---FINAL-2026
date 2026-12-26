import * as React from 'react';
import { DeleteIcon } from 'lucide-react';
import { Button } from '@smartapp/ui/components/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@smartapp/ui/components/input-otp';
import { cn } from 'cn';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/** Four dots and a big number pad, for a shared counter tablet. A keyboard can type the numbers too. */
export function PinPad({
  onDone,
  label,
  compact = false,
}: {
  onDone: (pin: string) => void;
  label: string;
  compact?: boolean;
}) {
  const [pin, setPin] = React.useState('');
  const change = (next: string) => {
    const digits = next.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (digits.length === 4) window.setTimeout(() => onDone(digits), 220);
  };
  const key = cn('w-full rounded-2xl text-2xl font-bold tabular-nums', compact ? 'h-12' : 'h-16');
  return (
    <div className="mx-auto flex w-full max-w-72 flex-col items-center gap-4">
      <InputOTP
        maxLength={4}
        value={pin}
        onChange={change}
        inputMode="none"
        autoFocus
        aria-label={label}
        pattern="[0-9]*"
      >
        <InputOTPGroup className="gap-3">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="relative">
              <InputOTPSlot
                index={i}
                className="size-12 rounded-xl border text-transparent first:rounded-xl last:rounded-xl"
              />
              {pin.length > i ? (
                <span
                  aria-hidden="true"
                  className="motion-safe:animate-in motion-safe:zoom-in-50 pointer-events-none absolute inset-0 z-20 m-auto size-3.5 rounded-full bg-foreground"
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
            onClick={() => change(pin + k)}
          >
            {k}
          </Button>
        ))}
        <span />
        <Button type="button" variant="outline" className={key} onClick={() => change(`${pin}0`)}>
          0
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={key}
          aria-label="Erase"
          onClick={() => setPin(pin.slice(0, -1))}
        >
          <DeleteIcon aria-hidden="true" className="size-6" />
        </Button>
      </div>
    </div>
  );
}
