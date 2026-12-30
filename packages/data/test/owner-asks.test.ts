import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AskSchema,
  paidFromRows,
  returnAmount,
  type AskInput,
  type OwnerOrder,
  type ReturnPick,
} from '@smartapp/core';
import { createApiOwnerAsksAdapter } from '../src/adapters/api/owner-asks';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');
const slug = 'kanto-smash';

let open: ReturnType<typeof testStore> | null = null;
function shop(scenario: Partial<MockScenario> = {}) {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return open;
}
type Open = ReturnType<typeof shop>;

/** Jen, the cashier, taps her face on the counter's tablet. */
async function asCashier({ store }: Open) {
  await store.ownerTeam.useThisDevice({ name: 'Counter' });
  await store.staffDoor.login({ staffId: 'staff-jen', pin: '1357' });
}

/** The newest finished and paid order nothing came back of yet, with more than a cashier may give back alone. */
async function finished({ store }: Pick<Open, 'store'>, least = 20_000): Promise<OwnerOrder> {
  const orders = await store.ownerOrders.listOrders({ slug, from: '2026-12-01', to: '2026-12-29' });
  const found = orders.find(
    (o) =>
      o.status === 'completed' &&
      o.paymentStatus === 'paid' &&
      o.returnedAmount === 0 &&
      o.total > least,
  );
  if (!found) throw new Error('no finished order');
  return store.ownerOrders.getOrderDetail({ slug, orderId: found.id });
}
const all = (o: OwnerOrder): { picks: ReturnPick[]; amount: number } => {
  const picks = o.lines.map((l) => ({ lineId: l.id, qty: l.qty }));
  return { picks, amount: returnAmount(o.lines, o.totals.discount, new Map(), picks) ?? 0 };
};
const wholeOf = (o: OwnerOrder): AskInput => ({
  cause: 'returned',
  orderId: o.id,
  ...all(o),
  why: 'bad',
  method: 'cash',
});

beforeEach(() => open?.store.reset());
afterEach(() => {
  open?.store.reset();
  vi.unstubAllGlobals();
});

describe('a yes for big money on sample data (T230)', () => {
  it('the owner sees one promise, and a question only when asked for', async () => {
    const { store } = shop();
    expect((await store.ownerAsks.listAsks()).map((a) => a.status)).toEqual(['promised']);
    const waiting = await shop({ ask: 'waiting' }).store.ownerAsks.listAsks();
    expect(waiting.map((a) => a.status)).toEqual(['waiting', 'waiting', 'promised']);
    // One about items that came back, one about pesos off a sale that is not an order yet (T231).
    expect(new Set(waiting.map((a) => a.cause))).toEqual(new Set(['returned', 'discount']));
    for (const ask of waiting) expect(AskSchema.safeParse(ask).success).toBe(true);
  });

  it('a cashier asks, the manager says yes by themselves, and the money goes once', async () => {
    const now = shop();
    await asCashier(now);
    const { ownerAsks, ownerOrders } = now.store;
    const order = await finished(now);
    const input = wholeOf(order);
    const alone = { orderId: order.id, ...all(order), why: 'bad', method: 'cash' } as const;
    expect(await errorCode(ownerAsks.returnItems(alone))).toBe('over_limit');
    const ask = await ownerAsks.ask(input);
    expect(ask).toMatchObject({ status: 'waiting', by: { id: 'staff-jen' }, amount: input.amount });
    expect(await errorCode(ownerAsks.use({ id: ask.id }))).toBe('ask_ended');
    now.clock.now = new Date(mnl('2026-12-29 12:01'));
    expect(await ownerAsks.getAsk({ id: ask.id })).toMatchObject({
      status: 'yes',
      answer: { by: { role: 'manager' }, way: 'login' },
    });
    const after = await ownerAsks.use({ id: ask.id });
    expect(after).toMatchObject({ returnedAmount: input.amount, askId: null });
    expect(after.lines.every((l) => l.back === l.qty)).toBe(true);
    expect(after.payments.at(-1)).toMatchObject({
      cause: 'returned',
      yes: { kind: 'staff', person: { role: 'manager' } },
      back: { why: 'bad' },
    });
    // The rows still say what the order says.
    expect(paidFromRows(after.payments)).toMatchObject({
      paid: after.paidAmount,
      returned: input.amount,
    });
    expect(await errorCode(ownerAsks.use({ id: ask.id }))).toBe('ask_ended');
    expect(await errorCode(ownerAsks.ask(input))).toBe('order_changed');
    // Nothing of it counts against what Jen may still give back alone.
    expect(await ownerAsks.getLimit()).toEqual({ limit: 'small', givenAlone: 0 });
    expect(await errorCode(ownerOrders.recallOrder({ slug, orderId: order.id }))).toBe(
      'recall_expired',
    );
  });

  it('a no, a PIN beside them, and nobody at all', async () => {
    const no = shop({ ask: 'no' });
    await asCashier(no);
    const first = await no.store.ownerAsks.ask(wholeOf(await finished(no)));
    no.clock.now = new Date(mnl('2026-12-29 12:01'));
    expect(await no.store.ownerAsks.getAsk({ id: first.id })).toMatchObject({
      status: 'no',
      answer: { reply: 'was_used' },
    });

    const quiet = shop({ ask: 'quiet' });
    await asCashier(quiet);
    const { ownerAsks } = quiet.store;
    const order = await finished(quiet);
    const ask = await ownerAsks.ask(wholeOf(order));
    const helpers = await ownerAsks.listHelpers();
    expect(helpers.map((h) => [h.role, h.pin])).toEqual([
      ['owner', 'none'],
      ['manager', 'ready'],
    ]);
    const manager = helpers[1]?.id ?? '';
    expect(await errorCode(ownerAsks.pinYes({ id: ask.id, staffId: manager, pin: '0000' }))).toBe(
      'staff_pin_wrong',
    );
    const jen = { id: ask.id, staffId: 'staff-jen', pin: '1357' };
    expect(await errorCode(ownerAsks.pinYes(jen))).toBe('staff_pin_wrong');
    expect(await ownerAsks.pinYes({ id: ask.id, staffId: manager, pin: '2468' })).toMatchObject({
      status: 'yes',
      answer: { way: 'pin' },
    });

    quiet.clock.now = new Date(mnl('2026-12-29 12:20'));
    expect((await ownerAsks.getAsk({ id: ask.id })).status).toBe('ended');
    const again = await ownerAsks.ask(wholeOf(order));
    const promise = await ownerAsks.later({ id: again.id, sendTo: '0917 555 1234' });
    expect(promise).toMatchObject({ status: 'promised', sendTo: '+639175551234' });
    const owed = await quiet.store.ownerOrders.getOrderDetail({ slug, orderId: order.id });
    expect(owed.promises).toHaveLength(1);
    expect(owed.returnedAmount).toBe(0);
    expect(await errorCode(ownerAsks.ask(wholeOf(order)))).toBe('order_changed');
    expect(await errorCode(ownerAsks.sent({ id: again.id, method: 'gcash' }))).toBe('not_allowed');
  });

  it('the owner sends a promise once, and it is in Activity', async () => {
    const { store } = shop();
    const [promise] = await store.ownerAsks.listAsks();
    if (!promise?.order) throw new Error('no promise');
    const sent = await store.ownerAsks.sent({ id: promise.id, method: 'gcash' });
    expect(sent.status).toBe('sent');
    expect((await store.ownerAsks.sent({ id: promise.id, method: 'gcash' })).status).toBe('sent');
    const order = await store.ownerOrders.getOrderDetail({ slug, orderId: promise.order.id });
    expect(order.returnedAmount).toBe(promise.amount);
    expect(order.promises).toEqual([]);
    const { lines } = await store.ownerTeam.listActivity({ group: 'money', cursor: null });
    expect(lines[0]).toMatchObject({ kind: 'give_back', amount: promise.amount, method: 'gcash' });
  });

  it('a cancel with a promise: cancelled now, the money still owed', async () => {
    const now = shop({ ask: 'quiet' });
    await asCashier(now);
    const { ownerAsks, ownerOrders } = now.store;
    const orders = await ownerOrders.listOrders({ slug, open: true });
    const paid = orders.find((o) => o.paidAmount > 20_000 && o.status === 'preparing');
    if (!paid) throw new Error('no paid open order');
    expect(await errorCode(ownerOrders.cancelOrder({ slug, orderId: paid.id, reason: 'x' }))).toBe(
      'over_limit',
    );
    const about = { orderId: paid.id, amount: paid.paidAmount };
    const ask = await ownerAsks.ask({ cause: 'cancelled', ...about, reason: 'Out of buns' });
    await ownerAsks.later({ id: ask.id, sendTo: '09175551234' });
    const order = await ownerOrders.getOrderDetail({ slug, orderId: paid.id });
    expect(order).toMatchObject({ status: 'cancelled', paymentStatus: 'paid', refund: null });
    expect(order.promises[0]).toMatchObject({ cause: 'cancelled', amount: paid.paidAmount });
  });

  it('Starter keeps its promises, and asks nothing new', async () => {
    const { store } = shop({ plan: 'default' });
    const order = await finished({ store });
    expect(
      await errorCode(
        store.ownerAsks.returnItems({
          orderId: order.id,
          ...all(order),
          why: 'bad',
          method: 'cash',
        }),
      ),
    ).toBe('plan_needed');
    expect(await store.ownerAsks.listAsks()).toEqual([]);
  });
});

describe('the API adapter for asks', () => {
  it('sends the request key with money, and the PIN to the staff door', async () => {
    const calls: { url: string; method: string; key: string | null; body: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        key: new Headers(init.headers).get('Idempotency-Key'),
        body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
      });
      const answer = { status: 409, code: 'ask_ended', message: 'Over' };
      return new Response(JSON.stringify(answer), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const asks = createApiOwnerAsksAdapter({
      baseUrl: 'https://api.example.invalid',
      getToken: async () => null,
    });
    expect(await errorCode(asks.use({ id: 'a1', requestKey: 'key-1' }))).toBe('ask_ended');
    await errorCode(asks.pinYes({ id: 'a1', staffId: 's1', pin: '4821' }));
    await errorCode(asks.answer({ id: 'a1', yes: false, reply: 'call_me' }));
    await errorCode(asks.listAsks());
    expect(
      calls.map((c) => [c.method, c.url.replace('https://api.example.invalid', ''), c.key]),
    ).toEqual([
      ['POST', '/owner/asks/a1/use', 'key-1'],
      ['POST', '/staff/asks/a1/yes', null],
      ['POST', '/owner/asks/a1/answer', null],
      ['GET', '/owner/asks', null],
    ]);
    expect(calls[1]?.body).toEqual({ staffId: 's1', pin: '4821' });
    expect(calls[2]?.body).toEqual({ yes: false, reply: 'call_me' });
  });
});
