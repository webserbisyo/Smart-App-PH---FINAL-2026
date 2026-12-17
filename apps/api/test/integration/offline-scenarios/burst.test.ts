// T181 load and burst (blueprint 10.6.3): three phones each queue sales offline (food and retail shops, about
// 30% with members), then all go online at once. Pass bars: drained in under 60 s, upload p95 under 400 ms, no
// lock wait over 200 ms, no duplicate, gap-free numbers, every 429 handled. OFFLINE_BURST sets the sales per
// phone (200 by default; the nightly job uses the same).
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { z } from 'zod';
import { ago, checkNumbersAndKeys, HOUR, ScenarioWorld, type SimPhone } from './runner.js';

const PER_PHONE = Number(process.env['OFFLINE_BURST'] ?? 200);

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

it(
  `3 phones x ${PER_PHONE} offline sales all go online at once`,
  { timeout: 300_000 },
  async () => {
    const food = await world.shop('burst-food');
    const retail = await world.shop('burst-retail', { kind: 'retail' });
    const foodMembers = [await world.member(food, 'Ana'), await world.member(food, 'Ben')];
    const retailMembers = [await world.member(retail, 'Cora')];
    // Sales 2 minutes apart (under the 60-an-hour cap), all in the past.
    const start = ago(Math.ceil((PER_PHONE * 2) / 60 + 1) * HOUR);
    const phones: { phone: SimPhone; members: string[] }[] = [];
    for (const [shop, members, name] of [
      [food, foodMembers, 'Counter'],
      [food, foodMembers, 'Front'],
      [retail, retailMembers, 'Counter'],
    ] as const) {
      const phone = await world.phone(shop, start);
      await phone.arm(name, start);
      phone.fault = 'offline';
      phones.push({ phone, members: [...members] });
    }
    for (let i = 0; i < PER_PHONE; i++) {
      for (const { phone, members } of phones) {
        phone.clock.advance(2 * 60_000);
        const member = i % 10 < 3 ? members[i % members.length] : undefined;
        const lines = [
          {
            itemId: phone.shop.itemId,
            variantId: phone.shop.variantId,
            optionIds: [],
            qty: (i % 3) + 1,
            note: '',
          },
        ];
        await phone.sell(
          member ? { lines, customer: { kind: 'member', memberId: member } } : { lines },
        );
      }
    }

    // Sample lock waits while the phones drain.
    let sampling = true;
    let longestWaitMs = 0;
    const sampler = (async () => {
      while (sampling) {
        const result = await world.asAdmin(sql`
        select coalesce(max(extract(epoch from (clock_timestamp() - state_change)) * 1000), 0)::float8 as ms
        from pg_stat_activity where wait_event_type = 'Lock'`);
        const ms = z.object({ ms: z.number() }).parse(result.rows[0]).ms;
        longestWaitMs = Math.max(longestWaitMs, ms);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    })();

    const began = performance.now();
    await Promise.all(phones.map(({ phone }) => phone.drain(400)));
    const drainMs = performance.now() - began;
    sampling = false;
    await sampler;

    const timings = phones.flatMap(({ phone }) => phone.timings);
    const report = {
      sales: PER_PHONE * 3,
      drainMs: Math.round(drainMs),
      p50: Math.round(quantile(timings, 0.5)),
      p95: Math.round(quantile(timings, 0.95)),
      longestLockWaitMs: Math.round(longestWaitMs),
      rateLimited: phones.reduce((n, { phone }) => n + phone.rateLimited, 0),
    };
    console.info(`offline burst ${JSON.stringify(report)}`);

    const foodRows = await world.orders(food.shopId);
    const retailRows = await world.orders(retail.shopId);
    expect(foodRows).toHaveLength(PER_PHONE * 2);
    expect(retailRows).toHaveLength(PER_PHONE);
    for (const rows of [foodRows, retailRows]) {
      const check = checkNumbersAndKeys(rows);
      expect(check.duplicateKeys).toBe(0);
      expect(check.days.every((d) => d.gapFree)).toBe(true);
    }
    for (const { phone } of phones) {
      expect((await phone.all()).every((s) => s.state === 'sent')).toBe(true);
    }
    expect(report.drainMs).toBeLessThan(60_000);
    expect(report.p95).toBeLessThan(400);
    expect(report.longestLockWaitMs).toBeLessThan(200);
  },
);
