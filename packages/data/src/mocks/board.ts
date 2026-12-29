// The mock back end of the kitchen and packing screen (T228): the same tickets, ticks and answers as NestJS, read
// from the sample shop's own orders.
import {
  awaitsTransfer,
  boardItem,
  BoardSoldOutInputSchema,
  BoardStatusEnum,
  BoardStepInputSchema,
  CANCELLED_SHOWS_MINUTES,
  KitchenBoardSchema,
  LineMadeInputSchema,
  manilaDate,
  soldOutTodayUntil,
  usualMinutes,
  type BoardOrder,
  type ErrorCode,
  type KitchenBoard,
  type OrderStatus,
  type PlanTier,
} from '@smartapp/core';
import type { OwnerBoardAdapter } from '../adapters/types';
import type { OrderRecord, ShopState } from './state';
import { mockTeamBrowser } from './team-browser';

export interface BoardMockDeps {
  run: <T>(area: 'orders' | 'catalog', fn: () => T) => Promise<T>;
  runMenu: <T>(slug: string, save: (s: ShopState) => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  // The order as the Orders board shows it: its member's face and its last step.
  boardOrder: (s: ShopState, o: OrderRecord) => BoardOrder;
  advance: (s: ShopState, o: OrderRecord, to: OrderStatus) => void;
  recall: (o: OrderRecord) => void;
  persist: () => void;
  empty: () => boolean;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
}

const MAKING: readonly OrderStatus[] = ['placed', 'preparing', 'ready'];
const lineId = (o: OrderRecord, index: number) => `${o.id}:${o.version ?? 1}:${index}`;
const eventAt = (o: OrderRecord, status: OrderStatus) =>
  o.receipt.events.filter((e) => e.status === status).at(-1)?.at ?? null;

export function createBoardMock(deps: BoardMockDeps): OwnerBoardAdapter {
  const minutesSince = (at: string) => (deps.now().getTime() - Date.parse(at)) / 60_000;

  function board(s: ShopState): KitchenBoard {
    const now = deps.now();
    const orders = deps.empty() ? [] : s.orders;
    const shown = orders.filter((o) => {
      const status = o.receipt.status;
      if (awaitsTransfer(deps.boardOrder(s, o))) return false;
      if (MAKING.includes(status)) return true;
      const cancelled = status === 'cancelled' ? eventAt(o, 'cancelled') : null;
      return (
        cancelled !== null &&
        minutesSince(cancelled) < CANCELLED_SHOWS_MINUTES &&
        eventAt(o, 'ready') === null
      );
    });
    const today = manilaDate(now);
    const done = orders.flatMap((o) => {
      const ready = eventAt(o, 'ready');
      return ready && manilaDate(ready) === today ? [{ o, ready }] : [];
    });
    return KitchenBoardSchema.parse({
      at: now.toISOString(),
      tickets: shown
        .map((o) => {
          const b = deps.boardOrder(s, o);
          return {
            id: o.id,
            orderNo: b.orderNo,
            type: b.type,
            status: BoardStatusEnum.parse(b.status),
            customerName: b.customerName,
            customerAvatar: b.customerAvatar,
            placedAt: b.placedAt,
            scheduledAt: b.scheduledAt,
            dueAt: b.dueAt,
            startBy: b.startBy,
            lastStepAt: b.lastStepAt,
            changedAt: o.editedAt ?? null,
            note: o.receipt.note ?? '',
            lines: o.receipt.lines.map((l, i) => ({
              id: lineId(o, i),
              itemId: l.itemId,
              name: l.name,
              variantLabel: l.variantLabel,
              optionLabels: l.optionLabels,
              note: l.note,
              qty: l.qty,
              photo: s.shop.catalog.items.find((item) => item.id === l.itemId)?.photos[0] ?? null,
              madeAt: o.made?.[i]?.at ?? null,
            })),
          };
        })
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.orderNo - b.orderNo),
      today: {
        orders: done.length,
        minutes: usualMinutes(
          done.flatMap(({ o, ready }) => {
            const started = eventAt(o, 'preparing');
            return started ? [(Date.parse(ready) - Date.parse(started)) / 60_000] : [];
          }),
        ),
      },
    });
  }

  /** One request: the caller's own shop, on Pro. */
  async function withShop<T>(area: 'orders' | 'catalog', fn: (s: ShopState) => T): Promise<T> {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    return deps.run(area, () => {
      if (tier === 'starter') deps.fail('plan_needed', 403);
      return fn(deps.requireShop(slug));
    });
  }

  function making(s: ShopState, orderId: string): OrderRecord {
    const order = s.orders.find((o) => o.id === orderId) ?? deps.fail('not_found', 404);
    if (!MAKING.includes(order.receipt.status)) deps.fail('invalid_transition', 409);
    if (awaitsTransfer(deps.boardOrder(s, order))) deps.fail('not_paid', 409);
    return order;
  }

  function tick(o: OrderRecord, which: (index: number) => boolean, made: boolean): void {
    const at = deps.now().toISOString();
    const by = mockTeamBrowser()?.login?.person.id ?? null;
    o.made = o.receipt.lines.map((_, i) => {
      const was = o.made?.[i] ?? null;
      if (!which(i)) return was;
      return made ? (was ?? { at, by }) : null;
    });
  }

  return {
    getBoard: () => withShop('orders', board),

    setMade: ({ lineId: id, ...input }) =>
      withShop('orders', (s) => {
        const { made } = LineMadeInputSchema.parse(input);
        const order =
          s.orders.find((o) => o.receipt.lines.some((_, i) => lineId(o, i) === id)) ??
          deps.fail('not_found', 404);
        tick(making(s, order.id), (i) => lineId(order, i) === id, made);
        deps.persist();
        return board(s);
      }),

    step: ({ orderId, ...input }) =>
      withShop('orders', (s) => {
        const { to } = BoardStepInputSchema.parse(input);
        const order = making(s, orderId);
        if (order.receipt.status !== to) deps.advance(s, order, to);
        else if (to === 'ready') tick(order, () => true, true);
        deps.persist();
        return board(s);
      }),

    undo: ({ orderId }) =>
      withShop('orders', (s) => {
        const order = s.orders.find((o) => o.id === orderId) ?? deps.fail('not_found', 404);
        const status = order.receipt.status;
        if (status !== 'preparing' && status !== 'ready') deps.fail('recall_expired', 409);
        deps.recall(order);
        deps.persist();
        return board(s);
      }),

    listItems: () =>
      withShop('catalog', (s) =>
        s.shop.catalog.items
          .filter((i) => !deps.empty() && i.status === 'active')
          .map((i) => boardItem(i, deps.now())),
      ),

    setSoldOut: async ({ itemId, ...input }) => {
      const slug = await deps.ownerShop();
      const tier = await deps.tier(slug);
      return deps.runMenu(slug, (s) => {
        if (tier === 'starter') deps.fail('plan_needed', 403);
        const { soldOut, sizeIds } = BoardSoldOutInputSchema.parse(input);
        const item =
          s.shop.catalog.items.find((i) => i.id === itemId && i.status === 'active') ??
          deps.fail('not_found', 404);
        const ids = sizeIds ?? item.variants.map((v) => v.id);
        if (!ids.every((id) => item.variants.some((v) => v.id === id))) deps.fail('not_found', 404);
        const until = soldOutTodayUntil(s.shop.storefront, deps.now());
        for (const variant of item.variants) {
          if (!ids.includes(variant.id)) continue;
          // One that is marked already keeps the way it was marked.
          const out = boardItem({ ...item, variants: [variant] }, deps.now()).soldOut;
          if (out === soldOut) continue;
          variant.availability = soldOut ? 'sold_out_today' : 'available';
          variant.soldOutUntil = soldOut ? until : null;
        }
        return boardItem(item, deps.now());
      });
    },
  };
}
