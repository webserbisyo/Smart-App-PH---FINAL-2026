// 10.2 timeline 5: a sale at 23:50 sent after midnight belongs to yesterday: yesterday's next number, and the
// stamp period counts yesterday.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { manilaAt, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it("23:50 offline, sent at 00:05: yesterday's date and next number, today's stamp still free", async () => {
  const shop = await world.shop('sc05');
  const memberId = await world.member(shop);
  const yesterday = manilaAt(-1, '08:00');
  const a = await world.phone(shop, yesterday);
  const b = await world.phone(shop, yesterday);
  await a.arm('Counter', yesterday);
  await b.arm('Front', yesterday);
  // Yesterday B sold two online.
  for (const t of ['12:00', '18:00']) {
    b.clock.set(manilaAt(-1, t));
    await b.sell();
  }
  await b.drain();

  a.fault = 'offline';
  a.clock.set(manilaAt(-1, '23:50'));
  const late = await a.sell({ customer: { kind: 'member', memberId } });
  a.clock.set(manilaAt(0, '00:00'));
  await a.drain();

  const rows = await world.orders(shop.shopId);
  const row = rows.find((r) => r.client_key === late.clientKey);
  const ydate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    manilaAt(-1, '12:00'),
  );
  expect(row).toMatchObject({ business_date: ydate, order_no: 3, member_id: memberId });
  expect(await world.earned(memberId)).toBe(1);

  // Today the member can still earn today's stamp.
  // Today's sale: 00:10, or a minute ago when the test runs just after midnight.
  const todayAt = new Date(Math.min(manilaAt(0, '00:10').getTime(), Date.now() - 60_000));
  a.clock.set(todayAt);
  await a.refreshPack(manilaAt(0, '00:00'));
  await a.sell({ customer: { kind: 'member', memberId } });
  await a.drain();
  expect(await world.earned(memberId)).toBe(2);
});
