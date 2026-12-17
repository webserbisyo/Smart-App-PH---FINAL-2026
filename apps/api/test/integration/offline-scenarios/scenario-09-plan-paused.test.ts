// 10.2 timeline 9: the plan lapses while Phone A is offline. A keeps selling (it can't know); the sales are kept
// and noted plan_paused; the next pack says paused and the phone stops new offline sales.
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

it('sales made after the plan lapsed are kept, noted plan_paused; the new pack stops offline sales', async () => {
  const shop = await world.shop('sc09');
  const a = await world.phone(shop, ago(6 * HOUR));
  await a.arm('Counter', ago(6 * HOUR));
  a.fault = 'offline';
  // The plan lapses (no payment), as time does it.
  await world.asAdmin(sql`
    update public.tenants set trial_ends_at = null,
      paid_until = (now() at time zone 'Asia/Manila')::date - 10
    where id = ${shop.shopId}::uuid`);
  for (let i = 0; i < 3; i++) {
    a.clock.advance(HOUR);
    await a.sell();
  }
  await a.drain();
  const rows = await world.orders(shop.shopId);
  expect(rows).toHaveLength(3);
  expect(rows.every((r) => r.offline_flags.includes('plan_paused'))).toBe(true);

  const pack = await a.refreshPack();
  expect(pack.planPaused).toBe(true);
  expect(await a.trySell()).toEqual({ ok: false, problem: 'plan_paused' });
});
