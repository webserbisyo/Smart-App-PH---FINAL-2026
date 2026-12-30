import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  paidFromRows,
  type ActivityGroup,
  type ActivityLine,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { createApiOwnerOrdersAdapter } from '../src/adapters/api/owner-orders';
import { createApiOwnerTeamAdapter } from '../src/adapters/api/owner-team';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-27 12:00');
const SHOPS = ['kanto-smash', 'kape-juan', 'lola-remy', 'aqualinis', 'tala-apparel'] as const;

function pro(slug: string, scenario: Partial<MockScenario> = {}) {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  return testStore(NOW, { plan: 'pro', ...scenario });
}
type Store = ReturnType<typeof pro>['store'];

async function allLines(store: Store, group: ActivityGroup = 'all'): Promise<ActivityLine[]> {
  const out: ActivityLine[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof store.ownerTeam.listActivity>> =
      await store.ownerTeam.listActivity({ group, cursor });
    out.push(...page.lines);
    cursor = page.next;
  } while (cursor !== null);
  return out;
}

async function walkIn(store: Store, slug: string, count: 1 | 2): Promise<OwnerOrderPayload> {
  const shop = await store.storefront.getStorefront({ slug });
  const simple = (shop?.catalog.items ?? []).filter(
    (i) => i.variants.length === 1 && i.optionGroupIds.length === 0 && !i.variants[0]?.soldOut,
  );
  const lines = simple
    .slice(0, count)
    .flatMap((i) =>
      i.variants.map((v) => ({ itemId: i.id, variantId: v.id, optionIds: [], note: '', qty: 1 })),
    );
  if (lines.length !== count) throw new Error('need simple items');
  return {
    type: 'walk_in',
    scheduledAt: null,
    lines,
    customer: { kind: 'guest', name: '', phone: null },
    delivery: null,
    deliveryFee: null,
    paymentMethod: 'cash',
    paymentAccountId: null,
    note: null,
    useReward: false,
    override: false,
  };
}

describe('Activity on sample data (T226)', () => {
  it.each(SHOPS)('%s: every page parses, newest first, each line once', async (slug) => {
    const { store } = pro(slug);
    const first = await store.ownerTeam.listActivity({ group: 'all', cursor: null });
    expect(ActivityPageSchema.safeParse(first).success).toBe(true);
    const lines = await allLines(store);
    expect(lines.length).toBeGreaterThan(5);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    const times = lines.map((l) => l.at);
    expect(times).toEqual([...times].sort().reverse());
    expect(times.every((t) => t <= NOW)).toBe(true);
    const today = await store.ownerTeam.getActivityToday();
    expect(ActivityTodaySchema.safeParse(today).success).toBe(true);
  });

  it('each group shows only its own kinds, and Money leaves out a cancel nobody had paid', async () => {
    const { store } = pro('kanto-smash');
    const money = await allLines(store, 'money');
    expect(money.length).toBeGreaterThan(0);
    expect(money.filter((l) => l.kind === 'cancelled').every((l) => l.amount > 0)).toBe(true);
    const menu = await allLines(store, 'menu');
    expect(new Set(menu.map((l) => l.kind))).toEqual(
      new Set(['price_changed', 'item_sold_out', 'item_back', 'stock_added', 'stock_counted']),
    );
  });

  it('a Starter shop is told it needs Pro', async () => {
    const { store } = pro('kanto-smash', { plan: 'default' });
    expect(await errorCode(store.ownerTeam.listActivity({ group: 'all', cursor: null }))).toBe(
      'plan_needed',
    );
    expect(await errorCode(store.ownerTeam.getActivityToday())).toBe('plan_needed');
  });

  it('a new shop starts empty and shows what its owner does in this visit', async () => {
    const { store } = pro('kanto-smash', { empty: true });
    expect(await allLines(store)).toEqual([]);
    const shop = store.inspect('kanto-smash');
    const item = shop?.shop.catalog.items.find((i) => i.variants[0]?.availability === 'available');
    const variantId = item?.variants[0]?.id;
    if (!item || !variantId) throw new Error('no item');
    await store.ownerCatalog.setSoldOut({ variantId, availability: 'sold_out_today' });
    const lines = await allLines(store);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ kind: 'item_sold_out', itemId: item.id });
  });

  it('stamps by hand show who got them and why, and count for today', async () => {
    const { store } = pro('kanto-smash');
    const before = await store.ownerTeam.getActivityToday();
    const { rows } = await store.ownerMembers.listCustomers({
      filter: 'all',
      q: '',
      stamps: 1,
      sort: 'last_order',
      cursor: 0,
      limit: 5,
    });
    const member = rows[0];
    if (!member) throw new Error('no member');
    await store.ownerMembers.adjustStamps({
      customerId: member.id,
      delta: 1,
      reason: 'other',
      note: 'Forgot to scan',
    });
    expect((await store.ownerTeam.getActivityToday()).stampsByHand).toBe(before.stampsByHand + 1);
    const [line] = await allLines(store, 'members');
    expect(line).toMatchObject({
      kind: 'stamps',
      count: 1,
      member: { id: member.id, name: member.name },
      note: 'Forgot to scan',
    });
  });

  it('a price change, and a GCash number change, each leave one line', async () => {
    const { store } = pro('kanto-smash');
    const before = await allLines(store);
    const item = store
      .inspect('kanto-smash')
      ?.shop.catalog.items.find((i) => i.variants.length === 1 && i.axes.length === 0);
    if (!item) throw new Error('no item');
    const was = item.basePrice;
    await store.ownerCatalog.saveItem({ id: item.id, draft: { ...item, basePrice: was + 500 } });
    const settings = await store.ownerSettings.getSettings();
    const gcash = settings.payments.payments.find((p) => p.method === 'gcash');
    if (!gcash) throw new Error('no GCash');
    await store.ownerSettings.savePayments({
      codMaxTotal: settings.payments.codMaxTotal,
      downpayment: settings.payments.downpayment,
      payments: settings.payments.payments.map((p) =>
        p.id === gcash.id ? { ...p, accountNumber: '0917 555 0042' } : p,
      ),
    });
    const added = (await allLines(store)).slice(0, -before.length || undefined);
    expect(added).toHaveLength(2);
    expect(added).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'price_changed', before: was, after: was + 500 }),
        expect.objectContaining({ kind: 'account_changed', subject: 'GCash ending 0042' }),
      ]),
    );
  });
});

describe('The rows behind an order’s money on sample data (T226)', () => {
  it.each(SHOPS)('%s: the rows always add up to what the order says', async (slug) => {
    const { store } = pro(slug);
    for (const o of store.inspect(slug)?.orders ?? []) {
      const order = await store.ownerOrders.getOrderDetail({ slug, orderId: o.id });
      const { paid, refunded } = paidFromRows(order.payments);
      expect(paid).toBe(order.paidAmount);
      expect(refunded).toBe(order.refund?.amount ?? 0);
    }
  });

  it('paid, made smaller, given back, then cancelled: each step is a row and a line', async () => {
    const slug = 'kanto-smash';
    const { store, clock } = pro(slug);
    const { orderId } = await store.ownerOrders.createOwnerOrder({
      slug,
      input: {
        payload: await walkIn(store, slug, 2),
        pay: { kind: 'paid', amount: null },
        handedOver: false,
        clientKey: 'team-walk-in-0001',
      },
    });
    const first = await store.ownerOrders.getOrderDetail({ slug, orderId });
    const smaller = await store.ownerOrders.editOrder({
      slug,
      orderId,
      input: { version: first.version, payload: await walkIn(store, slug, 1) },
    });
    const change = first.totals.total - smaller.totals.total;
    clock.now = new Date(clock.now.getTime() + 60_000);
    await store.ownerOrders.recordGiveBack({ slug, orderId });
    clock.now = new Date(clock.now.getTime() + 60_000);
    const done = await store.ownerOrders.cancelOrder({ slug, orderId, reason: 'Out of buns' });
    expect(done.payments.map((p) => [p.kind, p.cause, p.amount])).toEqual([
      ['payment', null, first.totals.total],
      ['give_back', 'smaller_order', change],
      ['give_back', 'cancelled', smaller.totals.total],
    ]);
    const lines = (await allLines(store)).filter((l) => 'order' in l && l.order.id === orderId);
    expect(lines.map((l) => l.kind)).toEqual(['cancelled', 'give_back', 'order_changed']);
    const today = await store.ownerTeam.getActivityToday();
    expect(today.gaveBack).toBeGreaterThanOrEqual(change);
    expect(today.cancelled).toBeGreaterThanOrEqual(smaller.totals.total);
  });
});

describe('Team and payments over the API (T226)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const options = { baseUrl: 'https://api.test', getToken: async () => 'token' };
  const answer = (body: unknown) => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json(body));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('asks for the group and sends the cursor back as it came', async () => {
    const fetchMock = answer({ lines: [], next: null });
    const team = createApiOwnerTeamAdapter(options);
    await team.listActivity({ group: 'money', cursor: null });
    await team.listActivity({ group: 'all', cursor: '2026-12-27T04:00:00+08:00 a&b' });
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls[0]).toBe('https://api.test/owner/activity?group=money');
    await team.listActivity({ group: 'all', who: 'owner', cursor: null });
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain('?group=all&who=owner');
    expect(new URL(urls[1] ?? '').searchParams.get('cursor')).toBe('2026-12-27T04:00:00+08:00 a&b');
  });

  it('a payment and a give back carry the send-once key in the header, never in the body', async () => {
    const fetchMock = answer({
      paymentStatus: 'paid',
      paymentMethod: 'cash',
      paidAmount: 100,
      proofs: [],
    });
    const orders = createApiOwnerOrdersAdapter(options);
    const requestKey = '6a0e7f0e-6e0b-4a56-9a62-7f3d3c1b2a10';
    // Only the request matters here, not the answer.
    await orders
      .recordPayment({ slug: 's', orderId: 'o1', method: 'cash', amount: 100, requestKey })
      .catch(() => null);
    await orders.recordGiveBack({ slug: 's', orderId: 'o1', requestKey }).catch(() => null);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('Idempotency-Key')).toBe(requestKey);
      expect(String(init?.body ?? '')).not.toContain('requestKey');
    }
  });
});
