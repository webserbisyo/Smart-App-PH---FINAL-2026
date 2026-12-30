'use client';

import { formatPeso, words, type Storefront } from '@smartapp/core';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { RadioGroup, RadioGroupItem } from '@smartapp/ui/components/radio-group';
import { cn } from 'cn';

/**
 * The delivery areas as compact cards with their fee and time (pattern c-radio-group-8): the storefront's
 * How and where sheet and the dashboard's Settings › Delivery preview (T229).
 */
export function AreaChoice({
  zones,
  value,
  onValueChange,
  idPrefix = 'zone',
  className,
}: {
  zones: Storefront['delivery']['zones'];
  value: string | null;
  onValueChange: (id: string) => void;
  // Two pickers on one page need their own ids.
  idPrefix?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange(next);
      }}
      className={cn('grid gap-2', className)}
    >
      {zones.map((zone) => {
        const id = `${idPrefix}-${zone.id}`;
        return (
          <FieldLabel key={zone.id} htmlFor={id} className="rounded-2xl">
            <Field orientation="horizontal" className="min-h-14 items-start gap-2.5">
              <RadioGroupItem value={zone.id} id={id} />
              <FieldContent className="min-w-0">
                <FieldTitle className="w-full">
                  <span className="min-w-0 flex-1 truncate">{zone.name}</span>
                  <span className="shrink-0 whitespace-nowrap tabular">
                    {zone.fee === 0 ? words.shop.free : formatPeso(zone.fee)}
                  </span>
                </FieldTitle>
                <FieldDescription>{zone.etaText}</FieldDescription>
              </FieldContent>
            </Field>
          </FieldLabel>
        );
      })}
    </RadioGroup>
  );
}
