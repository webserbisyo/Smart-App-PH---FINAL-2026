'use client';

import { useNow } from '@smartapp/data';
import { OpenStateChip } from '@smartapp/ui/compositions/open-state-chip';
import { useShop } from './shop-context';

/** The shop on screen, open or closed right now. */
export function OpenState() {
  const { shop } = useShop();
  return <OpenStateChip storefront={shop.storefront} now={useNow()} />;
}
