import type { BoardOrder, OrderStatus, ShopKind } from '@smartapp/core';
import {
  awaitsTransfer,
  balanceOf,
  canAdvance,
  formatPeso,
  isPartPaid,
  isPayLater,
  needsProofCheck,
  nextStatus,
  ordersWords,
  statusStage,
} from '@smartapp/core';
import { HandCoinsIcon } from 'lucide-react';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { cn } from 'cn';
import { useCan } from '../me.js';
import { StageIcon } from './stage-icon.js';
import { stepLabels } from './step-labels.js';

/**
 * What an order's one button does: move a step, take the cash and finish, collect what is left of a part
 * paid order (T195), or open the payment check.
 */
export type CardAction =
  | { kind: 'advance'; to: OrderStatus }
  | { kind: 'pay_and_complete' }
  | { kind: 'collect'; due: number }
  | { kind: 'check_payment' }
  | { kind: 'none' };

export function cardAction(order: BoardOrder): CardAction {
  if (order.status === 'placed' && awaitsTransfer(order)) return { kind: 'check_payment' };
  const next = nextStatus(order);
  if (!next) return { kind: 'none' };
  const check = canAdvance(order, next);
  if (check.ok) return { kind: 'advance', to: next };
  if (next === 'completed' && isPartPaid(order)) {
    return { kind: 'collect', due: balanceOf(order).due };
  }
  if (next === 'completed' && isPayLater(order.paymentMethod)) return { kind: 'pay_and_complete' };
  return { kind: 'none' };
}

export interface StepHandlers {
  onOpen: (order: BoardOrder) => void;
  onAdvance: (order: BoardOrder, to: OrderStatus) => Promise<void>;
  onPayAndComplete: (order: BoardOrder) => Promise<void>;
}

/**
 * The one button of an order on a Board card, a List row and Home (T193), in two colours only (T198): blue
 * moves the order along, amber is money that needs the owner: Check photo, or Collect ₱1,348 (both open the
 * order). A plain grey See order while the customer has not paid yet.
 */
export function OrderStepButton({
  order,
  kind,
  disabled = false,
  icon = true,
  className,
  onOpen,
  onAdvance,
  onPayAndComplete,
}: StepHandlers & {
  order: BoardOrder;
  kind: ShopKind;
  disabled?: boolean | undefined;
  // List rows are words only, so six different steps line up in one column.
  icon?: boolean;
  className?: string | undefined;
}) {
  const action = cardAction(order);
  const step = useAsyncAction();
  const mayCheck = useCan('payments:check');
  if (action.kind === 'none') return null;

  if (action.kind === 'check_payment') {
    const photo = needsProofCheck(order);
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => onOpen(order)}
        className={cn(
          'h-11 gap-1.5 font-semibold',
          photo &&
            'border-warning/60 bg-transparent text-warning-text hover:bg-warning-soft hover:text-warning-text dark:border-warning/60 dark:bg-transparent',
          className,
        )}
      >
        {photo
          ? mayCheck
            ? ordersWords.buttons.checkPhoto
            : ordersWords.buttons.seePhoto
          : ordersWords.buttons.seeOrder}
      </Button>
    );
  }

  // Opens the order on its Record payment sheet: the rest can come any way, so nothing is saved here.
  if (action.kind === 'collect') {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => onOpen(order)}
        className={cn(
          'h-11 gap-1.5 border-warning/60 bg-transparent font-semibold text-warning-text tabular-nums hover:bg-warning-soft hover:text-warning-text dark:border-warning/60 dark:bg-transparent',
          className,
        )}
      >
        {icon ? <HandCoinsIcon aria-hidden="true" /> : null}
        {ordersWords.detail.record.collect(formatPeso(action.due))}
      </Button>
    );
  }

  const to = action.kind === 'advance' ? action.to : 'completed';
  const stage = statusStage(to) ?? 'done';
  const labels =
    action.kind === 'advance'
      ? stepLabels(to, order.type, kind)
      : {
          idle: ordersWords.buttons.paidAndDone,
          busy: ordersWords.buttons.completing,
          done: ordersWords.buttons.completed,
        };
  return (
    <AsyncButton
      type="button"
      variant="secondary"
      status={step.status}
      busyLabel={labels.busy}
      doneLabel={labels.done}
      disabled={disabled}
      onClick={() => {
        step
          .run(() =>
            action.kind === 'advance' ? onAdvance(order, action.to) : onPayAndComplete(order),
          )
          .catch(() => undefined);
      }}
      className={cn(
        'h-11 gap-1.5 border border-primary/40 bg-primary/15 font-semibold text-primary hover:bg-primary/25',
        className,
      )}
    >
      {icon ? <StageIcon stage={stage} kind={kind} /> : null}
      {labels.idle}
    </AsyncButton>
  );
}
