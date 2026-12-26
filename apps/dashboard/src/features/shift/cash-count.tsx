import { MinusIcon } from 'lucide-react';
import { Button } from '@smartapp/ui/components/button';
import { CountUp } from '@smartapp/ui/compositions/count-up';
import { cn } from 'cn';

// Philippine bills in their own colours, so a hand finds the right one without reading. Full class names, so
// Tailwind sees them. The ₱20 coin is counted with the ₱20 bill.
const BILLS = [
  { peso: 1000, look: 'bg-chart-1' },
  { peso: 500, look: 'bg-highlight' },
  { peso: 200, look: 'bg-chart-3' },
  { peso: 100, look: 'bg-chart-4' },
  { peso: 50, look: 'bg-chart-5' },
  { peso: 20, look: 'bg-chart-2' },
] as const;
const COINS = [
  { peso: 10, look: 'bg-chart-6' },
  { peso: 5, look: 'bg-chart-6' },
  { peso: 1, look: 'bg-chart-6' },
] as const;

export type Count = Readonly<Record<number, number>>;

export function countTotal(count: Count): number {
  return Object.entries(count).reduce((sum, [peso, n]) => sum + Number(peso) * n * 100, 0);
}

/** The pieces that make an amount, biggest first (the sample buttons use it). */
export function piecesOf(centavos: number): Count {
  let left = Math.round(centavos / 100);
  const out: Record<number, number> = {};
  for (const { peso } of [...BILLS, ...COINS]) {
    const n = Math.floor(left / peso);
    if (n > 0) out[peso] = n;
    left -= n * peso;
  }
  return out;
}

/**
 * Count cash by tapping what is in your hand: one tap is one bill or coin. The total adds up by itself; no
 * typing and no maths.
 */
export function CashCount({ count, onChange }: { count: Count; onChange: (count: Count) => void }) {
  const add = (peso: number, by: number) =>
    onChange({ ...count, [peso]: Math.max(0, (count[peso] ?? 0) + by) });
  const tile = ({ peso, look }: { peso: number; look: string }, coin: boolean) => {
    const n = count[peso] ?? 0;
    return (
      <li key={peso} className="relative">
        <button
          type="button"
          aria-label={`Add one ${peso} peso. ${n} counted`}
          onClick={() => add(peso, 1)}
          className={cn(
            'relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-2xl border bg-card pl-4 text-left shadow-xs transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95',
            coin ? 'h-16 pr-3' : 'h-20 pr-3 md:h-24',
            n > 0 && 'border-primary bg-primary-soft',
          )}
        >
          <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-2', look)} />
          <span
            className={cn('font-extrabold tabular-nums', coin ? 'text-lg' : 'text-xl md:text-2xl')}
          >
            ₱{peso.toLocaleString('en-PH')}
          </span>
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
            variant="outline"
            size="icon"
            className="absolute -top-2 -right-2 size-8 rounded-full bg-card shadow-xs after:absolute after:-inset-1.5"
            aria-label={`Take one ${peso} peso away`}
            onClick={() => add(peso, -1)}
          >
            <MinusIcon aria-hidden="true" />
          </Button>
        ) : null}
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="text-center" aria-live="polite">
        <p className="text-sm font-semibold text-muted-foreground">You counted</p>
        <p className="text-5xl font-extrabold tabular-nums">
          ₱<CountUp value={countTotal(count) / 100} />
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">{BILLS.map((b) => tile(b, false))}</ul>
      <ul className="grid grid-cols-3 gap-3">{COINS.map((c) => tile(c, true))}</ul>
    </div>
  );
}
