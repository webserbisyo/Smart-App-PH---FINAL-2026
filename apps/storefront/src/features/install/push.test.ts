import { afterEach, expect, it, vi } from 'vitest';
import { enablePush } from './push';

afterEach(() => {
  vi.unstubAllGlobals();
});

// Account and the receipt's Notify me ask with askPhone first. A second question answers "denied" on iPhone,
// even right after Allow (T258).
it('subscribes after Allow without asking the phone again', async () => {
  const requestPermission = vi.fn(async () => 'denied');
  const made = { endpoint: 'https://push.example/1' };
  const registration = {
    pushManager: {
      getSubscription: async () => null,
      subscribe: async () => ({ toJSON: () => made }),
    },
  };
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => registration } });
  await expect(enablePush('AAAA')).resolves.toEqual({ ok: true, subscription: made });
  expect(requestPermission).not.toHaveBeenCalled();
});
