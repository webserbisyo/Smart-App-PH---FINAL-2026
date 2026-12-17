// 10.2 timeline 1: Phone A offline two days while Phone B keeps selling online. A's sales take each day's next
// numbers after B's, in A's own order, each once.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { checkNumbersAndKeys, manilaAt, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('two phones, one offline for two days: 200 orders, each once, numbers right per day', async () => {
  const shop = await world.shop('sc01');
  const mon = manilaAt(-2, '09:00');
  const tue = manilaAt(-1, '09:00');
  const a = await world.phone(shop, mon);
  const b = await world.phone(shop, mon);
  await a.arm('Counter', mon);
  await b.arm('Front', mon);
  a.fault = 'offline';

  for (const day of [mon, tue]) {
    a.clock.set(new Date(day.getTime() + 60 * 60_000));
    b.clock.set(new Date(day.getTime() + 60 * 60_000));
    for (let i = 0; i < 60; i++) {
      // B sells and sends at once (its numbers 1..60 that day).
      b.clock.advance(8 * 60_000);
      await b.sell();
      await b.engine.runOnce();
      // A sells 40 a day; nothing leaves the phone.
      if (i % 3 !== 2) {
        a.clock.advance(12 * 60_000);
        await a.sell();
        await a.engine.runOnce();
      }
    }
  }
  expect(await a.unsent()).toHaveLength(80);
  expect(await b.unsent()).toHaveLength(0);

  // Wednesday 8:00: A connects and sends A-1 first, then in order.
  a.clock.set(manilaAt(0, '08:00'));
  await a.drain();

  const rows = await world.orders(shop.shopId);
  expect(rows).toHaveLength(200);
  const check = checkNumbersAndKeys(rows);
  expect(check.duplicateKeys).toBe(0);
  expect(check.days.every((d) => d.gapFree)).toBe(true);
  for (const day of [mon, tue]) {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(day);
    const ofDay = rows.filter((r) => r.business_date === date);
    expect(ofDay).toHaveLength(100);
    const fromA = ofDay.filter((r) => r.device_id === a.deviceId);
    expect(fromA.map((r) => r.order_no)).toEqual(Array.from({ length: 40 }, (_, i) => 61 + i));
  }
  // A's labels turned into numbers in the order they were sold.
  const sent = (await a.all()).sort((x, y) => x.seq - y.seq);
  expect(sent.every((s) => s.state === 'sent')).toBe(true);
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const s of sent) {
    const row = byId.get(s.result?.orderId ?? '');
    expect(row?.offline_label).toBe(s.label);
    expect(row?.order_no).toBe(s.result?.orderNo);
    expect(row?.total).toBe(s.totals.total);
    expect(row?.offline_flags).toEqual([]);
  }
});
