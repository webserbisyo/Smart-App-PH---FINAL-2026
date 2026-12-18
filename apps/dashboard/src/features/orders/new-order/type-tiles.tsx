import { newOrderWords, type OrderType, type Storefront } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { cn } from 'cn';
import { ORDER_TYPE_ICON as TYPE_ICON } from '@/app/orders/order-type-icons';
import type { Draft } from './draft.js';

const W = newOrderWords;
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-primary';

/** The order types the owner can pick: walk-in always, then the shop's pickup and delivery. */
export function ownerTypes(storefront: Storefront): OrderType[] {
  return (['walk_in', 'pickup', 'delivery'] as const).filter(
    (t) => t === 'walk_in' || storefront.orderTypes.includes(t),
  );
}

/**
 * What changes with the order type (T111): a walk-in has no time, handed over is for walk-ins only,
 * cash becomes cash on delivery and back, and a walk-in is usually paid now while an order for later
 * usually is not.
 */
export function typePatch(draft: Draft, picked: OrderType): Partial<Draft> {
  return {
    type: picked,
    scheduledAt: picked === 'walk_in' ? null : draft.scheduledAt,
    later: picked === 'walk_in' ? false : draft.later,
    handedOver: picked === 'walk_in' && draft.handedOver,
    paidKind:
      picked === 'walk_in' && draft.type !== 'walk_in'
        ? 'paid'
        : picked !== 'walk_in' && draft.type === 'walk_in' && draft.paidKind === 'paid'
          ? 'unpaid'
          : draft.paidKind,
    paymentMethod:
      picked === 'delivery' && draft.paymentMethod === 'cash'
        ? 'cod'
        : picked !== 'delivery' && draft.paymentMethod === 'cod'
          ? 'cash'
          : draft.paymentMethod,
  };
}

/**
 * How the order goes (T185), at the top of the Cart: three big tiles with an icon and a word. The pick
 * decides the last step: Charge for a walk-in, Schedule for pickup and delivery. Offline only walk-in
 * can be picked, and the others say why.
 */
export function TypeTiles({
  types,
  value,
  onChange,
  offline = false,
  className,
}: {
  types: readonly OrderType[];
  value: OrderType;
  onChange: (type: OrderType) => void;
  offline?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <ToggleGroup
      value={[value]}
      onValueChange={(next) => {
        const picked = types.find((t) => t === next[0]);
        if (picked && picked !== value) onChange(picked);
      }}
      aria-label={W.cart.how}
      spacing={2}
      className={cn(
        'grid w-full',
        types.length === 3 ? 'grid-cols-3' : types.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
        className,
      )}
    >
      {types.map((t) => {
        const Icon = TYPE_ICON[t];
        const off = offline && t !== 'walk_in';
        return (
          <ToggleGroupItem
            key={t}
            value={t}
            variant="outline"
            disabled={off}
            className={cn(
              'h-auto min-h-16 flex-col gap-1 rounded-xl px-2 py-2 text-sm font-semibold transition-colors duration-base motion-reduce:transition-none',
              PRESSED,
            )}
          >
            <Icon aria-hidden="true" className="size-5" />
            {W.how[t]}
            {off ? (
              <span className="text-xs font-medium text-muted-foreground">
                {W.cart.offlineType}
              </span>
            ) : null}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
