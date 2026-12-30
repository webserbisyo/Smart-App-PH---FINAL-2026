import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECEIPT_START } from '@smartapp/core';
import { createApiOwnerSettingsAdapter } from '../src/adapters/api/owner-settings';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-30 13:05');
const LOOK = { ...RECEIPT_START, logo: false, qr: 'none', lastLine: 'Balik po kayo!' } as const;

let open: ReturnType<typeof testStore> | null = null;
function shop(scenario: Partial<MockScenario> = {}, slug = 'kanto-smash') {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return open.store;
}

afterEach(() => {
  open?.store.reset();
  setMockOwnerSlug(null);
  vi.unstubAllGlobals();
});

describe('the shop’s receipt on sample shops (T234)', () => {
  it('starts with everything on, and keeps what the owner saves', async () => {
    const store = shop();
    const first = await store.ownerSettings.getReceipt();
    expect(first.look).toEqual(RECEIPT_START);
    expect(first.address).toMatch(/Marikina/);
    await store.ownerSettings.saveReceipt(LOOK);
    expect((await store.ownerSettings.getReceipt()).look).toEqual(LOOK);
  });

  it('a Starter shop is told it needs Pro', async () => {
    const store = shop({ plan: undefined });
    expect(await errorCode(store.ownerSettings.getReceipt())).toBe('plan_needed');
    expect(await errorCode(store.ownerSettings.saveReceipt(LOOK))).toBe('plan_needed');
  });

  it('an order made at the counter says who took it; one from the app does not', async () => {
    const store = shop();
    const orders = await store.ownerOrders.listOrders({ slug: 'kanto-smash', open: true });
    const full = await Promise.all(
      orders.map((o) => store.ownerOrders.getOrderDetail({ slug: 'kanto-smash', orderId: o.id })),
    );
    for (const order of full) expect(order.takenBy !== null).toBe(order.source === 'owner');
    // The same stamps as the board's card, so the paper and the screen agree.
    full.forEach((order, i) => expect(order.memberStamps).toEqual(orders[i]?.memberStamps ?? null));
    expect(full.some((order) => order.memberStamps !== null)).toBe(true);
  });

  it('the API is asked for the same thing', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      return Promise.resolve(new Response('{}', { status: 500 }));
    });
    const api = createApiOwnerSettingsAdapter({
      baseUrl: 'https://api.test',
      getToken: () => Promise.resolve('token'),
    });
    await Promise.allSettled([api.getReceipt(), api.saveReceipt(LOOK)]);
    expect(calls).toEqual([
      'GET https://api.test/owner/receipt',
      'PUT https://api.test/owner/receipt',
    ]);
  });
});
