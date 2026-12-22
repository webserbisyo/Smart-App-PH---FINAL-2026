import { ORDER_TYPES, ordersWords } from '@smartapp/core';
import { cn } from 'cn';
import { ORDER_TYPE_ICON } from './order-type-icons.js';
import { TYPE_LOOK } from './type-look.js';

/** The colour key above the calendar (T191): Walk-in, Pickup and Delivery, each with its icon. */
export function TypeLegend({ className }: { className?: string | undefined }) {
  return (
    <div
      role="note"
      aria-label={ordersWords.bookings.typeLegend}
      className={cn('flex flex-wrap items-center gap-1.5', className)}
    >
      {ORDER_TYPES.map((type) => {
        const Icon = ORDER_TYPE_ICON[type];
        return (
          <span
            key={type}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-semibold',
              TYPE_LOOK[type].soft,
            )}
          >
            <Icon aria-hidden="true" className="size-3" />
            {ordersWords.types[type]}
          </span>
        );
      })}
    </div>
  );
}
