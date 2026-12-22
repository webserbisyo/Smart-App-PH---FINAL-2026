import * as React from 'react';
import {
  LockIcon,
  MessageSquareTextIcon,
  ShieldAlertIcon,
  StampIcon,
  WalletIcon,
} from 'lucide-react';
import type { BoardOrder, OrderStatus, ShopKind } from '@smartapp/core';
import {
  awaitsTransfer,
  balanceOf,
  formatPeso,
  ordersWords,
  payCountdown,
  statusStage,
  words,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { cn } from 'cn';
import { orderNoLabel } from './order-ticket-label.js';
import { LinePhoto, PhotoStack } from './item-photo.js';
import { STAGE_LOOK } from './stage.js';
import { OrderStepButton, cardAction } from './step-button.js';
import { TimeChip } from './time-chip.js';
import { CustomerAvatar, OrderMeta, customerTitle } from './customer-avatar.js';

export { orderNoLabel };

const LINE_CAP = 3;

/** The payment chip: method + state, icon + word + colour. */
export type PaymentChipOrder = Pick<
  BoardOrder,
  'status' | 'paymentStatus' | 'paymentMethod' | 'expiresAt' | 'paidAmount'
> &
  Partial<Pick<BoardOrder, 'total'>>;

// Long payment words shrink with an ellipsis instead of pushing out of a narrow card.
const CHIP_FIT = 'max-w-full min-w-0';

export function PaymentChip({
  order,
  now,
  short = false,
}: {
  order: PaymentChipOrder;
  now: Date;
  // Phones: "To verify" without the way to pay, where the name needs the room (Day view, T196).
  short?: boolean;
}) {
  const method = words.shop.paymentMethod[order.paymentMethod];
  // A part payment (a deposit, T111): what is still to collect, in yellow so it gets noticed (T113).
  const due =
    order.paymentStatus === 'unpaid' && order.total !== undefined && order.paidAmount > 0
      ? balanceOf({ total: order.total, paidAmount: order.paidAmount }).due
      : 0;
  if (order.paymentStatus === 'paid') {
    return (
      <Badge
        variant="success-light"
        size="lg"
        radius="full"
        className={cn(CHIP_FIT, 'font-semibold')}
      >
        <span className="truncate">
          {method} · {words.shop.paymentStatus.paid}
        </span>
      </Badge>
    );
  }
  if (order.paymentStatus === 'pending') {
    return (
      <Badge
        variant="warning-light"
        size="lg"
        radius="full"
        className={cn(CHIP_FIT, 'gap-1 font-semibold')}
      >
        <ShieldAlertIcon aria-hidden="true" />
        <span className="truncate">
          <span className={cn(short && 'hidden md:inline')}>{method} · </span>
          {words.shop.paymentStatus.pending}
        </span>
      </Badge>
    );
  }
  if (order.paymentStatus === 'refunded') {
    return (
      <Badge variant="outline" size="lg" radius="full" className="text-muted-foreground">
        {words.shop.paymentStatus.refunded}
      </Badge>
    );
  }
  if (due > 0) {
    return (
      <Badge
        variant="warning-light"
        size="lg"
        radius="full"
        className={cn(CHIP_FIT, 'gap-1 font-semibold tabular-nums')}
      >
        <WalletIcon aria-hidden="true" />
        <span className="truncate">{ordersWords.ticket.balanceLeft(formatPeso(due))}</span>
      </Badge>
    );
  }
  // The countdown only while the order can still be paid; an expired or cancelled transfer just says Unpaid.
  if (awaitsTransfer(order) && order.status !== 'placed') {
    return (
      <Badge
        variant="outline"
        size="lg"
        radius="full"
        className={cn(CHIP_FIT, 'text-muted-foreground')}
      >
        <span className="truncate">
          {method} · {words.shop.paymentStatus.unpaid}
        </span>
      </Badge>
    );
  }
  if (awaitsTransfer(order) && order.expiresAt) {
    const left = payCountdown(order.expiresAt, now);
    return (
      <Badge
        variant="outline"
        size="lg"
        radius="full"
        className={cn(CHIP_FIT, 'font-semibold text-muted-foreground tabular-nums')}
      >
        <span className="truncate">
          {method} · {ordersWords.detail.payWindow(left.label)}
        </span>
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      size="lg"
      radius="full"
      className={cn(CHIP_FIT, 'text-muted-foreground')}
    >
      <span className="truncate">
        {ordersWords.detail.payLater(ordersWords.ticket.methodShort[order.paymentMethod])}
      </span>
    </Badge>
  );
}

/** Up to 3 item photos of an order, then "+N". */
export function ItemPhotos({ order, size = 'sm' }: { order: BoardOrder; size?: 'sm' | 'default' }) {
  return (
    <PhotoStack
      lines={order.lines}
      label={ordersWords.ticket.photosAria(order.lines.length + order.moreLines)}
      size={size}
    />
  );
}

/** Member with stamps (mint) or First order (blue); nothing for a returning guest. */
export function CustomerChip({
  order,
  short = false,
  className,
}: {
  order: Pick<BoardOrder, 'memberStamps' | 'isFirstOrder'>;
  // A stamp instead of the word Member, where the name needs the room (List rows, T193).
  short?: boolean;
  className?: string | undefined;
}) {
  if (order.memberStamps) {
    const { have, goal } = order.memberStamps;
    return (
      <Badge
        variant="secondary"
        size="lg"
        radius="full"
        className={cn(
          'shrink-0 bg-member-soft font-semibold text-member-soft-foreground tabular-nums',
          className,
        )}
        aria-label={ordersWords.ticket.memberAria(have, goal)}
      >
        {short ? <StampIcon aria-hidden="true" /> : ordersWords.ticket.member}{' '}
        {ordersWords.ticket.memberStamps(have, goal)}
      </Badge>
    );
  }
  if (order.isFirstOrder) {
    return (
      <Badge
        variant="info-light"
        size="lg"
        radius="full"
        className={cn('shrink-0 font-semibold', className)}
      >
        {ordersWords.ticket.firstOrder}
      </Badge>
    );
  }
  return null;
}

export interface OrderCardProps {
  order: BoardOrder;
  now: Date;
  kind: ShopKind;
  onOpen: (order: BoardOrder) => void;
  onAdvance: (order: BoardOrder, to: OrderStatus) => Promise<void>;
  onPayAndComplete: (order: BoardOrder) => Promise<void>;
  disabled?: boolean | undefined;
  // A new order that just arrived: a soft ring for 2 seconds (D12).
  fresh?: boolean | undefined;
  className?: string | undefined;
}

function OrderCardView({
  order,
  now,
  kind,
  onOpen,
  onAdvance,
  onPayAndComplete,
  disabled = false,
  fresh = false,
  className,
}: OrderCardProps) {
  const action = cardAction(order);
  const visibleLines = order.lines.slice(0, LINE_CAP);
  const more = order.lines.length - visibleLines.length + order.moreLines;
  const locked = action.kind === 'check_payment';
  const stage = statusStage(order.status) ?? 'new';
  const no = orderNoLabel(order.orderNo);

  return (
    <div
      data-slot="order-card"
      data-order-id={order.id}
      data-stage={stage}
      className={cn(
        'group/order @container relative flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs transition-shadow duration-base hover:shadow-md',
        fresh && cn('ring-2 ring-offset-2 ring-offset-background', STAGE_LOOK.new.ring),
        className,
      )}
    >
      {/* The whole card opens the order; the step button sits on top of it. */}
      <button
        type="button"
        onClick={() => onOpen(order)}
        aria-label={ordersWords.ticket.open(no, customerTitle(order))}
        className="absolute inset-0 z-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      />

      {/* Who and how (T191): the face with its type badge, the name, the type line and the time, on a
          band of its own so the items below read as a second part. */}
      <div className="pointer-events-none relative z-10 flex flex-col gap-2 border-b bg-muted px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <CustomerAvatar order={order} size="lg" withType className="size-11 md:size-10" />
          <div className="flex min-w-0 flex-1 basis-28 flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-sm font-bold">{customerTitle(order)}</span>
              <CustomerChip order={order} className="hidden @2xs:inline-flex" />
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              {order.seenAt === null ? (
                <span
                  className="size-2 shrink-0 rounded-full bg-primary"
                  role="img"
                  aria-label={ordersWords.ticket.newOrderAria}
                />
              ) : null}
              <OrderMeta order={order} />
              {locked ? (
                <LockIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  role="img"
                  aria-label={ordersWords.ticket.lockedAria}
                />
              ) : null}
            </div>
          </div>
          <TimeChip order={order} now={now} className="ml-auto hidden shrink-0 @2xs:inline-flex" />
        </div>
        {/* A narrow laptop column: the chips take a row of their own, so the name keeps its room. */}
        <div className="flex flex-wrap items-center gap-1.5 empty:hidden @2xs:hidden">
          <TimeChip order={order} now={now} />
          <CustomerChip order={order} />
        </div>
      </div>

      <div className="pointer-events-none relative z-10 flex flex-col gap-2.5 p-3">
        {/* Lines */}
        <ul className="space-y-2 text-sm">
          {visibleLines.map((line, index) => (
            <li key={index} className="flex min-w-0 items-center gap-2">
              <LinePhoto line={line} className="size-9 rounded-lg after:rounded-lg md:size-7" />
              <span className="shrink-0 font-bold text-muted-foreground tabular-nums">
                {line.qty}×
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{line.name}</span>
                {line.variantLabel || line.optionLabels.length > 0 ? (
                  <span className="block truncate text-xs text-muted-foreground">
                    {[line.variantLabel, ...line.optionLabels].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
          {more > 0 ? (
            <li className="pl-11 text-xs font-medium text-muted-foreground md:pl-9">
              {ordersWords.ticket.moreLines(more)}
            </li>
          ) : null}
        </ul>

        {order.note ? (
          <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft px-2 py-1.5 text-xs text-warning-soft-foreground">
            <MessageSquareTextIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span className="line-clamp-2 break-words">{order.note}</span>
          </p>
        ) : null}

        {/* Payment, total (each line shows its own photo above, so no stack here, T113) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <PaymentChip order={order} now={now} />
          <span className="ml-auto shrink-0 text-lg font-extrabold whitespace-nowrap tabular-nums">
            {formatPeso(order.total)}
          </span>
        </div>
      </div>

      {action.kind === 'none' ? null : (
        <div className="relative z-10 px-3 pb-3">
          <OrderStepButton
            order={order}
            kind={kind}
            disabled={disabled}
            onOpen={onOpen}
            onAdvance={onAdvance}
            onPayAndComplete={onPayAndComplete}
            className="w-full"
          />
        </div>
      )}
    </div>
  );
}

export const OrderCard = React.memo(OrderCardView);
