import { CheckIcon, MessageSquareTextIcon } from 'lucide-react';
import {
  formatClock,
  nextStatus,
  ordersWords,
  statusStage,
  ticketTime,
  type BoardOrder,
  type OrderStatus,
  type ShopKind,
} from '@smartapp/core';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { cn } from 'cn';
import { CustomerAvatar, customerTitle } from '@/app/orders/customer-avatar';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { StageIcon } from '@/app/orders/stage-icon';
import { stepLabels } from '@/app/orders/step-labels';
import { TimeChip } from '@/app/orders/time-chip';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { ItemPic } from '@/app/pro/photo';

export function lineKey(order: BoardOrder, index: number): string {
  return `${order.id}:${index}`;
}

/**
 * One order on the kitchen wall: read from two metres away. The top bar turns amber, then red, as its time
 * runs out. Tap a line when it is done; the last tap makes the button ready.
 */
export function KitchenTicket({
  order,
  kind,
  now,
  done,
  onLine,
  onStep,
}: {
  order: BoardOrder;
  kind: ShopKind;
  now: Date;
  done: ReadonlySet<string>;
  onLine: (key: string) => void;
  onStep: (order: BoardOrder, to: OrderStatus) => Promise<void>;
}) {
  const step = useAsyncAction();
  const time = ticketTime(order, now).kind;
  const to = nextStatus(order);
  const labels = to ? stepLabels(to, order.type, kind) : null;
  const all = order.lines.every((_, i) => done.has(lineKey(order, i)));
  const cooking = order.status === 'preparing';
  return (
    <article
      aria-label={`${orderNoLabel(order.orderNo)}, ${customerTitle(order)}`}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs',
        time === 'late' && 'border-destructive',
        time === 'soon' && 'border-warning',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'h-1.5 w-full',
          time === 'late' ? 'bg-destructive' : time === 'soon' ? 'bg-warning' : 'bg-stage-new',
          time !== 'late' && time !== 'soon' && cooking && 'bg-stage-preparing',
        )}
      />
      <header className="flex items-center gap-3 border-b px-3.5 py-3">
        <CustomerAvatar order={order} size="lg" withType />
        <div className="min-w-0 flex-1">
          <p className="text-2xl leading-none font-extrabold tabular-nums">
            {orderNoLabel(order.orderNo)}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            <span className={cn('font-bold', TYPE_LOOK[order.type].text)}>
              {ordersWords.types[order.type]}
            </span>{' '}
            · {customerTitle(order)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <TimeChip order={order} now={now} beside />
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatClock(order.dueAt)}
          </span>
        </div>
      </header>
      <ul className="flex flex-1 flex-col divide-y">
        {order.lines.map((l, i) => {
          const key = lineKey(order, i);
          const ok = done.has(key);
          const extras = [l.variantLabel, ...l.optionLabels].filter(Boolean).join(', ');
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={ok}
                onClick={() => onLine(key)}
                className={cn(
                  'flex min-h-18 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  ok && 'bg-success-soft/50',
                )}
              >
                <span className="relative shrink-0">
                  <ItemPic
                    name={l.name}
                    photo={l.photo}
                    width={128}
                    className={cn('size-14', ok && 'opacity-40')}
                  />
                  {ok ? (
                    <span
                      aria-hidden="true"
                      className="motion-safe:animate-in motion-safe:zoom-in-50 absolute inset-0 m-auto flex size-9 items-center justify-center rounded-full bg-success text-success-foreground"
                    >
                      <CheckIcon className="size-5" strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span className={cn('flex min-w-0 flex-1 flex-col', ok && 'opacity-50')}>
                  <span className={cn('text-lg leading-tight font-bold', ok && 'line-through')}>
                    <span className="font-extrabold tabular-nums">{l.qty}×</span> {l.name}
                  </span>
                  {extras ? <span className="text-sm text-muted-foreground">{extras}</span> : null}
                  {l.note ? (
                    <span className="text-sm font-bold text-warning-text">“{l.note}”</span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
        {order.moreLines > 0 ? (
          <li className="px-3.5 py-2.5 text-sm font-semibold text-muted-foreground">
            and {order.moreLines} more
          </li>
        ) : null}
      </ul>
      {order.note ? (
        <p className="flex items-start gap-2 bg-warning-soft px-3.5 py-2.5 text-sm font-bold text-warning-text">
          <MessageSquareTextIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {order.note}
        </p>
      ) : null}
      {to && labels ? (
        <div className="border-t p-2.5">
          <AsyncButton
            status={step.status}
            busyLabel={labels.busy}
            doneLabel={labels.done}
            variant={cooking && !all ? 'secondary' : 'default'}
            onClick={() => step.run(() => onStep(order, to)).catch(() => undefined)}
            className="h-14 w-full gap-2 text-lg font-extrabold"
          >
            <StageIcon stage={statusStage(to) ?? 'done'} kind={kind} />
            {labels.idle}
          </AsyncButton>
        </div>
      ) : null}
    </article>
  );
}
