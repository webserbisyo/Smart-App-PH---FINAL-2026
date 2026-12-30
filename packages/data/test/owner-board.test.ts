import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BoardItemSchema,
  boardLists,
  KitchenBoardSchema,
  type EditOrderInput,
  type KitchenBoard,
} from '@smartapp/core';
import { createApiOwnerBoardAdapter } from '../src/adapters/api/owner-board';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-30 12:00');

let open: ReturnType<typeof testStore> | null = null;
function shop(slug = 'kanto-smash', scenario: Partial<MockScenario> = {}) {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return { ...open, slug, board: open.store.ownerBoard, orders: open.store.ownerOrders };
}
beforeEach(() => open?.store.reset());
afterEach(() => {
  open?.store.reset();
  vi.unstubAllGlobals();
});

const ticketOf = (board: KitchenBoard, id: string) => {
  const ticket = board.tickets.find((t) => t.id === id);
  if (!ticket) throw new Error('the order is not on the board');
  return ticket;
};
const listsOf = (board: KitchenBoard) => boardLists(board.tickets, new Date(board.at));

describe('the kitchen and packing screen on sample data (T228)', () => {
  it.each(['kanto-smash', 'kape-juan', 'lola-remy', 'aqualinis', 'tala-apparel'])(
    '%s has something to make, and no price, phone or payment in the answer',
    async (slug) => {
      const board = KitchenBoardSchema.parse(await shop(slug).board.getBoard());
      expect(listsOf(board).open).toBeGreaterThan(0);
      expect(JSON.stringify(board)).not.toMatch(
        /price|total|phone|address|payment|paid|token|\+639/i,
      );
      // Every line of every order: a line that doesn't show is a line nobody makes.
      const orders = await open?.store.ownerOrders.listOrders({ slug, open: true });
      for (const t of board.tickets) {
        const order = orders?.find((o) => o.id === t.id);
        if (order) expect(t.lines).toHaveLength(order.lines.length + order.moreLines);
      }
    },
  );

  it('Starter gets plan_needed, a new shop an empty board and menu', async () => {
    const starter = shop('kanto-smash', { plan: 'default' }).board;
    expect(await errorCode(starter.getBoard())).toBe('plan_needed');
    expect(await errorCode(starter.listItems())).toBe('plan_needed');
    const { board } = shop('kanto-smash', { empty: true });
    expect((await board.getBoard()).tickets).toEqual([]);
    expect(await board.listItems()).toEqual([]);
  });

  it('ticks, starts, calls it ready and takes it back within 10 seconds', async () => {
    const { board, clock } = shop();
    const ticket = listsOf(await board.getBoard()).todo.find((t) => t.status === 'placed');
    if (!ticket) throw new Error('no new order');
    const first = ticket.lines[0]?.id ?? '';
    const madeAt = (b: KitchenBoard) =>
      ticketOf(b, ticket.id).lines.find((l) => l.id === first)?.madeAt;
    const once = madeAt(await board.setMade({ lineId: first, made: true }));
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect(once).toBe(new Date(NOW).toISOString());
    expect(madeAt(await board.setMade({ lineId: first, made: true }))).toBe(once);
    expect(madeAt(await board.setMade({ lineId: first, made: false }))).toBeNull();

    const before = (await board.getBoard()).today.orders;
    await board.step({ orderId: ticket.id, to: 'preparing' });
    // Another tablet a second later: no error, no second step.
    await board.step({ orderId: ticket.id, to: 'preparing' });
    clock.now = new Date(clock.now.getTime() + 6 * 60_000);
    const ready = await board.step({ orderId: ticket.id, to: 'ready' });
    expect(ready.today.orders).toBe(before + 1);
    clock.now = new Date(clock.now.getTime() + 9_000);
    const back = await board.undo({ orderId: ticket.id });
    expect(ticketOf(back, ticket.id).status).toBe('preparing');
    await board.step({ orderId: ticket.id, to: 'ready' });
    clock.now = new Date(clock.now.getTime() + 11_000);
    expect(await errorCode(board.undo({ orderId: ticket.id }))).toBe('recall_expired');
  });

  it('a cancelled order stays 15 minutes, and nobody can work on it', async () => {
    const { board, orders, clock, slug } = shop();
    const ticket = listsOf(await board.getBoard()).todo.find((t) => t.status === 'preparing');
    if (!ticket) throw new Error('nothing is being cooked');
    await orders.cancelOrder({ slug, orderId: ticket.id, reason: 'Customer called' });
    expect(ticketOf(await board.getBoard(), ticket.id).status).toBe('cancelled');
    expect(await errorCode(board.step({ orderId: ticket.id, to: 'ready' }))).toBe(
      'invalid_transition',
    );
    clock.now = new Date(clock.now.getTime() + 15 * 60_000);
    expect((await board.getBoard()).tickets.some((t) => t.id === ticket.id)).toBe(false);
  });

  it('an edit keeps the ticks of what did not change, also after Ready', async () => {
    const { board, orders, slug, store } = shop();
    const shopNow = await store.storefront.getStorefront({ slug });
    const [item, other] = (shopNow?.catalog.items ?? []).filter(
      (i) => i.status === 'active' && i.axes.length === 0 && i.optionGroupIds.length === 0,
    );
    if (!item || !other) throw new Error('no plain items');
    const line = (i: { id: string; variants: readonly { id: string }[] }, qty: number) => ({
      itemId: i.id,
      variantId: i.variants[0]?.id ?? '',
      optionIds: [],
      note: '',
      qty,
    });
    const payload = (lines: ReturnType<typeof line>[]): EditOrderInput['payload'] => ({
      type: 'pickup',
      scheduledAt: null,
      lines,
      customer: { kind: 'guest', name: 'Ben', phone: '0917 555 1234' },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: '',
      useReward: false,
      override: false,
    });
    const { orderId } = await orders.createOwnerOrder({
      slug,
      input: {
        payload: payload([line(item, 1)]),
        pay: { kind: 'unpaid', amount: null },
        handedOver: false,
        clientKey: crypto.randomUUID(),
      },
    });
    await board.step({ orderId, to: 'ready' });
    await orders.editOrder({
      slug,
      orderId,
      input: { version: 1, payload: payload([line(item, 1), line(other, 2)]) },
    });
    const changed = await board.getBoard();
    expect(ticketOf(changed, orderId).lines.map((l) => l.madeAt !== null)).toEqual([true, false]);
    expect(listsOf(changed).todo.some((t) => t.id === orderId)).toBe(true);
    const done = await board.step({ orderId, to: 'ready' });
    expect(listsOf(done).ready.some((t) => t.id === orderId)).toBe(true);
  });

  it('marks a size or the whole item sold out, and Activity says so', async () => {
    const { board, store } = shop('kape-juan');
    const items = (await board.listItems()).map((i) => BoardItemSchema.parse(i));
    const sized = items.find((i) => i.sizes.length > 1 && !i.soldOut);
    const plain = items.find((i) => i.sizes.length === 0 && !i.soldOut);
    if (!sized || !plain) throw new Error('no such items');
    const one = await board.setSoldOut({
      itemId: sized.id,
      soldOut: true,
      sizeIds: [sized.sizes[0]?.id ?? ''],
    });
    expect([one.soldOut, one.sizes[0]?.soldOut, one.sizes[1]?.soldOut]).toEqual([
      false,
      true,
      false,
    ]);
    expect((await board.setSoldOut({ itemId: plain.id, soldOut: true })).soldOut).toBe(true);
    const kinds = (await store.ownerTeam.listActivity({ group: 'menu', cursor: null })).lines.map(
      (l) => l.kind,
    );
    expect(kinds).toContain('item_sold_out');
    expect((await board.setSoldOut({ itemId: plain.id, soldOut: false })).soldOut).toBe(false);
    expect(await errorCode(board.setSoldOut({ itemId: 'nope', soldOut: true }))).toBe('not_found');
  });
});

describe('the NestJS adapter', () => {
  it('gives up on a connection that hangs, so the tablet says it is offline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const api = createApiOwnerBoardAdapter({ baseUrl: 'http://api', getToken: async () => null });
    const code = errorCode(api.getBoard());
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await code).toBe('offline');
    vi.useRealTimers();
  });

  it('calls the routes of docs/api.md', async () => {
    const calls: string[] = [];
    const answer = { at: NOW, tickets: [], today: { orders: 0, minutes: null } };
    const item = { id: 'a', name: 'A', photo: null, soldOut: true, byCount: false, sizes: [] };
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push(
        `${init.method} ${url.replace('http://api', '')} ${String(init.body ?? '')}`.trim(),
      );
      const body = url.endsWith('/items') ? [item] : url.endsWith('/sold-out') ? item : answer;
      return Promise.resolve(Response.json(body));
    });
    const api = createApiOwnerBoardAdapter({ baseUrl: 'http://api', getToken: async () => null });
    await api.getBoard();
    await api.setMade({ lineId: 'l1', made: true });
    await api.step({ orderId: 'o1', to: 'ready' });
    await api.undo({ orderId: 'o1' });
    await api.listItems();
    await api.setSoldOut({ itemId: 'a', soldOut: true, sizeIds: ['v1'] });
    expect(calls).toEqual([
      'GET /owner/board',
      'POST /owner/board/lines/l1 {"made":true}',
      'POST /owner/board/orders/o1/step {"to":"ready"}',
      'POST /owner/board/orders/o1/undo {}',
      'GET /owner/board/items',
      'PUT /owner/board/items/a/sold-out {"soldOut":true,"sizeIds":["v1"]}',
    ]);
  });
});
