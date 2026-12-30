import { describe, expect, it } from 'vitest';
import { storageKey } from '../src/device-storage';
import { ApiRequestError } from '../src/api-client';
import {
  createSavedNewOrderStore,
  planSavedNewOrder,
  refusedForSure,
  SAVED_NEW_ORDER_MAX_MS,
  type NewOrderDraft,
  type SavedNewOrder,
} from '../src/saved-new-order';
import { errorCode, mnl, testStore } from './helpers.js';

const slug = 'kanto-smash';
const NOW = new Date(mnl('2026-10-26 12:00'));
const HOUR = 3_600_000;

const draft: NewOrderDraft = {
  lines: [
    {
      itemId: 'ks-classic-smash',
      variantId: 'ks-classic-smash--single',
      optionIds: [],
      note: '',
      qty: 2,
    },
  ],
  customer: { kind: 'guest', name: 'Ana', phone: '' },
  type: 'walk_in',
  scheduledAt: null,
  later: false,
  addressLine: '',
  landmark: '',
  zoneId: null,
  deliveryFee: 0,
  paymentMethod: 'cash',
  paymentAccountId: null,
  note: '',
  useReward: false,
  override: false,
  paidKind: 'paid',
  partAmount: 0,
  handedOver: false,
  discount: null,
  voucherCode: null,
  asking: null,
};

function saved(over: Partial<SavedNewOrder> = {}, ageMs = HOUR): SavedNewOrder {
  const at = new Date(NOW.getTime() - ageMs).toISOString();
  return {
    clientKey: 'key-0000-0175',
    tabId: 'tab-a',
    status: 'editing',
    step: 'final',
    draft,
    savedAt: at,
    sentAt: null,
    ...over,
  };
}

/** A copy saved before discounts (T231) has no fields for one. */
const beforeDiscounts = (order: SavedNewOrder) => {
  const old: Record<string, unknown> = { ...order.draft };
  delete old.discount;
  delete old.asking;
  delete old.voucherCode;
  return { ...order, draft: old };
};

function mapBackend() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('New order saved copy (T175)', () => {
  it('starts fresh with no copy, and brings back one being made with its key on a reload of the same tab', () => {
    expect(planSavedNewOrder(null, 'tab-a', NOW)).toEqual({ kind: 'fresh', drop: false });
    const copy = saved();
    expect(planSavedNewOrder(copy, 'tab-a', NOW)).toEqual({
      kind: 'restore',
      saved: copy,
      keepKey: true,
    });
  });

  it('another tab takes the copy with its own key, so two tabs never send with one key', () => {
    const plan = planSavedNewOrder(saved(), 'tab-b', NOW);
    expect(plan.kind === 'restore' && plan.keepKey).toBe(false);
  });

  it('a day-old copy that was never sent goes quietly', () => {
    expect(planSavedNewOrder(saved({}, SAVED_NEW_ORDER_MAX_MS + 1), 'tab-a', NOW)).toEqual({
      kind: 'fresh',
      drop: true,
    });
  });

  it('a copy cut off while sending goes again with the same key, from any tab', () => {
    const copy = saved({
      status: 'sending',
      sentAt: new Date(NOW.getTime() - 5_000).toISOString(),
    });
    expect(planSavedNewOrder(copy, 'tab-b', NOW)).toEqual({ kind: 'resend', saved: copy });
  });

  it('a sending copy over a day old is never dropped: it waits for the owner', () => {
    const old = new Date(NOW.getTime() - SAVED_NEW_ORDER_MAX_MS - HOUR).toISOString();
    const copy = saved({ status: 'sending', sentAt: old, savedAt: old });
    expect(planSavedNewOrder(copy, 'tab-a', NOW)).toEqual({ kind: 'expired', saved: copy });
  });

  it('only a refusal from the server counts as not made', () => {
    const refused = new ApiRequestError({ status: 409, code: 'out_of_stock', message: '' });
    const offline = new ApiRequestError({ status: 0, code: 'offline', message: '' });
    const broken = new ApiRequestError({ status: 503, code: 'unknown', message: '' });
    expect(refusedForSure(refused)).toBe(true);
    expect(refusedForSure(offline)).toBe(false);
    expect(refusedForSure(broken)).toBe(false);
    expect(refusedForSure(new Error('aborted'))).toBe(false);
  });

  it('keeps the copy per shop on the phone, and drops a damaged one', () => {
    const backend = mapBackend();
    const store = createSavedNewOrderStore(backend);
    const copy = saved({ status: 'sending', sentAt: NOW.toISOString() });
    store.write(slug, copy);
    expect(createSavedNewOrderStore(backend).read(slug)).toEqual(copy);
    expect(store.read('tala-apparel')).toBeNull();

    backend.map.set(
      storageKey('newOrder', slug),
      JSON.stringify({ v: 1, data: { ...copy, clientKey: '' } }),
    );
    expect(createSavedNewOrderStore(backend).read(slug)).toBeNull();
    expect(backend.map.has(storageKey('newOrder', slug))).toBe(false);
  });

  it('a copy kept before discounts (T231) comes back with none', () => {
    const backend = mapBackend();
    backend.map.set(
      storageKey('newOrder', slug),
      JSON.stringify({ v: 1, data: beforeDiscounts(saved()) }),
    );
    const back = createSavedNewOrderStore(backend).read(slug);
    expect(back?.draft).toMatchObject({ discount: null, asking: null, voucherCode: null });
  });

  it('a copy kept before the T185 steps comes back on the matching step', () => {
    const backend = mapBackend();
    for (const [old, now] of [
      ['details', 'cart'],
      ['pay', 'final'],
    ] as const) {
      backend.map.set(
        storageKey('newOrder', slug),
        JSON.stringify({ v: 1, data: { ...saved(), step: old } }),
      );
      expect(createSavedNewOrderStore(backend).read(slug)?.step).toBe(now);
    }
  });

  it('sending the same order again after a reload makes it once', async () => {
    const { store } = testStore(NOW.toISOString());
    const shop = await store.storefront.getStorefront({ slug });
    const item = shop?.catalog.items.find(
      (i) => i.variants.length === 1 && i.optionGroupIds.length === 0 && !i.variants[0]?.soldOut,
    );
    const variant = item?.variants[0];
    if (!item || !variant) throw new Error('need a simple item');
    const input = {
      payload: {
        type: 'walk_in' as const,
        scheduledAt: null,
        lines: [{ itemId: item.id, variantId: variant.id, optionIds: [], note: '', qty: 1 }],
        customer: { kind: 'guest' as const, name: 'Reload test', phone: '0917 555 0175' },
        delivery: null,
        deliveryFee: null,
        paymentMethod: 'cash' as const,
        paymentAccountId: null,
        note: null,
        useReward: false,
        override: false,
      },
      pay: { kind: 'paid' as const, amount: null },
      handedOver: false,
      clientKey: 'reload-key-0175',
    };
    const first = await store.ownerOrders.createOwnerOrder({ slug, input });
    // The answer never reached the page; after the reload the saved copy goes again with its key.
    const again = await store.ownerOrders.createOwnerOrder({ slug, input });
    expect(again).toEqual(first);
    // No second order was made: the next new order takes the very next number.
    const next = await store.ownerOrders.createOwnerOrder({
      slug,
      input: { ...input, clientKey: 'reload-key-0177' },
    });
    expect(next.orderNo).toBe(first.orderNo + 1);
    // A refusal makes nothing (and the copy goes back to being made).
    expect(
      await errorCode(
        store.ownerOrders.createOwnerOrder({
          slug,
          input: { ...input, clientKey: 'reload-key-0176', pay: { kind: 'part', amount: 0 } },
        }),
      ),
    ).toBe('invalid_input');
  });
});
