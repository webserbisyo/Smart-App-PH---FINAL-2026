import { useShopTier } from '@smartapp/data';
import { useShop } from './shop.js';

/**
 * Whether the shop has Pro's pages (T226): what the login said, until the newest plan is in. `checking` is true
 * while a shop that looks like Starter may still turn out to be on Pro.
 */
export function useIsPro(): { pro: boolean; checking: boolean } {
  const { plan } = useShop();
  const newest = useShopTier();
  const pro = (newest.data ?? plan) !== 'starter';
  return { pro, checking: !pro && newest.isPending };
}
