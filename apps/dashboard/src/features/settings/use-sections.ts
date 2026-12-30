import { useOfflineDevices, usePlan } from '@smartapp/data';
import { useOfflineSales } from '@/app/offline/offline-context';
import { useShop } from '@/app/shop';
import { useIsPro } from '@/app/use-is-pro';
import { SETTINGS_SECTIONS, type SettingsSection } from './sections.js';

/**
 * The sections this owner sees. Devices (T180) shows only where Smart App PH turned offline sales on for the
 * shop, or this phone already sells offline. Starter and Pro (T225) shows only where the shop can move to Pro or
 * is on it, and Receipt (T234) only on Pro. Every other shop's list stays as it was.
 */
export function useSettingsSections(): readonly SettingsSection[] {
  const { slug } = useShop();
  const offline = useOfflineSales();
  const devices = useOfflineDevices(slug);
  const show = offline.armed || devices.data?.enabled === true;
  const plans = usePlan().data?.proOpen === true;
  const { pro } = useIsPro();
  return SETTINGS_SECTIONS.filter((s) => {
    if (s.id === 'devices') return show;
    if (s.id === 'pro') return plans;
    return s.id !== 'receipt' || pro;
  });
}
