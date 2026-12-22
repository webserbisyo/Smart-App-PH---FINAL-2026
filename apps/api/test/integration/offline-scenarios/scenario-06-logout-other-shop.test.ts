// 10.2 timeline 6: three unsent sales, then another shop's owner logs in on the same phone. Their own database
// is empty, shop A's sales stay unsent, and forcing A's sale with B's login is Not found.
import { toUpload } from '@smartapp/data/offline';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ago, HOUR, numbersPerDay, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it("another shop's login sees none of A's sales and cannot send them; A sends them later", async () => {
  const shopA = await world.shop('sc06a');
  const shopB = await world.shop('sc06b', { kind: 'retail' });
  const a = await world.phone(shopA, ago(3 * HOUR));
  await a.arm('Counter', ago(3 * HOUR));
  a.fault = 'offline';
  for (let i = 0; i < 3; i++) {
    a.clock.advance(10 * 60_000);
    await a.sell();
  }
  expect(await a.unsent()).toHaveLength(3);

  // Shop B's owner on the same phone: a separate database (smartapp-offline:<shopB>:<userB>).
  const b = await world.phone(shopB, ago(HOUR));
  await b.arm('Counter', ago(HOUR));
  expect(await b.all()).toHaveLength(0);

  // Forcing A's record through B's login answers Not found and writes nothing.
  const forced = (await a.all())[0];
  if (!forced) throw new Error('no sale');
  const res = await b.agent.post('/owner/orders/offline').send(toUpload(forced)).expect(404);
  expect(res.body).toMatchObject({ code: 'not_found' });
  expect(await world.orders(shopA.shopId)).toHaveLength(0);
  expect(await world.orders(shopB.shopId)).toHaveLength(0);

  // A's owner is back: the three go out, once each.
  await a.drain();
  const rows = await world.orders(shopA.shopId);
  expect(rows).toHaveLength(3);
  expect(rows.map((r) => r.order_no)).toEqual(numbersPerDay(rows));
  expect(await world.orders(shopB.shopId)).toHaveLength(0);
});
