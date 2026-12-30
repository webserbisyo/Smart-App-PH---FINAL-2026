import * as React from 'react';
import { CheckIcon } from 'lucide-react';
import {
  askWords,
  errorWords,
  formatPeso,
  formatPhPhone,
  giveLaterWords,
  normalisePhPhone,
} from '@smartapp/core';
import { errorCodeOf, useGiveLater } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { customerTitle } from '../orders/customer-avatar.js';
import { useOnlineStatus } from '../use-online-status.js';
import type { MoneyAsk } from './money-look.js';

const W = giveLaterWords;
const PHONE_MAX = 20;

/**
 * Nobody could say yes (T230): the shop keeps the customer's number, so no cash leaves and nobody is left
 * standing. An answer that came in the meantime wins, and its screen shows instead.
 */
export function GiveLaterForm({
  ask,
  phone,
  onPromised,
  onBack,
}: {
  ask: MoneyAsk;
  // The number on the order, to start from.
  phone: string | null;
  onPromised: () => void;
  onBack: () => void;
}) {
  const later = useGiveLater();
  const online = useOnlineStatus();
  const id = React.useId();
  const [value, setValue] = React.useState(phone ? formatPhPhone(phone) : '');
  const ok = normalisePhPhone(value).ok;
  const amount = formatPeso(ask.amount);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok || later.isPending) return;
        later
          .mutateAsync({ id: ask.id, sendTo: value })
          .then((after) => {
            if (after.status !== 'promised') {
              onBack();
              return;
            }
            notify({ title: W.promised(amount), tone: 'success' });
            onPromised();
          })
          .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
      }}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="text-base font-bold text-muted-foreground">
          {W.to(customerTitle(ask.order))}
        </p>
        <p className="text-5xl leading-tight font-extrabold tabular-nums">{amount}</p>
        {ask.cause === 'cancelled' ? (
          <p className="text-sm text-muted-foreground">{W.cancelToo}</p>
        ) : null}
      </div>
      <Field>
        <FieldLabel htmlFor={id}>{W.number}</FieldLabel>
        <Input
          id={id}
          value={value}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder={W.placeholder}
          maxLength={PHONE_MAX}
          className="h-12 text-lg font-bold tabular-nums"
          onChange={(e) => setValue(e.target.value)}
        />
        <FieldDescription>{W.readBack}</FieldDescription>
      </Field>
      <p className="flex flex-col rounded-2xl bg-muted/60 p-3.5">
        <span className="text-xs text-muted-foreground">{askWords.youCanSay}</span>
        <span className="text-sm font-bold">{W.say(amount)}</span>
      </p>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          className="h-12 w-full gap-2 text-base font-bold tabular-nums"
          disabled={!ok || !online || later.isPending}
        >
          <CheckIcon aria-hidden="true" />
          {ok ? W.promise(amount) : W.typeNumber}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="mt-1 h-11 w-full text-muted-foreground"
          onClick={onBack}
        >
          {askWords.back}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}
