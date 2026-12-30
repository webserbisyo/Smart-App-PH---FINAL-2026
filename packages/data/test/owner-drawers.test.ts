import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defaultPicks,
  drawerGap,
  type CashOutWhy,
  type DrawersPage,
  type OwnerOrder,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { createApiOwnerDrawersAdapter } from '../src/adapters/api/owner-drawers';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');

let open: ReturnType<typeof testStore> | null = null;
function shop(scenario: Partial<MockScenario> = {}, slug = 'kanto-smash') {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return open;
}
type Open = ReturnType<typeof shop>;
const later = ({ clock }: Open, minutes: number) => {
  clock.now = new Date(clock.now.getTime() + minutes * 60_000);
};

/** Jen, the cashier, taps her face on the counter's tablet. */
async function asCashier({ store }: Open) {
  await store.ownerTeam.useThisDevice({ name: 'Counter' });
  await store.staffDoor.login({ staffId: 'staff-jen', pin: '1357' });
}

let keys = 0;
const key = () => `drawer-key-${++keys}`;
const drawerOf = (page: DrawersPage) => {
  if (!page.open) throw new Error('no open drawer');
  return page.open;
};

/** One walk-in sale in cash, or paid another way. */
async function sale(
  { store }: Open,
  paymentMethod: OwnerOrderPayload['paymentMethod'] = 'cash',
  slug = 'kanto-smash',
): Promise<OwnerOrder> {
  const pub = await store.storefront.getStorefront({ slug });
  const { items = [], optionGroups = [] } = pub?.catalog ?? {};
  const item = items.find(
    (i) => i.optionGroupIds.length === 0 && i.variants[0]?.availability === 'available',
  );
  if (!item) throw new Error('no item');
  const picks = defaultPicks(item, optionGroups, new Date(NOW));
  const made = await store.ownerOrders.createOwnerOrder({
    slug,
    input: {
      payload: {
        type: 'walk_in',
        scheduledAt: null,
        lines: [{ itemId: item.id, ...picks, note: '', qty: 1 }],
        customer: { kind: 'guest', name: '', phone: null },
        delivery: null,
        deliveryFee: null,
        paymentMethod,
        paymentAccountId: null,
        note: null,
        useReward: false,
        override: false,
        discount: null,
      },
      pay: { kind: 'paid', amount: null },
      handedOver: true,
      clientKey: key(),
    },
  });
  return store.ownerOrders.getOrderDetail({ slug, orderId: made.orderId });
}

const takeOut = (
  { store }: Open,
  id: string,
  amount: number,
  askId: string | null = null,
  why: CashOutWhy = 'supplies',
) =>
  store.ownerDrawers.moveCash({
    id,
    kind: 'out',
    amount,
    why,
    note: null,
    askId,
    requestKey: key(),
  });

beforeEach(() => open?.store.reset());
afterEach(() => {
  open?.store.reset();
  vi.unstubAllGlobals();
});

describe('the cash drawer on sample data (T232)', () => {
  it('a sample shop has one open, one that was short and one with extra', async () => {
    const { store } = shop();
    const page = await store.ownerDrawers.listDrawers({ cursor: null });
    expect(drawerOf(page).by).toMatchObject({ kind: 'staff', person: { id: 'staff-jen' } });
    expect(page.drawers).toHaveLength(6);
    expect(page.look.map(drawerGap)).toEqual([-5_000]);
    expect(page.lately).toEqual({ counted: 6, exact: 4 });
    expect(page.loose).toEqual({ amount: 0, times: 0 });
    const day = await store.ownerDrawers.getDrawer({ id: page.look[0]?.id ?? '' });
    expect(day.sums).toMatchObject({ movedOut: 15_000 });
    expect(day.moves).toHaveLength(1);
  });

  it('a shop that sells things has its own people in it, and an empty one has none', async () => {
    const page = await shop({}, 'tala-apparel').store.ownerDrawers.listDrawers({ cursor: null });
    expect(page.drawers.length).toBeGreaterThan(0);
    expect(drawerOf(page).by).toMatchObject({ kind: 'staff' });
    open?.store.reset();
    const none = await shop({ empty: true }).store.ownerDrawers.listDrawers({ cursor: null });
    expect(none).toMatchObject({ open: null, drawers: [], look: [], streak: null });
  });

  it('is part of Pro', async () => {
    const { store } = shop({ plan: 'starter' });
    expect(await errorCode(store.ownerDrawers.getMyDrawer())).toBe('plan_needed');
  });

  it('cash of a sale goes in it, GCash does not', async () => {
    const now = shop();
    const before = drawerOf(await now.store.ownerDrawers.listDrawers({ cursor: null })).shouldBe;
    const cash = await sale(now);
    await sale(now, 'gcash');
    const after = drawerOf(await now.store.ownerDrawers.listDrawers({ cursor: null })).shouldBe;
    expect((after ?? 0) - (before ?? 0)).toBe(cash.totals.total);
  });

  it('a cashier never sees what should be inside, and may not open the owner’s list', async () => {
    const now = shop();
    await asCashier(now);
    const mine = await now.store.ownerDrawers.getMyDrawer();
    expect(mine.counts).toBe(true);
    expect(mine.open).toMatchObject({ mine: true, again: false });
    expect(JSON.stringify(mine)).not.toContain('shouldBe');
    expect(await errorCode(now.store.ownerDrawers.listDrawers({ cursor: null }))).toBe(
      'not_allowed',
    );
  });

  it('a wrong count asks once more, the next one closes it, and the owner has to look', async () => {
    const now = shop();
    const { shouldBe, id } = drawerOf(await now.store.ownerDrawers.listDrawers({ cursor: null }));
    const wrong = { id, counted: (shouldBe ?? 0) - 10_000, takeOver: false };
    const count = (input: typeof wrong) =>
      now.store.ownerDrawers.countDrawer({ ...input, requestKey: key() });
    expect(await count(wrong)).toEqual({ result: 'again', streak: 0 });
    expect((await now.store.ownerDrawers.getMyDrawer()).open?.again).toBe(true);
    expect(await count(wrong)).toEqual({ result: 'off', streak: 0 });
    expect(await errorCode(count(wrong))).toBe('drawer_closed');
    const page = await now.store.ownerDrawers.listDrawers({ cursor: null });
    expect(page.open).toBeNull();
    expect(page.look[0]).toMatchObject({ id, firstCount: wrong.counted });
    expect((await now.store.ownerDrawers.lookAtDrawer({ id })).looked).toMatchObject({
      by: { kind: 'owner' },
    });
    expect((await now.store.ownerDrawers.listDrawers({ cursor: null })).look).toHaveLength(1);
    // The next one starts with a count, and only one can be open.
    const start = () => now.store.ownerDrawers.openDrawer({ opening: 50_000, requestKey: key() });
    expect((await start()).open).toMatchObject({ mine: true });
    expect(await errorCode(start())).toBe('drawer_open');
  });

  it('taking over closes one and opens the next with the same cash', async () => {
    const now = shop();
    const page = await now.store.ownerDrawers.listDrawers({ cursor: null });
    const { shouldBe, id } = drawerOf(page);
    later(now, 1);
    expect(
      await now.store.ownerDrawers.countDrawer({
        id,
        counted: shouldBe ?? 0,
        takeOver: true,
        requestKey: key(),
      }),
    ).toEqual({ result: 'exact', streak: 2 });
    const next = drawerOf(await now.store.ownerDrawers.listDrawers({ cursor: null }));
    expect(next).toMatchObject({ by: { kind: 'owner' }, opening: shouldBe, shouldBe });
    expect(next.before?.counted).toBe(shouldBe);
  });

  it('a cashier takes a little out alone, and asks for more; the yes is only for that', async () => {
    const now = shop();
    await asCashier(now);
    const id = (await now.store.ownerDrawers.getMyDrawer()).open?.id ?? '';
    await takeOut(now, id, 5_000);
    // It counts with what Jen gives back.
    expect((await now.store.ownerAsks.getLimit()).givenAlone).toBe(5_000);
    expect(await errorCode(takeOut(now, id, 60_000))).toBe('over_limit');
    const asked = await now.store.ownerAsks.ask({
      cause: 'cash_out',
      amount: 60_000,
      why: 'rider',
      note: null,
      requestKey: key(),
    });
    expect(asked).toMatchObject({ order: null, take: { why: 'rider', note: null } });
    expect(await errorCode(takeOut(now, id, 60_000, asked.id, 'rider'))).toBe('ask_ended');
    await now.store.ownerAsks.pinYes({ id: asked.id, staffId: 'staff-mika', pin: '2468' });
    expect(await errorCode(takeOut(now, id, 60_000, asked.id, 'supplies'))).toBe('ask_ended');
    later(now, 1);
    const mine = await takeOut(now, id, 60_000, asked.id, 'rider');
    expect(mine.lines[0]).toMatchObject({ kind: 'cash_out', amount: 60_000 });
    expect(await errorCode(takeOut(now, id, 60_000, asked.id, 'rider'))).toBe('ask_ended');
  });

  it('Activity adds up what was spent, never what went to the safe', async () => {
    const now = shop();
    const before = await now.store.ownerTeam.getActivityToday();
    const { id } = drawerOf(await now.store.ownerDrawers.listDrawers({ cursor: null }));
    await takeOut(now, id, 100_000, null, 'safe');
    await takeOut(now, id, 7_500, null, 'rider');
    const after = await now.store.ownerTeam.getActivityToday();
    expect(after.cashOut - before.cashOut).toBe(7_500);
    expect(after.cashOutTimes - before.cashOutTimes).toBe(1);
    const lines = await now.store.ownerTeam.listActivity({
      group: 'money',
      who: undefined,
      cursor: null,
    });
    expect(lines.lines.slice(0, 2).map((l) => l.kind)).toEqual(['cash_out', 'cash_out']);
  });

  it('one that was forgotten closes without a count, and says so', async () => {
    const { store } = shop();
    const { id } = drawerOf(await store.ownerDrawers.listDrawers({ cursor: null }));
    const closed = await store.ownerDrawers.skipDrawer({ id });
    expect(closed).toMatchObject({ counted: null, closedBy: { kind: 'owner' } });
    expect((await store.ownerDrawers.listDrawers({ cursor: null })).look[0]?.id).toBe(id);
  });
});

describe('the cash drawer on NestJS (T232)', () => {
  it('asks the addresses of api.md, and cash carries a key', async () => {
    const calls: { url: string; method: string; body: unknown; key: string | null }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
        key: new Headers(init?.headers).get('Idempotency-Key'),
      });
      return new Response(
        JSON.stringify({ status: 409, code: 'drawer_closed', message: 'Closed' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const drawers = createApiOwnerDrawersAdapter({
      baseUrl: 'https://api.example.invalid',
      getToken: async () => null,
    });
    const count = { id: 'd1', counted: 500, takeOver: false, requestKey: 'key-1' };
    expect(await errorCode(drawers.countDrawer(count))).toBe('drawer_closed');
    await errorCode(drawers.openDrawer({ opening: 100, requestKey: 'key-2' }));
    await errorCode(drawers.listDrawers({ cursor: 'a+b' }));
    await errorCode(drawers.skipDrawer({ id: 'd1' }));
    expect(
      calls.map((c) => [c.method, c.url.replace('https://api.example.invalid', ''), c.key]),
    ).toEqual([
      ['POST', '/owner/drawers/d1/count', 'key-1'],
      ['POST', '/owner/drawer', 'key-2'],
      ['GET', '/owner/drawers?cursor=a%2Bb', null],
      ['POST', '/owner/drawers/d1/skip', null],
    ]);
    expect(calls[0]?.body).toEqual({ counted: 500, takeOver: false });
  });
});
