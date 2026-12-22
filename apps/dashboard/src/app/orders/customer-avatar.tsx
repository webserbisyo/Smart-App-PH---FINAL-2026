import { orderChangeWords, ordersWords, type BoardOrder } from '@smartapp/core';
import { AvatarBadge } from '@smartapp/ui/components/avatar';
import { cn } from 'cn';
import { CustomerFace } from '../owner-avatar.js';
import { orderNoLabel } from './order-ticket-label.js';
import { ORDER_TYPE_ICON } from './order-type-icons.js';
import { TYPE_LOOK } from './type-look.js';

type NamedOrder = Pick<BoardOrder, 'customerName' | 'type'>;
type FaceOrder = NamedOrder & Pick<BoardOrder, 'customerAvatar' | 'orderNo'>;

function isUnnamed(order: NamedOrder): boolean {
  const name = order.customerName.trim();
  return name === '' || name === orderChangeWords.walkIn;
}

/** The name on a card (T191): a walk-in nobody named reads "Walk-in guest". */
export function customerTitle(order: NamedOrder): string {
  if (!isUnnamed(order)) return order.customerName;
  return order.type === 'walk_in' ? ordersWords.ticket.walkInGuest : ordersWords.ticket.guest;
}

export interface CustomerAvatarProps {
  order: FaceOrder;
  size?: 'sm' | 'default' | 'lg';
  // The order type's icon in its colour, on the corner of the face.
  withType?: boolean;
  className?: string | undefined;
}

/**
 * Who ordered (T191): their picture, or the first letter of their name on their own soft colour; a guest
 * with no name shows A, coloured by the order number, so two in a row don't look the same.
 */
export function CustomerAvatar({
  order,
  size = 'default',
  withType = false,
  className,
}: CustomerAvatarProps) {
  const unnamed = isUnnamed(order);
  const TypeIcon = ORDER_TYPE_ICON[order.type];
  return (
    <CustomerFace
      avatar={order.customerAvatar}
      name={unnamed ? ordersWords.ticket.guestLetter : order.customerName}
      seed={unnamed ? orderNoLabel(order.orderNo) : undefined}
      size={size}
      className={className}
      badge={
        withType ? (
          <AvatarBadge
            aria-hidden="true"
            className={cn(
              '-right-1 -bottom-1 ring-card',
              size === 'lg' ? 'size-5! *:size-3!' : 'size-4! *:size-2.5!',
              TYPE_LOOK[order.type].badge,
            )}
          >
            <TypeIcon strokeWidth={2.5} />
          </AvatarBadge>
        ) : undefined
      }
    />
  );
}

/** "Pickup · #025" or "Pickup · #025 · 10:30 AM" in the type's colour, under the name (T191). */
export function OrderMeta({
  order,
  when,
  className,
}: {
  order: Pick<BoardOrder, 'type' | 'orderNo'>;
  when?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        'min-w-0 truncate text-xs font-semibold tabular-nums',
        TYPE_LOOK[order.type].text,
        className,
      )}
    >
      {ordersWords.ticket.meta(ordersWords.types[order.type], orderNoLabel(order.orderNo), when)}
    </span>
  );
}
