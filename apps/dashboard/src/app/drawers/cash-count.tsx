import * as React from 'react';
import { HandIcon, KeyboardIcon, MinusIcon, RotateCcwIcon } from 'lucide-react';
import {
  CASH_BILLS,
  CASH_COINS,
  countTotal,
  drawerWords,
  type CashCount as Count,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { CountUp } from '@smartapp/ui/compositions/count-up';
import { cn } from 'cn';

const W = drawerWords;
// Philippine bills in their own colours, so a hand finds the right one without reading. Full class names, so Tailwind
// sees them. Coins share one.
const BILL_LOOK: Readonly<Record<(typeof CASH_BILLS)[number], string>> = {
  100_000: 'bg-chart-1',
  50_000: 'bg-highlight',
  20_000: 'bg-chart-3',
  10_000: 'bg-chart-4',
  5_000: 'bg-chart-5',
  2_000: 'bg-chart-2',
};
const COIN_LOOK = 'bg-chart-6';
// More of one bill than this is a slip of the finger.
const MOST = 9_999;

/**
 * Count cash by tapping what is in your hand (T232): one tap is one bill or coin, and the total adds up by itself. A bag
 * of coins is quicker to type: "Type how many" turns every tile into a number.
 */
export function CashCount({
  count,
  onChange,
  disabled = false,
}: {
  count: Count;
  onChange: (count: Count) => void;
  disabled?: boolean;
}) {
  const [typing, setTyping] = React.useState(false);
  const total = countTotal(count);
  const set = (piece: number, n: number) =>
    onChange({ ...count, [piece]: Math.min(MOST, Math.max(0, n)) });
  const tile = (piece: number, look: string, coin: boolean) => (
    <Piece
      key={piece}
      name={W.piece(piece)}
      n={count[piece] ?? 0}
      look={look}
      coin={coin}
      typing={typing}
      disabled={disabled}
      onSet={(n) => set(piece, n)}
    />
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="text-center" aria-live="polite">
        <p className="text-sm font-semibold text-muted-foreground">{W.counted}</p>
        <p className="text-5xl font-extrabold tabular-nums">
          ₱<CountUp value={total / 100} decimalPlaces={total % 100 === 0 ? 0 : 2} />
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {CASH_BILLS.map((piece) => tile(piece, BILL_LOOK[piece], false))}
      </ul>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {CASH_COINS.map((piece) => tile(piece, COIN_LOOK, true))}
      </ul>
      <div className="flex justify-center gap-1">
        <Button
          type="button"
          variant="ghost"
          className="h-11 gap-1.5 text-muted-foreground"
          disabled={disabled}
          onClick={() => setTyping((on) => !on)}
        >
          {typing ? <HandIcon aria-hidden="true" /> : <KeyboardIcon aria-hidden="true" />}
          {typing ? W.tapIt : W.typeIt}
        </Button>
        {total > 0 ? (
          <Button
            type="button"
            variant="ghost"
            className="h-11 gap-1.5 text-muted-foreground"
            disabled={disabled}
            onClick={() => onChange({})}
          >
            <RotateCcwIcon aria-hidden="true" />
            {W.startOver}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** One kind of bill or coin and how many of it: a big tap, or a number to type. */
function Piece({
  name,
  n,
  look,
  coin,
  typing,
  disabled,
  onSet,
}: {
  name: string;
  n: number;
  look: string;
  coin: boolean;
  typing: boolean;
  disabled: boolean;
  onSet: (n: number) => void;
}) {
  const box = cn(
    'relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-2xl border bg-card pr-3 pl-4 text-left shadow-xs',
    coin ? 'h-14 md:h-16' : 'h-18 md:h-24',
    n > 0 && 'border-primary bg-primary-soft',
  );
  const label = (
    <>
      <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-2', look)} />
      <span className={cn('font-extrabold tabular-nums', coin ? 'text-lg' : 'text-xl md:text-2xl')}>
        {name}
      </span>
    </>
  );
  if (typing)
    return (
      <li className={box}>
        {label}
        <NumberField
          value={n === 0 ? null : n}
          onValueChange={(next) => onSet(next ?? 0)}
          min={0}
          max={MOST}
          disabled={disabled}
          className="w-20"
        >
          <NumberFieldGroup className="h-11 rounded-xl bg-card">
            <NumberFieldInput
              aria-label={W.howMany(name)}
              inputMode="numeric"
              placeholder="0"
              className="text-lg font-extrabold"
              onFocus={(e) => e.currentTarget.select()}
            />
          </NumberFieldGroup>
        </NumberField>
      </li>
    );
  return (
    <li className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-label={W.addOne(name, n)}
        onClick={() => onSet(n + 1)}
        className={cn(
          box,
          'transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95',
        )}
      >
        {label}
        <span
          className={cn(
            'text-2xl font-extrabold tabular-nums',
            n === 0 ? 'text-muted-foreground/40' : 'text-primary',
          )}
        >
          {n}
        </span>
      </button>
      {n > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={disabled}
          className="absolute -top-2 -right-2 size-8 rounded-full bg-card shadow-xs after:absolute after:-inset-1.5"
          aria-label={W.takeOne(name)}
          onClick={() => onSet(n - 1)}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  );
}
