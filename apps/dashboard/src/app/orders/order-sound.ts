import * as React from 'react';
import type { useOrderSound } from './use-order-sound.js';

// The new-order chime, one for the whole dashboard (T192): the shell listens on every page, and the bell on
// Orders and the switch on Your shop turn the same sound on and off.
export type OrderSound = ReturnType<typeof useOrderSound>;

export const OrderSoundContext = React.createContext<OrderSound | null>(null);

export function useSharedOrderSound(): OrderSound {
  const sound = React.use(OrderSoundContext);
  if (!sound) throw new Error('useSharedOrderSound needs the dashboard shell');
  return sound;
}
