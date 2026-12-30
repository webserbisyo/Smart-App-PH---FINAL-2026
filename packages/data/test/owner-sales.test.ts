import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, defaultPicks, salesDates } from '@smartapp/core';
import { createApiOwnerSalesAdapter } from '../src/adapters/api/owner-sales';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const TODAY = '2026-12-29';
const NOW = mnl(`${TODAY} 15:00`);
const day = { from: TODAY, to: TODAY };
const week = salesDates('7d', TODAY);
const month = salesDates('last_month', TODAY);

let open: ReturnType<typeof testStore> | null = null;
function shop(scenario: Partial<MockScenario> = {}, slug = 'kanto-smash') {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return open.store;
}
type Store = ReturnType<typeof shop>;

async function firstItem(store: Store, slug = 'kanto-smash') {
  const pub = await store.storefront.getStorefront({ slug });
  const { items = [], optionGroups = [] } = pub?.catalog ?? {};
  const item = items.find(
    (i) => i.optionGroupIds.length === 0 && i.variants[0]?.availability === 'available',
  );
  if (!item) throw new Error('no item');
  return { item, picks: defaultPicks(item, optionGroups, new Date(NOW)) };
}

let keys = 0;
async function sell(store: Store, qty: number) {
  const slug = 'kanto-smash';
  const { item, picks } = await firstItem(store);
  const made = await store.ownerOrders.createOwnerOrder({
    slug,
    input: {
      payload: {
        type: 'walk_in',
        scheduledAt: null,
        lines: [{ itemId: item.id, ...picks, note: '', qty }],
        customer: { kind: 'guest', name: '', phone: null },
        delivery: null,
        deliveryFee: null,
        paymentMethod: 'cash',
        paymentAccountId: null,
        note: null,
        useReward: false,
        override: false,
        discount: null,
      },
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      clientKey: `sales-key-${++keys}`,
    },
  });
  const order = await store.ownerOrders.getOrderDetail({ slug, orderId: made.orderId });
  return { item, variantId: picks.variantId, order };
}

beforeEach(() => vi.stubGlobal('URL', URL));
afterEach(() => {
  open?.store.reset();
  setMockOwnerSlug(null);
  vi.unstubAllGlobals();
});

describe('the Sales page on sample shops (T233)', () => {
  it.each(['kanto-smash', 'tala-apparel', 'aqualinis', 'kape-juan', 'lola-remy'])(
    '%s: the same total as Home on every period, and every part adds up',
    async (slug) => {
      const store = shop({}, slug);
      for (const dates of [day, week, month]) {
        const sales = await store.ownerSales.getSales(dates);
        const home = await store.ownerHome.getHomePeriod(dates);
        expect(sales.numbers.sales).toBe(home.money.sales);
        expect(sales.numbers.orders).toBe(home.money.orders);
        const { menu, discounts, givenBack, delivery, cost, left } = sales.path;
        expect(menu - discounts - givenBack + delivery).toBe(sales.path.sales);
        expect(sales.slots.reduce((n, s) => n + s.sales, 0)).toBe(sales.numbers.sales);
        expect(sales.sellers.reduce((n, s) => n + s.sales, 0)).toBe(sales.numbers.sales);
        expect(sales.items.reduce((n, i) => n + i.qty, 0)).toBeGreaterThan(0);
        if (cost !== null && left !== null) expect(sales.path.sales - delivery - cost).toBe(left);
      }
    },
  );

  it('a shop on Pro for a while knows what is left; one that just moved types its costs first', async () => {
    const long = await shop().ownerSales.getSales(week);
    expect(long.costs?.known).toBeGreaterThan(80);
    expect(long.costs?.missing).toBe(1);
    expect(long.numbers.left).toBeGreaterThan(0);
    expect(long.sellers.some((s) => s.who.kind === 'person')).toBe(true);
    expect(long.makers).toHaveLength(1);

    const store = shop({ plan: 'pro-fresh' });
    const fresh = await store.ownerSales.getSales(week);
    expect(fresh.costs?.known).toBe(0);
    expect(fresh.numbers.left).toBeNull();
    expect(fresh.numbers.sales).toBeGreaterThan(0);
  });

  it('a cost is kept from the moment it was typed, and an older sale keeps its own', async () => {
    const store = shop({ plan: 'pro-fresh' });
    const { variantId, item } = await sell(store, 2);
    await store.ownerSales.saveCosts({ costs: [{ variantId, cost: 5_000 }] });
    const costOf = async () => {
      const { sizes } = (await store.ownerSales.getCosts()).find((i) => i.itemId === item.id) ?? {};
      return sizes?.find((s) => s.variantId === variantId)?.cost;
    };
    expect(await costOf()).toBe(5_000);
    if (open) open.clock.now = new Date(open.clock.now.getTime() + 60_000);
    await store.ownerSales.saveCosts({ costs: [{ variantId, cost: null }] });
    expect(await costOf()).toBeNull();
    expect(
      await errorCode(store.ownerSales.saveCosts({ costs: [{ variantId: 'nobody', cost: 1 }] })),
    ).toBe('not_found');
  });

  it('whoever is logged in on the shared device sells, and sees no cost', async () => {
    const store = shop();
    await store.ownerTeam.useThisDevice({ name: 'Counter' });
    await store.staffDoor.login({ staffId: 'staff-mika', pin: '2468' });
    if (open) open.clock.now = new Date(open.clock.now.getTime() + 60_000);
    const before = await store.ownerSales.getSales(day);
    const { order } = await sell(store, 3);
    const after = await store.ownerSales.getSales(day);
    const mika = (d: typeof after) =>
      d.sellers.find((s) => s.who.kind === 'person' && s.who.face.id === 'staff-mika')?.sales ?? 0;
    expect(mika(after) - mika(before)).toBe(order.totals.total);
    expect([after.costs, after.numbers.left, after.path.cost]).toEqual([null, null, null]);
    expect(after.items.every((i) => i.cost === null)).toBe(true);
  });

  it('the goal: suggested until the owner sets one, and back again', async () => {
    const store = shop();
    const first = await store.ownerSales.getSalesWeek();
    expect(first.goal).toBeNull();
    expect(first.suggested % 100_000).toBe(0);
    expect(first.days.map((d) => d.date)[0]).toBe(addDays(TODAY, -1));
    expect((await store.ownerSales.saveGoal({ goal: 9_000_000 })).goal).toBe(9_000_000);
    expect((await store.ownerSales.getSalesWeek()).goal).toBe(9_000_000);
    expect((await store.ownerSales.saveGoal({ goal: null })).goal).toBeNull();
    expect(await errorCode(store.ownerSales.saveGoal({ goal: 5 }))).toBe('invalid_input');
  });

  it('a Starter shop is told it needs Pro, and a new shop has a quiet page', async () => {
    expect(await errorCode(shop({ plan: 'default' }).ownerSales.getSales(day))).toBe('plan_needed');
    const quiet = await shop({ empty: true }).ownerSales.getSales(week);
    expect(quiet.numbers).toEqual({ sales: 0, orders: 0, average: null, left: null });
    expect(quiet.sellers).toEqual([]);
  });

  it('makes a file with a name that says which days', async () => {
    const file = await shop().ownerSales.makeSalesFile(week);
    expect(file.fileName).toBe('kanto-smash-sales-2026-12-23-to-2026-12-29.xlsx');
    expect(file.url).toMatch(/^(blob|data):/);
  });
});

describe('the Sales page on NestJS (T233)', () => {
  it('asks the address api.md names, with the login', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
    const api = createApiOwnerSalesAdapter({
      baseUrl: 'https://api.test',
      getToken: () => Promise.resolve('token'),
    });
    await Promise.allSettled([
      api.getSales(week),
      api.getSalesWeek(),
      api.saveGoal({ goal: 100_000 }),
      api.getCosts(),
      api.saveCosts({ costs: [{ variantId: 'v', cost: 1 }] }),
      api.makeSalesFile(week),
    ]);
    expect(calls.map((c) => `${c.init?.method ?? 'GET'} ${c.url}`)).toEqual([
      'GET https://api.test/owner/sales?from=2026-12-23&to=2026-12-29',
      'GET https://api.test/owner/sales/week',
      'PUT https://api.test/owner/sales/goal',
      'GET https://api.test/owner/sales/costs',
      'PUT https://api.test/owner/sales/costs',
      'POST https://api.test/owner/sales/export',
    ]);
    expect(calls.every((c) => new Headers(c.init?.headers).get('Authorization'))).toBe(true);
  });
});
