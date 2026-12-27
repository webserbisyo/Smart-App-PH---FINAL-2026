import { useOfflineDevices } from '@smartapp/data';
import { useOfflineSales } from '@/app/offline/offline-context';
import { PRO_ON } from '@/app/pro/use-pro';
import { previewActive } from '@/app/preview';
import { useShop } from '@/app/shop';
import { SETTINGS_SECTIONS, type SettingsSection } from './sections.js';

/**
 * The sections this owner sees. Devices (T180) shows only where Smart App PH turned offline sales on for the
 * shop, or this phone already sells offline; every other shop's list stays as it was.
 */
export function useSettingsSections(): readonly SettingsSection[] {
  const { slug } = useShop();
  const offline = useOfflineSales();
  const devices = useOfflineDevices(slug);
  const show = offline.armed || devices.data?.enabled === true;
  const receipt = PRO_ON;
  return SETTINGS_SECTIONS.filter((s) => {
    if (s.id === 'devices') return show;
    if (s.id === 'receipt') return receipt;
    // The plans page is the only place a Starter shop sees Pro (sample data only until it is built).
    if (s.id === 'pro') return previewActive();
    return true;
  });
}
