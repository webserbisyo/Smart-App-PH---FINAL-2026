import { afterEach, describe, expect, it } from 'vitest';
import {
  addDays,
  defaultPicks,
  manilaDate,
  returnAmount,
  type OwnerOrderPayload,
  type VoucherInput,
} from '@smartapp/core';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, pickupPayload, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');
const FIFTY: VoucherInput = {
  code: 'KANTO50',
  gives: { kind: 'pesos', amount: 5_000 },
  minOrder: 0,
  who: 'all',
  eachMax: 1,
  totalMax: null,
  lastDay: null,
};

function shop(slug: string, plan: 'pro' | 'default' = 'pro') {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  return testStore(NOW, { plan });
}
type Store = ReturnType<typeof shop>['store'];

async function item(store: Store, slug: string) {
  const pub = await store.storefront.getStorefront({ slug });
  const { items = [], optionGroups = [] } = pub?.catalog ?? {};
  const open = items.filter((i) => i.variants[0]?.availability === 'available');
  const found = open.find((i) => i.optionGroupIds.length === 0) ?? open[0];
  if (!found) throw new Error('no item');
  const { variantId, optionIds } = defaultPicks(found, optionGroups, new Date(NOW));
  return { itemId: found.id, variantId, optionIds, note: '' };
}

describe.each(['kanto-smash', 'tala-apparel'])('vouchers on sample data (T241), %s', (slug) => {
  afterEach(() => setMockOwnerSlug(null));

  it('a shop on Pro has sample ones whose numbers add up', async () => {
    const { store } = shop(slug);
    const page = await store.ownerVouchers.listVouchers();
    expect(page.vouchers).toHaveLength(3);
    const used = page.vouchers.filter((v) => v.used > 0);
    expect(used.length).toBeGreaterThan(0);
    for (const v of used) expect(v.gave).toBeGreaterThan(0);
    expect(page.lately.length).toBeGreaterThan(0);
    const { store: starter } = shop(slug, 'default');
    expect(await errorCode(starter.ownerVouchers.listVouchers())).toBe('plan_needed');
  });

  it('a customer uses one once, and a cancelled order gives it back', async () => {
    const { store } = shop(slug);
    await store.ownerVouchers.createVoucher({ input: { ...FIFTY, code: ' kanto 50' } });
    expect(await errorCode(store.ownerVouchers.createVoucher({ input: FIFTY }))).toBe(
      'voucher_code_taken',
    );
    const payload = pickupPayload([{ ...(await item(store, slug)), qty: 3 }], {
      voucherCode: 'kanto50',
    });
    const q = await store.storefront.quoteOrder({ slug, payload });
    expect(q).toMatchObject({ discount: 5_000, voucher: { code: 'KANTO50', amount: 5_000 } });
    const placed = await store.storefront.placeOrder({ slug, payload, clientKey: 'voucher-key-1' });
    const receipt = await store.storefront.getOrder({ slug, token: placed.token });
    expect(receipt.voucher).toMatchObject({ code: 'KANTO50', title: '₱50 off' });
    const again = () =>
      store.storefront.placeOrder({ slug, payload, clientKey: `voucher-key-${Math.random()}` });
    expect(await errorCode(again())).toBe('voucher_once');
    await store.ownerOrders.cancelOrder({ slug, orderId: placed.orderId, reason: 'Test' });
    expect(await errorCode(again())).toBe('no error');
  });

  it('at the counter: it needs to know who, and a discount takes its place', async () => {
    const { store } = shop(slug);
    await store.ownerVouchers.createVoucher({ input: FIFTY });
    const line = { ...(await item(store, slug)), qty: 3 };
    const payload: OwnerOrderPayload = {
      type: 'walk_in',
      scheduledAt: null,
      lines: [line],
      customer: { kind: 'guest', name: 'Bea', phone: null },
      delivery: null,
      deliveryFee: null,
      paymentMethod: 'cash',
      paymentAccountId: null,
      note: null,
      useReward: false,
      override: false,
      voucherCode: 'KANTO50',
    };
    const nobody = await store.ownerOrders.quoteOwnerOrder({ slug, payload });
    expect(nobody.problems.map((p) => p.code)).toEqual(['voucher_who']);
    const input = {
      payload: {
        ...payload,
        customer: { kind: 'guest' as const, name: 'Bea', phone: '09175550111' },
      },
      pay: { kind: 'unpaid' as const, amount: null },
      handedOver: false,
      clientKey: 'voucher-counter-1',
    };
    const { orderId } = await store.ownerOrders.createOwnerOrder({ slug, input });
    const o = await store.ownerOrders.getOrderDetail({ slug, orderId });
    expect(o.totals.discount).toBe(5_000);
    const swapped = await store.ownerOrders.setDiscount({
      slug,
      orderId,
      input: {
        version: o.version,
        discount: { kind: 'pesos', amount: 1_000, why: 'suki', askId: null },
      },
    });
    expect(swapped.voucher).toBeNull();
    expect(swapped.totals.discount).toBe(1_000);
    expect(swapped.totals.total).toBe(o.totals.subtotal - 1_000);
  });

  it('a free item: its money never goes back, and the menu keeps it while it is given away', async () => {
    const { store } = shop(slug);
    const line = await item(store, slug);
    const gives = { kind: 'item' as const, itemId: line.itemId, variantId: line.variantId };
    const page = await store.ownerVouchers.createVoucher({
      input: { ...FIFTY, code: 'LIBRENOW', gives },
    });
    const made = page.vouchers.find((v) => v.code === 'LIBRENOW');
    const payload = pickupPayload([{ ...line, qty: 2 }], { voucherCode: 'LIBRENOW' });
    const placed = await store.storefront.placeOrder({ slug, payload, clientKey: 'voucher-free' });
    const o = await store.ownerOrders.getOrderDetail({ slug, orderId: placed.orderId });
    expect(o.totals.discount).toBe(o.totals.subtotal / 2);
    expect(
      returnAmount(o.lines, o.totals.discount, new Map(), [
        { lineId: o.lines[0]?.id ?? '', qty: 1 },
      ]),
    ).toBe(o.totals.total);
    const hide = () => store.ownerCatalog.setItemStatus({ id: line.itemId, status: 'hidden' });
    expect(await errorCode(hide())).toBe('item_is_reward');
    await store.ownerVouchers.removeVoucher({ id: made?.id ?? '' });
    expect(await errorCode(hide())).not.toBe('item_is_reward');
  });

  it('once used, what it gives stays; the last day and how many can change', async () => {
    const { store } = shop(slug);
    const { vouchers } = await store.ownerVouchers.listVouchers();
    const v = vouchers.find((x) => x.used > 0);
    if (!v) throw new Error('no used voucher');
    const { code, gives, minOrder, who, eachMax } = v;
    const same = { code, gives, minOrder, who, eachMax };
    const lastDay = addDays(manilaDate(new Date(NOW)), 5);
    const change = (over: Partial<VoucherInput>) =>
      store.ownerVouchers.changeVoucher({
        id: v.id,
        input: { ...same, totalMax: v.totalMax, lastDay: v.lastDay, ...over },
      });
    expect(await errorCode(change({ minOrder: minOrder + 100 }))).toBe('voucher_locked');
    const page = await change({ lastDay, totalMax: 200 });
    expect(page.vouchers.find((x) => x.id === v.id)).toMatchObject({ lastDay, totalMax: 200 });
    await store.ownerVouchers.turnVoucher({ id: v.id, on: false });
    expect((await store.ownerVouchers.listReady()).some((x) => x.id === v.id)).toBe(false);
  });
});
