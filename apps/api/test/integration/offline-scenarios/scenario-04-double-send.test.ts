// 10.2 timeline 4: two tabs of one phone send the same sale at the same moment (no Web Locks on an old
// browser). The server makes one order and answers the second as a replay; both tabs end on "Sent · #1".
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ago, HOUR, numbersPerDay, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('two tabs sending the same 7 sales at once make 7 orders', async () => {
  const shop = await world.shop('sc04');
  const start = ago(HOUR);
  const a = await world.phone(shop, start);
  await a.arm('Counter', start);
  a.fault = 'offline';
  for (let i = 0; i < 7; i++) {
    a.clock.advance(60_000);
    await a.sell();
  }
  a.fault = 'online';
  const tab2 = a.newEngine();
  const [one, two] = await Promise.all([a.engine.runOnce(), tab2.runOnce()]);
  tab2.stop();
  expect(one.sent + two.sent).toBeGreaterThanOrEqual(7);

  const rows = await world.orders(shop.shopId);
  expect(rows).toHaveLength(7);
  expect(rows.map((r) => r.order_no)).toEqual(numbersPerDay(rows));
  const all = await a.all();
  expect(all.every((s) => s.state === 'sent')).toBe(true);
  const byKey = new Map(rows.map((r) => [r.client_key, r]));
  for (const s of all) expect(byKey.get(s.clientKey)?.id).toBe(s.result?.orderId);
});
