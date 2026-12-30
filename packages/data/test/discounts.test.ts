import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AskSchema,
  balanceOf,
  defaultPicks,
  discountOff,
  type DiscountInput,
  type OrderPayment,
  type OwnerOrder,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { createApiOwnerOrdersAdapter } from '../src/adapters/api/owner-orders';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');
let open: ReturnType<typeof testStore> | null = null;
function shop(slug = 'kanto-smash', scenario: Partial<MockScenario> = {}) {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return open;
}
type Open = ReturnType<typeof shop>;

async function asCashier({ store }: Open, staffId = 'staff-jen') {
  await store.ownerTeam.useThisDevice({ name: 'Counter' });
  await store.staffDoor.login({ staffId, pin: '1357' });
}

async function sale(
  { store }: Open,
  discount: DiscountInput | null = null,
  slug = 'kanto-smash',
  qty = 3,
): Promise<OwnerOrderPayload> {
  const pub = await store.storefront.getStorefront({ slug });
  const { items = [], optionGroups = [] } = pub?.catalog ?? {};
  const item =
    items.find(
      (i) => i.optionGroupIds.length === 0 && i.variants[0]?.availability === 'available',
    ) ?? items.find((i) => i.status === 'active');
  if (!item) throw new Error('no item');
  const picks = defaultPicks(item, optionGroups, new Date(NOW));
  return {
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
    discount,
  };
}
let keys = 0;
async function charge(
  { store }: Open,
  payload: OwnerOrderPayload,
  { slug = 'kanto-smash', handedOver = true, paid = true } = {},
): Promise<OwnerOrder> {
  const made = await store.ownerOrders.createOwnerOrder({
    slug,
    input: {
      payload,
      pay: { kind: paid ? 'paid' : 'unpaid', amount: null },
      handedOver,
      clientKey: `discount-key-${++keys}`,
    },
  });
  return store.ownerOrders.getOrderDetail({ slug, orderId: made.orderId });
}

const senior = (idNo = '0419 2217', people = 2): DiscountInput => ({
  kind: 'cards',
  people,
  cards: [{ kind: 'senior', idNo, name: 'Lourdes Reyes' }],
});
const pesos = (amount: number, askId: string | null = null): DiscountInput => ({
  kind: 'pesos',
  amount,
  why: 'suki',
  askId,
});

beforeEach(() => open?.store.reset());
afterEach(() => {
  open?.store.reset();
  vi.unstubAllGlobals();
});

describe('a discount at the counter on sample data (T231)', () => {
  it('a senior card takes 20% off their own share, and only its last numbers show', async () => {
    const now = shop();
    const payload = await sale(now, senior());
    const q = await now.store.ownerOrders.quoteOwnerOrder({ slug: 'kanto-smash', payload });
    const off = discountOff({ kind: 'cards', percent: 20, people: 2, cards: 1 }, q.subtotal);
    expect(q).toMatchObject({ given: off, discount: off, total: q.subtotal - off });
    const order = await charge(now, payload);
    expect(order).toMatchObject({
      discountLabel: 'Senior discount',
      totals: { discount: off, total: q.subtotal - off },
      paidAmount: q.subtotal - off,
      given: {
        kind: 'cards',
        amount: off,
        people: 2,
        cards: [{ kind: 'senior', ending: '2217', name: 'Lourdes Reyes' }],
      },
    });
  });

  it('clothes have no card discount, Starter gives none, and support never does', async () => {
    const tala = shop('tala-apparel');
    const payload = await sale(tala, senior(), 'tala-apparel');
    expect(await errorCode(charge(tala, payload, { slug: 'tala-apparel' }))).toBe('invalid_input');
    const starter = shop('kanto-smash', { plan: 'active' });
    expect(await errorCode(charge(starter, await sale(starter, pesos(1_000))))).toBe('plan_needed');
  });

  it('a cashier takes a little off alone, and it uses up their day', async () => {
    const now = shop();
    await asCashier(now);
    await charge(now, await sale(now, pesos(15_000)));
    expect(await now.store.ownerAsks.getLimit()).toEqual({ limit: 'small', givenAlone: 15_000 });
    expect(await errorCode(charge(now, await sale(now, pesos(25_000), 'kanto-smash', 9)))).toBe(
      'over_limit',
    );
    // A card is the law: it needs no yes and never counts.
    await charge(now, await sale(now, senior('0419-2217', 1), 'kanto-smash', 9));
    expect(await now.store.ownerAsks.getLimit()).toMatchObject({ givenAlone: 15_000 });
  });

  it('more needs a yes for the sale on the screen, and the yes works once', async () => {
    const now = shop();
    await asCashier(now);
    const { ownerAsks, ownerOrders } = now.store;
    const payload = await sale(now, null, 'kanto-smash', 6);
    const q = await ownerOrders.quoteOwnerOrder({ slug: 'kanto-smash', payload });
    const question = {
      cause: 'discount' as const,
      amount: 30_000,
      why: 'suki' as const,
      orderId: null,
      sale: payload,
    };
    const ask = await ownerAsks.ask(question);
    expect(AskSchema.parse(ask)).toMatchObject({
      order: null,
      status: 'waiting',
      off: { from: q.subtotal, why: 'suki', member: null },
      items: [{ qty: 6 }],
    });
    const given = { ...payload, discount: pesos(30_000, ask.id) };
    expect(await errorCode(charge(now, given))).toBe('ask_ended');
    now.clock.now = new Date(mnl('2026-12-29 12:01'));
    expect(await ownerAsks.getAsk({ id: ask.id })).toMatchObject({ status: 'yes' });
    // Half the items: half as much comes off.
    const half = await sale(now, pesos(30_000, ask.id), 'kanto-smash', 3);
    expect((await ownerOrders.quoteOwnerOrder({ slug: 'kanto-smash', payload: half })).given).toBe(
      15_000,
    );
    // The yes was for these pesos and this reason.
    const more = { ...payload, discount: { ...pesos(31_000, ask.id) } };
    expect(await errorCode(charge(now, more))).toBe('ask_ended');
    const order = await charge(now, given);
    expect(order.given).toMatchObject({
      kind: 'pesos',
      amount: 30_000,
      yes: { kind: 'staff', person: { role: 'manager' } },
    });
    expect(await errorCode(charge(now, given))).toBe('ask_ended');
    expect(await ownerAsks.getAsk({ id: ask.id })).toMatchObject({
      status: 'used',
      order: { id: order.id },
    });
    expect(await ownerAsks.getLimit()).toMatchObject({ givenAlone: 0 });
  });

  it('on an open order: put on, worked out again by an edit, and taken off', async () => {
    const now = shop();
    const slug = 'kanto-smash';
    const { ownerOrders } = now.store;
    const order = await charge(now, await sale(now), { handedOver: false, paid: false });
    const set = (o: OwnerOrder, discount: DiscountInput | null) =>
      ownerOrders.setDiscount({ slug, orderId: o.id, input: { version: o.version, discount } });
    const on = await set(order, senior('0419-2217', 1));
    const off = discountOff(
      { kind: 'cards', percent: 20, people: 1, cards: 1 },
      order.totals.total,
    );
    expect(on.totals).toMatchObject({ discount: off, total: order.totals.total - off });
    expect(on.messages.at(-1)).toMatchObject({ kind: 'changed' });
    expect(await errorCode(set(order, null))).toBe('order_changed');

    const smaller = { ...(await sale(now, null, slug, 1)), discount: null };
    const edited = await ownerOrders.editOrder({
      slug,
      orderId: order.id,
      input: { version: on.version, payload: smaller },
    });
    expect(edited.given?.amount).toBe(
      discountOff({ kind: 'cards', percent: 20, people: 1, cards: 1 }, edited.totals.subtotal),
    );
    expect(
      await errorCode(
        ownerOrders.editOrder({
          slug,
          orderId: order.id,
          input: { version: edited.version, payload: { ...smaller, discount: pesos(100) } },
        }),
      ),
    ).toBe('invalid_input');
    const none = await set(edited, null);
    expect(none).toMatchObject({ given: null, discountLabel: null, totals: { discount: 0 } });
  });

  it('pesos off a paid order: their yes is the yes to exactly that change too', async () => {
    const now = shop();
    const slug = 'kanto-smash';
    await asCashier(now);
    const { ownerAsks, ownerOrders } = now.store;
    const order = await charge(now, await sale(now, null, slug, 6), { handedOver: false });
    const about = { cause: 'discount', orderId: order.id, sale: null, why: 'sorry' } as const;
    const ask = await ownerAsks.ask({ ...about, amount: 30_000 });
    expect(ask).toMatchObject({ order: { id: order.id }, off: { from: order.totals.total } });
    expect(await errorCode(ownerAsks.later({ id: ask.id, sendTo: '0917 555 0142' }))).toBe(
      'invalid_transition',
    );
    now.clock.now = new Date(mnl('2026-12-29 12:01'));
    const after = await ownerAsks.use({ id: ask.id });
    expect(balanceOf({ total: after.totals.total, paidAmount: after.paidAmount }).back).toBe(
      30_000,
    );
    now.clock.now = new Date(mnl('2026-12-29 12:02'));
    await ownerOrders.recordGiveBack({ slug, orderId: order.id });
    const done = await ownerOrders.getOrderDetail({ slug, orderId: order.id });
    const rows: OrderPayment[] = done.payments;
    expect(rows.at(-1)).toMatchObject({
      cause: 'smaller_order',
      amount: 30_000,
      yes: { kind: 'staff', person: { role: 'manager' } },
    });
  });

  it('Activity says who gave it, on which card, and where the same card was used that day', async () => {
    const now = shop();
    const { ownerTeam } = now.store;
    const before = await ownerTeam.getActivityToday();
    const one = await charge(now, await sale(now, senior('7700-1234')));
    now.clock.now = new Date(mnl('2026-12-29 12:05'));
    const two = await charge(now, await sale(now, senior('77001234')));
    now.clock.now = new Date(mnl('2026-12-29 12:06'));
    const { lines } = await ownerTeam.listActivity({ group: 'money', who: null, cursor: null });
    expect(lines[0]).toMatchObject({
      kind: 'discount',
      order: { id: two.id },
      amount: two.totals.discount,
      cards: [{ ending: '1234', name: 'Lourdes Reyes' }],
      why: null,
      yes: null,
      again: 1,
    });
    const today = await ownerTeam.getActivityToday();
    expect(today.discounts - before.discounts).toBe(one.totals.discount + two.totals.discount);
    expect(today.discountsTimes - before.discountsTimes).toBe(2);
  });
});

describe('the API adapter', () => {
  it('puts a discount on an order with one call', async () => {
    const now = shop();
    const order = await charge(now, await sale(now, senior()));
    const calls: [string, RequestInit | undefined][] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify(order), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const api = createApiOwnerOrdersAdapter({
      baseUrl: 'https://api.test',
      getToken: async () => null,
    });
    const input = { version: 2, discount: senior() };
    await api.setDiscount({ slug: 'kanto-smash', orderId: 'order-1', input });
    expect(calls[0]?.[0]).toBe('https://api.test/owner/orders/order-1/discount');
    expect(calls[0]?.[1]?.method).toBe('PUT');
    expect(JSON.parse(String(calls[0]?.[1]?.body))).toEqual(input);
  });
});
