// 10.2 timeline 8: the same member buys online and at the counter offline on the same day with a 1-a-day stamp
// rule. Whichever reaches the server first takes the day's stamp; never two.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { HOUR, manilaAt, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('one stamp a day: the online order stamps, the later-sent offline sale does not', async () => {
  const shop = await world.shop('sc08');
  const memberId = await world.member(shop);
  // A fixed morning, so both sales share one Manila day whatever the hour of the run.
  const start = manilaAt(-1, '09:30');
  const online = await world.phone(shop, start);
  const counter = await world.phone(shop, start);
  await online.arm('Front', start);
  await counter.arm('Counter', start);

  // 10:30 at the counter with no internet: A-9 for the member.
  counter.fault = 'offline';
  counter.clock.advance(HOUR);
  const offline = await counter.sell({ customer: { kind: 'member', memberId } });
  // 10:45 her online order reaches the server first and takes the day's stamp.
  online.clock.advance(HOUR + 15 * 60_000);
  await online.sell({ customer: { kind: 'member', memberId } });
  await online.drain();
  expect(await world.earned(memberId)).toBe(1);

  // 14:00 the counter phone sends A-9: kept with the member, no second stamp.
  counter.clock.advance(3 * HOUR);
  await counter.drain();
  const row = (await world.orders(shop.shopId)).find((r) => r.client_key === offline.clientKey);
  expect(row?.member_id).toBe(memberId);
  expect(await world.earned(memberId)).toBe(1);
});
