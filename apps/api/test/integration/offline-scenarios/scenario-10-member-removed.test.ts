// 10.2 timeline 10: the owner removes a member while a sale to them is unsent. The sale is kept as a walk-in
// with no member and no stamp, noted member_removed; the member is not made again.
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

it('a removed member is left off the sale: walk-in, no stamp, member_removed', async () => {
  const shop = await world.shop('sc10', { kind: 'retail' });
  const memberId = await world.member(shop, 'Ben Offline');
  const a = await world.phone(shop, ago(3 * HOUR));
  await a.arm('Counter', ago(3 * HOUR));
  a.fault = 'offline';
  a.clock.advance(HOUR);
  const sale = await a.sell({ customer: { kind: 'member', memberId } });

  // On Phone B the owner removes Ben (the T117 erase: name and email cleared, the row kept).
  await world.asAdmin(sql`
    update public.members set erased_at = now(), email = null where id = ${memberId}::uuid`);

  await a.drain();
  const row = (await world.orders(shop.shopId)).find((r) => r.client_key === sale.clientKey);
  expect(row?.member_id).toBeNull();
  expect(row?.offline_flags).toEqual(['member_removed']);
  expect(await world.earned(memberId)).toBe(0);
  const members = await world.asAdmin(sql`
    select count(*)::int as n from public.members where tenant_id = ${shop.shopId}::uuid`);
  expect(members.rows).toEqual([{ n: 1 }]);
});
