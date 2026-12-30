// Points on sample data (T240): the same rules as the API's ledger, on the store's own state.
import {
  pointsFor,
  type LoyaltyUnit,
  type PointPrize,
  type PointsDraft,
  type PublicStampCard,
} from '@smartapp/core';
import { memberBalance } from './state.js';
import type { OrderRecord, ShopState } from './state.js';

type Fail = (code: 'item_unavailable' | 'plan_needed', status: number) => never;

/** Stamps in what the shop counts now: a tap at the counter is worth `perStamp` points. */
export function worth(card: PublicStampCard, stamps: number): { delta: number; unit: LoyaltyUnit } {
  const { points } = card;
  return points
    ? { delta: stamps * points.perStamp, unit: 'point' }
    : { delta: stamps, unit: 'stamp' };
}

/** What an order earns once it is done: one stamp, or its points. */
export function earnsOn(card: PublicStampCard, order: OrderRecord): number {
  const { subtotal, discount } = order.receipt.totals;
  return card.points ? pointsFor(card.points, subtotal - discount) : 1;
}

/** Changes the shop over with every member's balance, like `private.convert_loyalty`. */
function convert(s: ShopState, unit: LoyaltyUnit, perStamp: number, at: string): void {
  for (const member of s.members) {
    const balance = Math.max(0, memberBalance(member));
    const next = unit === 'point' ? balance * perStamp : Math.ceil(balance / perStamp);
    if (balance === 0 || next === balance) continue;
    member.ledger.push({
      kind: 'converted',
      delta: next - balance,
      unit,
      reasonCategory: null,
      orderNo: null,
      at,
    });
  }
}

export function savePoints(s: ShopState, draft: PointsDraft, at: string, fail: Fail): void {
  const card = s.shop.storefront.stampCard;
  const prizes = draft.prizes.map((p, i): PointPrize => {
    const item = s.shop.catalog.items.find((x) => x.id === p.itemId);
    if (p.kind === 'free_item') {
      const sold = item?.status === 'active' && item.variants.some((v) => v.id === p.variantId);
      if (!item || !sold) return fail('item_unavailable', 409);
    }
    return { ...p, id: p.id ?? `prize-${Date.parse(at)}-${i}`, image: item?.photos[0] ?? null };
  });
  const perStamp = card.points?.perStamp ?? draft.perStamp;
  if (!card.points) convert(s, 'point', perStamp, at);
  card.points = {
    pesosPerPoint: draft.pesosPerPoint,
    perStamp,
    prizes: prizes.sort((a, b) => a.points - b.points),
  };
}

export function backToStamps(s: ShopState, at: string): void {
  const card = s.shop.storefront.stampCard;
  if (!card.points) return;
  convert(s, 'stamp', card.points.perStamp, at);
  card.points = null;
}

/** Every size a prize gives away, on the stamp card or for points: it stays on the menu (M10). */
export function prizeSizes(card: PublicStampCard): { itemId: string; variantId: string }[] {
  const gifts = [card.reward, ...(card.points?.prizes ?? [])];
  return gifts.flatMap(({ kind, itemId, variantId }) =>
    kind === 'free_item' && itemId && variantId ? [{ itemId, variantId }] : [],
  );
}

/** Prizes to start with: a cheap item, money off, and something worth coming back for. */
export function samplePoints(s: ShopState): PointsDraft {
  const items = s.shop.catalog.items
    .filter((i) => i.status === 'active' && i.photos.length > 0)
    .sort((a, b) => a.basePrice - b.basePrice);
  const gift = (at: number, points: number): PointsDraft['prizes'] => {
    const item = items[Math.floor(items.length * at)];
    const size = item?.variants[0];
    if (!item || !size) return [];
    const title = `Free ${item.name}`.slice(0, 60);
    const base = { id: null, points, kind: 'free_item', amount: null, title } as const;
    return [{ ...base, itemId: item.id, variantId: size.id }];
  };
  return {
    pesosPerPoint: 50,
    perStamp: 10,
    prizes: [
      ...gift(0.1, 30),
      {
        id: null,
        points: 60,
        kind: 'discount',
        amount: 10_000,
        itemId: null,
        variantId: null,
        title: '₱100 off',
      },
      ...gift(0.7, 100),
    ],
  };
}
