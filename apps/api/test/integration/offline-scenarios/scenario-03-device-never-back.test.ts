// 10.2 timeline 3: a phone with unsent sales never comes back. Its last heartbeat keeps what it held, so the
// owner (and Super Admin) can see "4 not sent since 17:10"; nothing reaches the server.
import { OfflineDevicesSchema } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { HOUR, manilaAt, ScenarioWorld } from './runner.js';

let world: ScenarioWorld;
beforeAll(async () => {
  world = await ScenarioWorld.start();
});
afterAll(async () => {
  await world.stop();
});

it('the last heartbeat shows 4 unsent since the oldest; the phone is not seen after 72 hours', async () => {
  const shop = await world.shop('sc03');
  const mon = manilaAt(-1, '09:00');
  const a = await world.phone(shop, mon);
  await a.arm('Counter', mon);
  a.fault = 'offline';
  a.clock.set(manilaAt(-1, '17:10'));
  for (let i = 0; i < 4; i++) {
    await a.sell();
    a.clock.advance(5 * 60_000);
  }
  const counts = await a.db.outbox.counts();
  expect(counts).toMatchObject({ queued: 4, oldestAt: manilaAt(-1, '17:10').toISOString() });

  // 18:00: a moment online for the heartbeat only (the sender lost the race), then the phone is gone.
  await a.agent
    .post('/owner/offline/heartbeat')
    .send({
      deviceId: a.deviceId,
      lastSeq: 4,
      queued: counts.queued,
      needsCheck: counts.needsCheck,
      quarantined: counts.quarantined,
      oldestAt: counts.oldestAt,
      persisted: true,
      usageBytes: 2048,
      build: 'scenario',
    })
    .expect(204);
  // Three days on with no word from it.
  await world.asAdmin(sql`
    update public.offline_devices set last_seen_at = now() - interval '73 hours'
    where id = ${a.deviceId}::uuid`);

  const listed = OfflineDevicesSchema.parse(
    (await shop.owner.get('/owner/offline/devices').expect(200)).body,
  );
  const row = listed.devices.find((d) => d.id === a.deviceId);
  expect(row).toMatchObject({ lastQueued: 4, lastOldestAt: manilaAt(-1, '17:10').toISOString() });
  const seen = new Date(row?.lastSeenAt ?? 0).getTime();
  expect(Date.now() - seen).toBeGreaterThan(72 * HOUR);
  expect(await world.orders(shop.shopId)).toHaveLength(0);
});
