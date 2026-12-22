// 10.2 timeline 7: five sales queued, then the app is replaced by a new build while offline. The new code
// opens the same phone database and sends the saved v1 records, each once, even after a lost answer.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ago, HOUR, numbersPerDay, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('a new build sends the 5 queued sales from the same database, once each', async () => {
  const shop = await world.shop('sc07', { kind: 'retail' });
  const a = await world.phone(shop, ago(4 * HOUR));
  await a.arm('Counter', ago(4 * HOUR));
  a.fault = 'offline';
  for (let i = 0; i < 5; i++) {
    a.clock.advance(15 * 60_000);
    await a.sell();
  }
  await a.engine.runOnce();
  expect(await a.unsent()).toHaveLength(5);

  // Back online the server is busy (503, then 429): the sales wait their turn and nothing is lost.
  a.clock.advance(10 * 60_000);
  a.fault = 'error_5xx';
  expect(await a.engine.runOnce()).toMatchObject({ sent: 0, stoppedBy: 'server_error' });
  a.clock.advance(10 * 60_000);
  a.fault = 'rate_limited';
  expect(await a.engine.runOnce()).toMatchObject({ sent: 0, stoppedBy: 'rate_limited' });
  const waiting = (await a.unsent())[0];
  expect(waiting?.lastError).toBe('rate_limited');
  expect(waiting?.nextTryAt).not.toBeNull();
  a.clock.advance(10 * 60_000);
  // The first send reaches the server but its answer is lost; then the page reloads into the new build.
  a.fault = 'drop_after_save';
  await a.engine.runOnce();
  a.reload();
  expect((await a.all()).every((s) => s.v === 1)).toBe(true);
  await a.drain();

  const rows = await world.orders(shop.shopId);
  expect(rows).toHaveLength(5);
  expect(rows.map((r) => r.order_no)).toEqual(numbersPerDay(rows));
  expect((await a.all()).every((s) => s.state === 'sent')).toBe(true);
  expect(await a.db.outbox.quarantine()).toHaveLength(0);
});
