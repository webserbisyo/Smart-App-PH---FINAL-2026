'use client';

import { useId } from 'react';
import { shopNewsWords, words } from '@smartapp/core';
import { useNewsChoice, useOnline, useSetNewsChoice } from '@smartapp/data';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { notify } from '@smartapp/ui/compositions/notify';

const W = shopNewsWords;

/**
 * Shop news, yes or no, for this phone (decision T106, P5): always unticked until the customer ticks it.
 * Used under Notify me on an order's page (it loads late, so it stays out of first JS, T31). The welcome
 * stamp steps ask on their own tick (T145), so Join no longer asks before the phone can say yes.
 */
export function NewsBox({ slug }: { slug: string }) {
  const id = useId();
  const choice = useNewsChoice(slug);
  const save = useSetNewsChoice(slug);
  const online = useOnline();
  const checked = choice.data?.news ?? false;

  function handleChange(next: boolean) {
    save.mutate(next, {
      onSuccess: () => notify({ title: next ? W.boxOn : W.boxOff, tone: 'success' }),
      onError: () =>
        notify({ title: navigator.onLine ? words.errors.unknown : W.offline, tone: 'error' }),
    });
  }

  return (
    <Field orientation="horizontal" className="items-start gap-3">
      <Checkbox
        id={id}
        checked={checked}
        disabled={choice.isPending || save.isPending || !online}
        onCheckedChange={(next) => handleChange(next)}
        aria-describedby={`${id}-help`}
        className="mt-0.5 size-5 border-muted-foreground"
      />
      <FieldContent>
        <FieldLabel htmlFor={id} className="text-base font-medium">
          {W.box}
        </FieldLabel>
        <FieldDescription id={`${id}-help`}>{W.boxHelp}</FieldDescription>
      </FieldContent>
    </Field>
  );
}
