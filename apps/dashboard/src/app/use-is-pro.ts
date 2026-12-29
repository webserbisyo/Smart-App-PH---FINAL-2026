import { useShopTier } from '@smartapp/data';
import { useStaff } from './me.js';
import { useShop } from './shop.js';

/**
 * Whether the shop has Pro's pages (T226): what the login said, until the newest plan is in. `checking` is true
 * while a shop that looks like Starter may still turn out to be on Pro.
 */
export function useIsPro(): { pro: boolean; checking: boolean } {
  const { plan } = useShop();
  // A PIN only works while the shop is on Pro, and the plan itself is the owner's page (T227).
  const staff = useStaff() !== null;
  const newest = useShopTier({ enabled: !staff });
  const pro = staff || (newest.data ?? plan) !== 'starter';
  return { pro, checking: !pro && newest.isPending };
}
