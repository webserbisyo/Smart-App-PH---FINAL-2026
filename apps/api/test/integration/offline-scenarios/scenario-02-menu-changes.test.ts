// 10.2 timeline 2: the owner changes a price and archives an item while Phone A is offline. A's sale keeps the
// prices it was sold at, noted for the owner; A's next pack has the new menu.
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ago, HOUR, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('old prices are kept and noted price_changed and item_changed; the next pack has the new menu', async () => {
  const shop = await world.shop('sc02');
  const fries = await world.addItem(shop, 'Fries', 4000);
  const nine = ago(5 * HOUR);
  const a = await world.phone(shop, nine);
  await a.arm('Counter', nine);
  a.fault = 'offline';

  // Phone B (the owner online): burger ₱150 → ₱160, fries archived, through the owner API.
  await shop.owner
    .patch(`/owner/items/${fries.itemId}/status`)
    .send({ status: 'archived' })
    .expect(200);
  await world.asAdmin(sql`
    update public.item_variants set price_override = 16000 where id = ${shop.variantId}::uuid`);

  a.clock.advance(HOUR);
  const sale = await a.sell({
    lines: [
      { itemId: shop.itemId, variantId: shop.variantId, optionIds: [], qty: 1, note: '' },
      { itemId: fries.itemId, variantId: fries.variantId, optionIds: [], qty: 1, note: '' },
    ],
  });
  expect(sale.totals.total).toBe(19000);
  await a.engine.runOnce();
  expect(await a.unsent()).toHaveLength(1);

  a.clock.advance(3 * HOUR);
  await a.drain();
  const [row] = await world.orders(shop.shopId);
  expect(row?.total).toBe(19000);
  expect([...(row?.offline_flags ?? [])].sort()).toEqual(['item_changed', 'price_changed']);
  const sent = await a.db.outbox.get(sale.clientKey);
  expect([...(sent?.result?.flags ?? [])].sort()).toEqual(['item_changed', 'price_changed']);

  // The pack refresh brings the new menu: burger ₱160, fries gone.
  const pack = await a.refreshPack();
  expect(pack.prices.find((p) => p.ref === `variant:${shop.variantId}`)?.price).toBe(16000);
  expect(pack.prices.some((p) => p.ref === `variant:${fries.variantId}`)).toBe(false);
  const again = await a.trySell({
    lines: [{ itemId: fries.itemId, variantId: fries.variantId, optionIds: [], qty: 1, note: '' }],
  });
  expect(again).toEqual({ ok: false, problem: 'missing_price' });
});
