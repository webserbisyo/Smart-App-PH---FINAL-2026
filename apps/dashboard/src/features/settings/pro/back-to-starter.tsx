import type * as React from 'react';
import { CheckIcon, CircleStopIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  planBackFrom,
  planTimeLeft,
  proWords,
  type Plan,
} from '@smartapp/core';
import { errorCodeOf, useNow, useSetPlanNext } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { useOnlineStatus } from '@/app/use-online-status';
import { dayLabel } from '../status.js';

const W = proWords.back;

/** Going back down, said plainly before anything happens: what stops, what stays, and from which day. */
export function BackToStarter({
  plan,
  price,
  open,
  onOpenChange,
}: {
  plan: Plan;
  price: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const now = useNow() ?? new Date().toISOString();
  const set = useSetPlanNext();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  // The same rule the API uses, so the button names the day it really happens.
  const from = dayLabel(planBackFrom(plan, new Date(now)));
  const until = planTimeLeft(plan, now)?.until;
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={W.title}
      description={W.line(until ? dayLabel(until) : from, formatPeso(price))}
      scroll
    >
      <div className="flex flex-col gap-5">
        <List title={W.stops} stop>
          {W.stopList.map((t) => (
            <Row key={t} text={t} stop />
          ))}
        </List>
        <List title={W.stays}>
          {W.stayList.map((t) => (
            <Row key={t} text={t} />
          ))}
        </List>
        <ResponsiveDialogFooter>
          <div className="grid grid-cols-2 gap-2">
            <AsyncButton
              variant="outline"
              status={action.status}
              busyLabel={W.confirm(from)}
              doneLabel={W.confirm(from)}
              disabled={!online}
              className="h-12 px-2 font-bold"
              onClick={() =>
                void action
                  .run(async () => {
                    const next = await set.mutateAsync({ tier: 'starter' });
                    notify({
                      title: W.planned(next.next ? dayLabel(next.next.from) : from),
                      tone: 'info',
                    });
                    onOpenChange(false);
                  })
                  .catch((err: unknown) =>
                    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                  )
              }
            >
              {W.confirm(from)}
            </AsyncButton>
            <Button className="h-12 text-base font-bold" onClick={() => onOpenChange(false)}>
              {proWords.leaving.keep}
            </Button>
          </div>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}

function List({
  title,
  stop = false,
  children,
}: {
  title: string;
  stop?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3
        className={cn('text-sm font-extrabold', stop ? 'text-warning-text' : 'text-success-text')}
      >
        {title}
      </h3>
      <ul className="flex flex-col gap-2.5">{children}</ul>
    </section>
  );
}

function Row({ text, stop = false }: { text: string; stop?: boolean }) {
  const Icon = stop ? CircleStopIcon : CheckIcon;
  return (
    <li className="flex items-start gap-2.5 text-sm font-medium">
      <Icon
        aria-hidden="true"
        className={cn('mt-0.5 size-4 shrink-0', stop ? 'text-warning-text' : 'text-success-text')}
      />
      {text}
    </li>
  );
}
