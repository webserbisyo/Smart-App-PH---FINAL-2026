import type * as React from 'react';
import { newOrderWords, type OrderType } from '@smartapp/core';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Textarea } from '@smartapp/ui/components/textarea';
import { cn } from 'cn';
import type { Draft } from './draft.js';
import { TypeTiles } from './type-tiles.js';

const W = newOrderWords;

/**
 * The Cart step (T185): how the order goes (which decides the last step), the items with their counts,
 * who it is for (optional for a walk-in, needed for pickup and delivery) and a note. The lines and the
 * customer fields come from the composer, which owns their state.
 */
export function CartStep({
  draft,
  onChange,
  onType,
  types,
  lines,
  linesLabel,
  customer,
  customerNeeded,
  linesAction,
  headingRef,
  offline = false,
  className,
}: {
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onType: (type: OrderType) => void;
  types: readonly OrderType[];
  lines: React.ReactNode;
  // "3 items" next to the Cart heading.
  linesLabel: string;
  customer: React.ReactNode;
  customerNeeded: boolean;
  // Beside the Cart heading: Add items on a phone (back to the grid), Clear all on a laptop.
  linesAction?: React.ReactNode;
  headingRef?: React.Ref<HTMLHeadingElement> | undefined;
  // Offline only walk-in can be picked.
  offline?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <div className={cn('flex flex-col gap-6', className)}>
      <section className="flex flex-col gap-2" aria-labelledby="new-order-how">
        <h2
          id="new-order-how"
          ref={headingRef}
          tabIndex={-1}
          className="text-base font-bold outline-none"
        >
          {W.cart.how}
        </h2>
        <TypeTiles types={types} value={draft.type} onChange={onType} offline={offline} />
        <p className="text-sm text-muted-foreground">{W.cart.hint[draft.type]}</p>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="new-order-lines">
        <div className="flex items-center gap-2">
          <h2 id="new-order-lines" className="flex-1 text-base font-bold">
            {W.steps.cart}
            <span className="font-medium text-muted-foreground tabular-nums"> · {linesLabel}</span>
          </h2>
          {linesAction}
        </div>
        {lines}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="new-order-customer">
        <div className="flex items-center gap-2">
          <h2 id="new-order-customer" className="text-base font-bold">
            {W.customer.title}
          </h2>
          <Badge variant={customerNeeded ? 'warning-light' : 'secondary'} size="sm">
            {customerNeeded ? W.cart.needed(W.how[draft.type]) : W.cart.optional}
          </Badge>
        </div>
        {customer}
      </section>

      <Field>
        <FieldLabel htmlFor="new-order-note">{W.note}</FieldLabel>
        <Textarea
          id="new-order-note"
          value={draft.note}
          maxLength={300}
          rows={2}
          placeholder={W.notePlaceholder}
          onChange={(e) => onChange({ note: e.target.value })}
          className="text-base md:text-sm"
        />
      </Field>
    </div>
  );
}
