import * as React from 'react';
import { CheckIcon, ClockAlertIcon } from 'lucide-react';
import type { BoardOrder } from '@smartapp/core';
import {
  balanceOf,
  formatManila,
  formatPeso,
  manilaDate,
  manilaParts,
  ordersWords,
} from '@smartapp/core';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { dayAsDate } from '@/app/orders/calendar-days';
import { finishPlan } from './list-groups.js';

const W = ordersWords.list.old;

/** "Fri 18" for a day in the recent past. */
function shortDay(day: string): string {
  const noon = dayAsDate(day);
  return `${formatManila(noon, 'day')} ${manilaParts(noon).day}`;
}

/**
 * Orders from earlier days nobody finished (T193): one card above today with how many, from when, and
 * whether money is still to be marked. Look opens the rows; Mark all done finishes them after one check.
 */
export function OldOrders({
  orders,
  open,
  onOpenChange,
  onFinish,
  disabled,
  children,
}: {
  orders: readonly BoardOrder[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFinish: (orders: readonly BoardOrder[]) => Promise<void>;
  disabled: boolean;
  // The rows, shown under the card when it is open.
  children: React.ReactNode;
}) {
  const [asking, setAsking] = React.useState(false);
  const finish = useAsyncAction();
  const days = [...new Set(orders.map((o) => manilaDate(o.dueAt)))].sort().map(shortDay);
  const total = formatPeso(orders.reduce((sum, o) => sum + o.total, 0));
  const unpaid = orders.reduce(
    (sum, o) => (o.paymentStatus === 'paid' ? sum : sum + balanceOf(o).due),
    0,
  );
  const plan = finishPlan(orders);
  return (
    <section
      data-slot="old-orders"
      aria-label={W.title(orders.length, days)}
      className="shrink-0 overflow-hidden rounded-2xl border bg-card shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-3 py-2.5 md:px-4">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive-soft text-destructive-soft-foreground"
        >
          <ClockAlertIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="text-sm font-bold">{W.title(orders.length, days)}</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {unpaid > 0 ? W.toCollect(formatPeso(unpaid), total) : W.allPaid(total)}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button
            type="button"
            variant="outline"
            aria-expanded={open}
            onClick={() => onOpenChange(!open)}
            className="h-11 flex-1 font-semibold sm:flex-none md:h-10"
          >
            {open ? W.hide : W.look}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || plan.ready.length === 0}
            onClick={() => setAsking(true)}
            className="h-11 flex-1 gap-1.5 font-semibold sm:flex-none md:h-10"
          >
            <CheckIcon aria-hidden="true" />
            {W.markAll}
          </Button>
        </div>
      </div>
      {open ? <div className="border-t">{children}</div> : null}

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.confirmTitle(plan.ready.length)}</AlertDialogTitle>
            <AlertDialogDescription>
              {plan.due > 0 ? W.confirmCollect(formatPeso(plan.due)) : W.confirmPaid}
              {plan.skipped.length > 0 ? ` ${W.confirmSkip(plan.skipped.length)}` : ''} {W.noUndo}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{W.keep}</AlertDialogCancel>
            <AsyncButton
              status={finish.status}
              busyLabel={W.saving}
              doneLabel={ordersWords.buttons.completed}
              disabled={disabled}
              onClick={() =>
                finish
                  .run(() => onFinish(plan.ready))
                  .then(() => setAsking(false))
                  .catch(() => undefined)
              }
            >
              {W.markAll}
            </AsyncButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
