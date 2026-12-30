import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultPicks, FEW_LEFT, type OwnerOrderPayload, type StockSize } from '@smartapp/core';
import { createApiOwnerStockAdapter } from '../src/adapters/api/owner-stock';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');
const slug = 'kanto-smash';
let keys = 0;
const key = () => `stock-key-${++keys}`;

beforeEach(() => {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
});
const shop = (scenario: Partial<MockScenario> = {}) => testStore(NOW, { plan: 'pro', ...scenario });
type Open = ReturnType<typeof shop>;

/** A size without add-ons that is counted and has at least so many left. */
async function plain({ store }: Open, atLeast: number): Promise<StockSize> {
  const items = await store.ownerCatalog.listItems({ slug });
  const size = (await store.ownerStock.getStock()).sizes.find(
    (s) => s.left >= atLeast && items.find((i) => i.id === s.itemId)?.optionGroupIds.length === 0,
  );
  if (!size) throw new Error('nothing fits');
  return size;
}
const now = async ({ store }: Open, was: StockSize) => {
  const size = (await store.ownerStock.getStock()).sizes.find((s) => s.variantId === was.variantId);
  if (!size) throw new Error('not counted any more');
  return size;
};
const seen = async ({ store }: Open, size: StockSize) => {
  const read = await store.storefront.getStorefront({ slug });
  return read?.catalog.items.flatMap((i) => i.variants).find((v) => v.id === size.variantId)?.left;
};
async function sell({ store }: Open, size: StockSize, qty: number) {
  const read = await store.storefront.getStorefront({ slug });
  const item = read?.catalog.items.find((i) => i.id === size.itemId);
  if (!item || !read) throw new Error('no item');
  const picks = defaultPicks(item, read.catalog.optionGroups, NOW);
  const payload: OwnerOrderPayload = {
    type: 'walk_in',
    scheduledAt: null,
    lines: [{ itemId: item.id, ...picks, variantId: size.variantId, qty, note: '' }],
    customer: { kind: 'guest', name: '', phone: null },
    delivery: null,
    deliveryFee: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    override: false,
  };
  const input = {
    payload,
    pay: { kind: 'paid' as const, amount: null },
    handedOver: false,
    clientKey: key(),
  };
  return store.ownerOrders.createOwnerOrder({ slug, input });
}

describe('stock counts on sample data (T235)', () => {
  it('a sample shop on Pro shows every state', async () => {
    const { store } = shop();
    const { sizes } = await store.ownerStock.getStock();
    expect(sizes.some((s) => s.left === 0)).toBe(true);
    expect(sizes.some((s) => s.left > 0 && s.left <= FEW_LEFT)).toBe(true);
    expect(sizes.some((s) => s.left > FEW_LEFT && s.lasts !== null)).toBe(true);
  });

  it('a sale takes one off, a cancel gives it back, and used up items stay gone', async () => {
    const open = shop();
    const size = await plain(open, 8);
    expect(await seen(open, size)).toBeUndefined();
    const first = await sell(open, size, size.left - 3);
    expect(await now(open, size)).toMatchObject({ left: 3, shelf: size.shelf });
    expect(await seen(open, size)).toBe(3);
    await open.store.ownerOrders.cancelOrder({ slug, orderId: first.orderId, reason: 'Oops' });
    expect(await now(open, size)).toMatchObject({ left: size.left });

    const second = await sell(open, size, 2);
    await open.store.ownerOrders.advanceOrder({ slug, orderId: second.orderId, toStatus: 'ready' });
    await open.store.ownerOrders.cancelOrder({
      slug,
      orderId: second.orderId,
      reason: 'Never came',
      itemsGone: true,
    });
    expect(await now(open, size)).toMatchObject({ left: size.left - 2 });
  });

  it('the counter sells past the count, and a delivery starts from an empty shelf', async () => {
    const open = shop();
    const size = await plain(open, 8);
    await sell(open, size, size.left + 2);
    expect((await now(open, size)).left).toBe(-2);
    expect(await seen(open, size)).toBe(0);
    const stock = await open.store.ownerStock.addStock({
      variantId: size.variantId,
      qty: 30,
      requestKey: key(),
    });
    const after = stock.sizes.find((s) => s.variantId === size.variantId);
    // What the open order still takes is on the shelf too.
    expect(after?.shelf).toBeGreaterThanOrEqual(30);
  });

  it('refuses a count when one was sold since, and stops counting when asked', async () => {
    const open = shop();
    const size = await plain(open, 8);
    await sell(open, size, 1);
    const line = { variantId: size.variantId, shelf: 5 };
    // The order is not made yet, so the shelf still holds what it held.
    await open.store.ownerStock.countStock({
      lines: [{ ...line, seen: size.shelf }],
      requestKey: key(),
    });
    expect(
      await errorCode(
        open.store.ownerStock.countStock({
          lines: [{ ...line, seen: size.shelf }],
          requestKey: key(),
        }),
      ),
    ).toBe('count_changed');
    const { sizes } = await open.store.ownerStock.stopStock({ variantIds: [size.variantId] });
    expect(sizes.some((s) => s.variantId === size.variantId)).toBe(false);
  });

  it('is part of Pro, and a cashier never counts', async () => {
    const starter = shop({ plan: 'trial' });
    expect(await errorCode(starter.store.ownerStock.getStock())).toBe('plan_needed');
    const { store } = shop();
    await store.ownerTeam.useThisDevice({ name: 'Counter' });
    await store.staffDoor.login({ staffId: 'staff-jen', pin: '1357' });
    expect(await errorCode(store.ownerStock.getStock())).toBe('not_allowed');
  });

  it('the API adapter sends the same words the contract has', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return Promise.resolve(new Response(JSON.stringify({ sizes: [] }), { status: 200 }));
    });
    const api = createApiOwnerStockAdapter({
      baseUrl: 'https://api.test',
      getToken: () => Promise.resolve(null),
    });
    await api.getStock();
    await api.countStock({ lines: [{ variantId: 'v', shelf: 3, seen: null }], requestKey: 'k1' });
    await api.addStock({ variantId: 'v', qty: 10, requestKey: 'k2' });
    await api.stopStock({ variantIds: ['v'] });
    vi.unstubAllGlobals();
    expect(calls.map(([url, init]) => [url, init?.body])).toEqual([
      ['https://api.test/owner/stock', undefined],
      ['https://api.test/owner/stock/count', '{"lines":[{"variantId":"v","shelf":3,"seen":null}]}'],
      ['https://api.test/owner/stock/add', '{"variantId":"v","qty":10}'],
      ['https://api.test/owner/stock/stop', '{"variantIds":["v"]}'],
    ]);
  });
});
