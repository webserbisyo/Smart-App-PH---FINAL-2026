import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiStorefrontAdapter } from '../src/adapters/api/storefront';

// iPhone (WebKit's Notification.cpp): a question without a fresh tap answers "denied", even when the customer
// tapped Allow a moment ago. The screen asks from the tap; the adapter must never ask again (T258).
function phone({ permission = 'granted', failures = 0 } = {}) {
  let left = failures;
  const requestPermission = vi.fn(async () => 'denied');
  const subscribe = vi.fn(async () => {
    if (left > 0) {
      left -= 1;
      throw new DOMException('not yet', 'NotAllowedError');
    }
    return {
      toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }),
    };
  });
  const registration = { pushManager: { getSubscription: async () => null, subscribe } };
  vi.stubGlobal('window', { PushManager: class {}, Notification: class {} });
  vi.stubGlobal('Notification', { permission, requestPermission });
  vi.stubGlobal('navigator', {
    onLine: true,
    serviceWorker: {
      getRegistration: async () => registration,
      ready: Promise.resolve(registration),
    },
  });
  const member = {
    name: 'Ana',
    phone: '+639175550001',
    email: 'ana@example.com',
    balance: 1,
    pendingStamps: 0,
    rewardReady: false,
    memberCode: 'ABCD23',
    joinedAt: '2026-12-31T01:00:00.000Z',
    history: [],
    claims: [],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.endsWith('/push/key')) return Response.json({ key: 'AAAA' });
      return Response.json(url.endsWith('/push/news') ? { news: true } : member);
    }),
  );
  return { requestPermission, subscribe };
}

const adapter = createApiStorefrontAdapter({ baseUrl: 'https://api.example' });
const slug = 'kanto-smash';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the welcome stamp after Allow (T258)', () => {
  it('lands on the first tap and never asks the phone twice', async () => {
    const { requestPermission } = phone();
    await expect(adapter.claimWelcomeStamp({ slug, news: true })).resolves.toMatchObject({
      balance: 1,
    });
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('tries once more when the phone needs a moment', async () => {
    const { subscribe } = phone({ failures: 1 });
    await expect(adapter.claimWelcomeStamp({ slug, news: true })).resolves.toMatchObject({
      balance: 1,
    });
    expect(subscribe).toHaveBeenCalledTimes(2);
  });

  it('says blocked only when the phone really is blocked', async () => {
    phone({ permission: 'denied', failures: 2 });
    await expect(adapter.claimWelcomeStamp({ slug, news: true })).rejects.toMatchObject({
      apiError: { code: 'push_blocked' },
    });
    phone({ failures: 2 });
    await expect(adapter.claimWelcomeStamp({ slug, news: true })).rejects.toMatchObject({
      apiError: { code: 'push_unsupported' },
    });
  });

  it('turns shop news on without a second question', async () => {
    const { requestPermission } = phone();
    await expect(adapter.setNewsChoice({ slug, news: true })).resolves.toEqual({ news: true });
    expect(requestPermission).not.toHaveBeenCalled();
  });
});
