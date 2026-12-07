import { useEffect, useState, useSyncExternalStore } from 'react';
import { useDeviceAlerts, useOwnerPushKey } from '@smartapp/data';
import {
  deviceAlertState,
  deviceEndpoint,
  SAMPLE_DEVICE,
  subscribeDeviceAlertState,
  type DeviceAlertState,
} from './device-alerts.js';

/**
 * Order alerts on this phone or computer (T152): what the browser allows, this device's push address and
 * whether the shop has it. Read by Settings › Notifications and by Home's "off on this phone" row.
 */
export function useAlertsHere() {
  // Follows the browser: a No shows at once, and an Allow made in Settings shows when the owner comes back.
  const state = useSyncExternalStore<DeviceAlertState>(
    subscribeDeviceAlertState,
    deviceAlertState,
    () => 'unsupported',
  );
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);
  const key = useOwnerPushKey(state === 'ready');
  const sampleData = key.data?.key === null;
  const device = endpoint ?? (sampleData ? SAMPLE_DEVICE : null);
  const alerts = useDeviceAlerts(device);

  useEffect(() => {
    if (state !== 'ready') return;
    let live = true;
    void deviceEndpoint()
      .catch(() => null)
      .then((found) => {
        if (!live) return;
        setEndpoint(found);
        setLooked(true);
      });
    return () => {
      live = false;
    };
  }, [state]);

  const on = alerts.data?.on === true;
  // Known once the browser's address and the shop's answer are both in (never a guess while loading).
  const known =
    state !== 'ready' || (looked && key.isSuccess && (device === null || alerts.isSuccess));
  return { state, endpoint, setEndpoint, key, sampleData, device, alerts, on, known };
}
