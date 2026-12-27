import { useOfflineDevices, usePlan } from '@smartapp/data';
import { useOfflineSales } from '@/app/offline/offline-context';
import { useShop } from '@/app/shop';
import { SETTINGS_SECTIONS, type SettingsSection } from './sections.js';

/**
 * The sections this owner sees. Devices (T180) shows only where Smart App PH turned offline sales on for the
 * shop, or this phone already sells offline. Starter and Pro (T225) shows only where the shop can move to Pro or
 * is on it. Every other shop's list stays as it was.
 */
export function useSettingsSections(): readonly SettingsSection[] {
  const { slug } = useShop();
  const offline = useOfflineSales();
  const devices = useOfflineDevices(slug);
  const show = offline.armed || devices.data?.enabled === true;
  const pro = usePlan().data?.proOpen === true;
  return SETTINGS_SECTIONS.filter((s) => (s.id !== 'devices' || show) && (s.id !== 'pro' || pro));
}
