import { useState } from 'react';
import { errorWords } from '@smartapp/core';
import { errorCodeOf, useSetDeviceAlerts, useTestDeviceAlert } from '@smartapp/data';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  SAMPLE_DEVICE,
  showSampleAlert,
  subscribeDevice,
  unsubscribeDevice,
} from './device-alerts.js';
import type { useAlertsHere } from './use-alerts-here.js';

export interface AlertSwitchWords {
  turnedOn: string;
  turnedOff: string;
  testSent: string;
  // Sample data has no push key: the page shows the notice itself.
  sampleTitle: string;
  sampleBody: string;
}

/**
 * Turns this device's alerts on and off and sends a test. Settings › Notifications (the owner, T153) and a manager's
 * own phone (T246) do the same thing with other words.
 */
export function useAlertSwitch(here: ReturnType<typeof useAlertsHere>, words: AlertSwitchWords) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tested, setTested] = useState(false);
  const save = useSetDeviceAlerts();
  const test = useTestDeviceAlert();

  async function change(next: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      if (next) {
        const made = await subscribeDevice(here.key.data?.key ?? null);
        if (!made.ok) return;
        here.setEndpoint(made.endpoint === SAMPLE_DEVICE ? null : made.endpoint);
        await save.mutateAsync({
          on: true,
          endpoint: made.endpoint,
          subscription: made.subscription,
        });
        notify({ title: words.turnedOn, tone: 'success' });
      } else {
        const had = here.sampleData
          ? SAMPLE_DEVICE
          : ((await unsubscribeDevice()) ?? here.endpoint);
        if (had) await save.mutateAsync({ on: false, endpoint: had });
        setTested(false);
        notify({ title: words.turnedOff, tone: 'success' });
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    const device = here.device;
    if (!device) return;
    try {
      await test.mutateAsync(device);
      if (here.sampleData) await showSampleAlert(words.sampleTitle, words.sampleBody);
      setTested(true);
      notify({ title: words.testSent, tone: 'success' });
    } catch (err) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  }

  return { busy, failed, tested, change, sendTest, testing: test.isPending };
}
