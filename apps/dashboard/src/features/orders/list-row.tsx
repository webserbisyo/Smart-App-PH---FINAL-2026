import type { BoardOrder, ShopKind } from '@smartapp/core';
import {
  formatClock,
  formatManila,
  formatPeso,
  isStillOpenPast,
  manilaDate,
  needsProofCheck,
  ordersWords,
  ticketTime,
} from '@smartapp/core';
import { TimerOffIcon, XCircleIcon } from 'lucide-react';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { cn } from 'cn';
import { CustomerAvatar, OrderMeta, customerTitle } from '@/app/orders/customer-avatar';
import { CustomerChip, ItemPhotos, orderNoLabel } from '@/app/orders/order-card';
import { PayLine } from '@/app/orders/pay-line';
import { StageChip } from '@/app/orders/stage-chip';
import { OrderStepButton, type StepHandlers } from '@/app/orders/step-button';
import { TimeChip } from '@/app/orders/time-chip';
import { isOver, listStatus } from './list-groups.js';
import type { ListStatus } from './search.js';

const L = ordersWords.list;

export interface RowProps extends StepHandlers {
  order: BoardOrder;
  kind: ShopKind;
  now: Date;
  // The order open beside the list.
  active: boolean;
  disabled: boolean;
}

export function StatusChip({ status, kind }: { status: ListStatus; kind: ShopKind }) {
  if (status === 'cancelled') {
    return (
      <Badge variant="destructive-light" size="lg" radius="full" className="gap-1 font-semibold">
        <XCircleIcon aria-hidden="true" />
        {L.cancelled}
      </Badge>
    );
  }
  if (status === 'expired') {
    return (
      <Badge
        variant="outline"
        size="lg"
        radius="full"
        className="gap-1 font-semibold text-muted-foreground"
      >
        <TimerOffIcon aria-hidden="true" />
        {L.expired}
      </Badge>
    );
  }
  return <StageChip stage={status} kind={kind} />;
}

/** One chip per row: late or nearly due wins, because that is what the owner acts on; else the stage. */
function RowChip({ order, kind, now }: Pick<RowProps, 'order' | 'kind' | 'now'>) {
  const time = ticketTime(order, now).kind;
  const stale = isStillOpenPast(order, manilaDate(now));
  if (!stale && (time === 'late' || time === 'soon') && !isOver(order, now)) {
    return <TimeChip order={order} now={now} />;
  }
  return <StatusChip status={listStatus(order, now)} kind={kind} />;
}

/** The time on a row; an order from an earlier day, or due on another one, says its day. */
function rowWhen(order: BoardOrder, now: Date): string {
  return isStillOpenPast(order, manilaDate(now))
    ? `${formatManila(order.dueAt, 'date')}, ${formatClock(order.dueAt)}`
    : formatClock(order.dueAt);
}

/**
 * One order in the List on tablets and laptops (T193, the approved board): who, the type line with the
 * time, photos, the total over how it is paid, one chip, and the next step as a button.
 */
export function OrderRow({
  order,
  kind,
  now,
  active,
  disabled,
  onOpen,
  onAdvance,
  onPayAndComplete,
}: RowProps) {
  // Tomorrow's orders have nothing to start yet; a payment photo can be checked any day.
  const today = manilaDate(now);
  const acts = !isOver(order, now) && (manilaDate(order.dueAt) <= today || needsProofCheck(order));
  return (
    <li
      data-slot="order-row"
      data-active={active || undefined}
      className={cn(
        'relative flex min-h-15 items-center gap-3 px-4 py-2 transition-colors duration-base hover:bg-muted/40',
        active && 'bg-primary-soft hover:bg-primary-soft',
        isOver(order, now) && 'opacity-70',
      )}
    >
      {/* The whole row opens the order; the step button sits on top of it. */}
      <button
        type="button"
        onClick={() => onOpen(order)}
        aria-current={active || undefined}
        aria-label={ordersWords.ticket.open(orderNoLabel(order.orderNo), customerTitle(order))}
        className="absolute inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      />
      <CustomerAvatar
        order={order}
        size="lg"
        withType
        className="pointer-events-none relative size-11"
      />
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          {order.seenAt === null ? (
            <span
              role="img"
              aria-label={ordersWords.ticket.newOrderAria}
              className="size-2 shrink-0 rounded-full bg-primary"
            />
          ) : null}
          <span className="min-w-0 truncate text-sm font-bold">{customerTitle(order)}</span>
          <CustomerChip order={order} short className="hidden @lg:inline-flex" />
        </span>
        <OrderMeta order={order} when={rowWhen(order, now)} />
      </span>
      <span className="pointer-events-none relative hidden shrink-0 @2xl:block">
        <ItemPhotos order={order} />
      </span>
      <span className="pointer-events-none relative flex w-28 shrink-0 flex-col items-end text-right">
        <span className="text-sm font-extrabold tabular-nums">{formatPeso(order.total)}</span>
        <PayLine order={order} className="max-w-full" />
      </span>
      <span className="pointer-events-none relative flex w-25 shrink-0 justify-end">
        <RowChip order={order} kind={kind} now={now} />
      </span>
      {acts ? (
        <span className="relative w-28 shrink-0">
          <OrderStepButton
            order={order}
            kind={kind}
            disabled={disabled}
            icon={false}
            onOpen={onOpen}
            onAdvance={onAdvance}
            onPayAndComplete={onPayAndComplete}
            // On the picked row's blue, the button sits on the card colour so its words stay readable (T198).
            className={cn('w-full px-2', active && 'bg-card')}
          />
        </span>
      ) : null}
    </li>
  );
}

/** One order on a phone: the same facts in one tap target; the steps are on the order's own page. */
export function PhoneOrderRow({
  order,
  kind,
  now,
  onOpen,
}: Pick<RowProps, 'order' | 'kind' | 'now' | 'onOpen'>) {
  const count = order.lines.reduce((n, l) => n + l.qty, order.moreLines);
  const over = isOver(order, now);
  return (
    <li data-slot="order-row">
      <button
        type="button"
        onClick={() => onOpen(order)}
        aria-label={ordersWords.ticket.open(orderNoLabel(order.orderNo), customerTitle(order))}
        className={cn(
          'flex w-full items-start gap-3 px-3 py-3 text-left transition-colors duration-base hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-muted/60',
          // Finished rows step back, so what is left to do stands out (T191).
          over && 'opacity-70',
        )}
      >
        <CustomerAvatar order={order} size="lg" withType className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate text-sm font-bold">{customerTitle(order)}</span>
            <CustomerChip order={order} short />
          </span>
          <OrderMeta order={order} when={rowWhen(order, now)} />
          <span className="mt-1.5 flex min-w-0 items-center gap-2">
            <ItemPhotos order={order} />
            <span className="text-xs whitespace-nowrap text-muted-foreground">
              {L.itemCount(count)}
            </span>
            <PayLine order={order} />
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-base font-extrabold whitespace-nowrap tabular-nums">
            {formatPeso(order.total)}
          </span>
          <RowChip order={order} kind={kind} now={now} />
        </span>
      </button>
    </li>
  );
}
