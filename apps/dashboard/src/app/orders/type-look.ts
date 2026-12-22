import type { OrderType } from '@smartapp/core';

export interface TypeLook {
  // The small badge on a face.
  badge: string;
  // An icon tile, or the dot on a day's rail.
  soft: string;
  // The type line on a card: "Pickup · #025 · 10:30 AM".
  text: string;
}

// One colour per order type (T191): Walk-in teal, Pickup pink, Delivery violet, always with the icon and
// the word. Full class names, so Tailwind sees them.
export const TYPE_LOOK: Readonly<Record<OrderType, TypeLook>> = {
  walk_in: {
    badge: 'bg-type-walk text-type-walk-foreground',
    soft: 'bg-type-walk-soft text-type-walk-text',
    text: 'text-type-walk-text',
  },
  pickup: {
    badge: 'bg-type-pickup text-type-pickup-foreground',
    soft: 'bg-type-pickup-soft text-type-pickup-text',
    text: 'text-type-pickup-text',
  },
  delivery: {
    badge: 'bg-type-delivery text-type-delivery-foreground',
    soft: 'bg-type-delivery-soft text-type-delivery-text',
    text: 'text-type-delivery-text',
  },
};
