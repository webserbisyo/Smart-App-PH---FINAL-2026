import * as React from 'react';
import { CheckIcon, SendIcon, SmartphoneIcon, XIcon } from 'lucide-react';
import { formatPeso, formatPhPhone, normalisePhPhone } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialogFooter } from '@smartapp/ui/compositions/responsive-dialog';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';
import { usePro, type AboutOrder } from './store.js';
import { whenText } from './time.js';
import { findPerson, useMe, usePeople } from './use-pro.js';

/** The cashier's side: nobody could say yes, so the shop keeps the number and nobody leaves empty-handed. */
export function GiveLaterForm({
  order,
  amount,
  phone,
  onSave,
}: {
  order: AboutOrder;
  amount: number;
  phone: string | null;
  onSave: (phone: string) => void;
}) {
  const [value, setValue] = React.useState(phone ? formatPhPhone(phone) : '');
  const ok = normalisePhPhone(value).ok;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSave(value);
      }}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="text-base font-bold text-muted-foreground">
          Send later to {customerTitle(order)}
        </p>
        <p className="text-5xl leading-tight font-extrabold tabular-nums">{formatPeso(amount)}</p>
      </div>
      <Field>
        <FieldLabel htmlFor="later-phone">Their GCash or Maya number</FieldLabel>
        <Input
          id="later-phone"
          value={value}
          inputMode="tel"
          autoComplete="off"
          placeholder="0917 123 4567"
          className="h-12 text-lg font-bold tabular-nums"
          onChange={(e) => setValue(e.target.value.slice(0, 20))}
        />
        <FieldDescription>Read it back to them, so it goes to the right person.</FieldDescription>
      </Field>
      <p className="rounded-2xl bg-muted/60 p-3.5 text-sm">
        <span className="text-xs text-muted-foreground">You can say</span>
        <br />
        <span className="font-bold">
          “The owner sends {formatPeso(amount)} to your number today. Your order page shows it.”
        </span>
      </p>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          className="h-12 w-full gap-2 text-base font-bold tabular-nums"
          disabled={!ok}
        >
          <CheckIcon aria-hidden="true" />
          {ok ? `Promise ${formatPeso(amount)} for later` : 'Type their number'}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

/** The owner's side: money promised while nobody could answer. It stays here until it is sent or refused. */
export function GiveLaterList({ now }: { now: number }) {
  const people = usePeople();
  const me = useMe();
  const laters = usePro((s) => s.laters).filter((l) => l.state === 'waiting');
  const settle = usePro((s) => s.settleLater);
  if (laters.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {laters.map((l) => (
        <li key={l.id} className="flex flex-col gap-3 rounded-2xl border border-warning/50 p-3.5">
          <div className="flex items-center gap-3">
            <CustomerAvatar order={l.order} withType />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">
                Send {customerTitle(l.order)} their money
              </span>
              <OrderMeta order={l.order} />
            </span>
            <span className="text-2xl font-extrabold tabular-nums">{formatPeso(l.amount)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-muted/60 px-3 py-2 text-sm">
            <SmartphoneIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="font-bold tabular-nums">{l.phone}</span>
            <CopyButton value={l.phone} label="Copy number" />
            <span className="ml-auto text-xs text-muted-foreground">
              {l.what} · {l.why} · {findPerson(people, l.by).first}, {whenText(l.at, now)}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            <Button
              variant="outline"
              className="col-span-2 h-11 gap-1.5 font-bold"
              onClick={() => {
                settle(l.id, false, me.person.id);
                notify({ title: 'Marked as not sent', tone: 'info' });
              }}
            >
              <XIcon aria-hidden="true" />
              Not this one
            </Button>
            <Button
              className="col-span-3 h-11 gap-1.5 font-bold"
              onClick={() => {
                settle(l.id, true, me.person.id);
                notify({ title: `${formatPeso(l.amount)} sent`, tone: 'success' });
              }}
            >
              <SendIcon aria-hidden="true" />I sent it
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
