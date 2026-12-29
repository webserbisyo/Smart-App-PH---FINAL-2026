import { formatPeso, giveBackWords, type BoardOrder } from '@smartapp/core';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';

/** Whose money it is: the same face, order type and number as on the board, and what they paid. */
export function OrderHead({ order }: { order: BoardOrder }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
      <CustomerAvatar order={order} size="lg" withType />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-bold">{customerTitle(order)}</span>
        <OrderMeta order={order} />
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <PayMethodIcon method={order.paymentMethod} />
          {giveBackWords.paid}
        </span>
        <span className="text-base font-extrabold tabular-nums">
          {formatPeso(order.paidAmount)}
        </span>
      </span>
    </div>
  );
}
