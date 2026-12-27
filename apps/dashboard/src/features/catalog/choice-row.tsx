import { ChevronRightIcon, CircleDashedIcon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { cn } from 'cn';
import { ItemStack } from './item-stack.js';
import { pickText, type ChoiceSet } from './sets.js';

/** One set in the list: the items it is on, its name and rule, and every option in reading order. */
export function ChoiceRow({
  set,
  on,
  fresh,
  rule,
  onPick,
}: {
  set: ChoiceSet;
  on: boolean;
  // Just made or brought back: it lights up once.
  fresh: boolean;
  // Variants are always "pick one", so only add-ons say their rule.
  rule: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      id={`set-${set.id}`}
      aria-current={on ? 'true' : undefined}
      onClick={onPick}
      className={cn(
        'flex min-h-20 w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors duration-slow outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-current:bg-primary-soft',
        fresh && !on && 'bg-success-soft/60',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-base font-bold">{set.name}</span>
          {rule ? (
            <span
              className={cn(
                'rounded-md px-1.5 py-0.5 text-xs font-bold',
                set.min > 0 ? 'bg-primary-soft text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              {pickText(set)}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1">
          {set.options.map((o, i) => (
            <span key={o.id} className={cn(o.soldOut && 'line-through')}>
              {i > 0 ? ', ' : null}
              {o.name}
              {o.plus ? <span className="tabular-nums"> +{formatPeso(o.plus)}</span> : null}
            </span>
          ))}
        </span>
      </span>
      {set.items.length > 0 ? (
        <span className="flex shrink-0 flex-col items-end gap-1">
          <ItemStack items={set.items} />
          <span className="sr-only">
            On {set.items.length} {set.items.length === 1 ? 'item' : 'items'}
          </span>
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <CircleDashedIcon aria-hidden="true" className="size-4" />
          Not used
        </span>
      )}
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
