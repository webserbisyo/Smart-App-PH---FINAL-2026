import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AdminOfflineDeviceSchema,
  AdminOfflineDevicesSchema,
  ArmedDeviceSchema,
  OfflineDevicesSchema,
  OfflinePackSchema,
  offlineDeviceAlarm,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Db } from '../../src/db/db.service.js';
import { PackSigner } from '../../src/offline/pack-signer.js';
import {
  admin,
  integrationApp,
  liveShop,
  makeAccount,
  ownerWithShop,
  signedIn,
  uniqueEmail,
} from './support.js';

// Settings › Devices, the offline menu copy and the Super Admin switch (T177, blueprint 6.6 and 6.8, tests A11-A13).
describe('offline devices and packs (T177)', () => {
  let app: NestExpressApplication;
  let db: Db;
  let founder: Awaited<ReturnType<typeof signedIn>>;

  const asAdmin = (query: ReturnType<typeof sql>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, () => db.tx.execute(query));

  const phoneInput = (deviceId = randomUUID()) => ({
    deviceId,
    name: 'Counter phone',
    installed: true,
    persisted: true,
  });

  /** A live test shop with offline sales on, the way Super Admin turns it on. */
  const offlineShop = async (name: string, kind: 'food' | 'retail' = 'food') => {
    const shop = await liveShop(app, name, { kind });
    await founder.put(`/admin/shops/${shop.shopId}/test`).send({ isTest: true }).expect(200);
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: true }).expect(200);
    return shop;
  };

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
    const email = uniqueEmail('offline-founder');
    const id = await makeAccount(email, 'Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    founder = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps offline sales off for real shops: the switch is refused, arming answers not_allowed', async () => {
    const shop = await liveShop(app, 'off-real');
    const refused = await founder
      .put(`/admin/shops/${shop.shopId}/offline`)
      .send({ on: true })
      .expect(409);
    expect(refused.body).toMatchObject({ code: 'not_allowed' });
    // The database refuses it too (CHECK), whatever the server does.
    await expect(
      asAdmin(sql`update public.tenants set offline_sales = true where id = ${shop.shopId}::uuid`),
    ).rejects.toThrow();

    const listed = OfflineDevicesSchema.parse(
      (await shop.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(listed).toEqual({ enabled: false, devices: [] });
    const armed = await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(403);
    expect(armed.body).toMatchObject({ code: 'not_allowed' });
    await founder.put(`/admin/shops/${randomUUID()}/offline`).send({ on: true }).expect(404);
  });

  it('arms a phone, gives letters in order, signs every price, renews and takes heartbeats', async () => {
    const shop = await offlineShop('off-arm', 'retail');
    const first = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    expect(first.label).toBe('A');
    expect(first.caps).toEqual({ saleMax: 500000, hourMax: 60 });
    expect(new Date(first.expiresAt).getTime() - new Date(first.armedAt).getTime()).toBe(
      3 * 24 * 60 * 60 * 1000,
    );
    const second = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    expect(second.label).toBe('B');
    // Arming the same phone again renews it and keeps its letter.
    const renewed = ArmedDeviceSchema.parse(
      (
        await shop.agent
          .post('/owner/offline/devices')
          .send({ ...phoneInput(first.deviceId), name: 'Cashier' })
          .expect(200)
      ).body,
    );
    expect(renewed.label).toBe('A');

    const pack = OfflinePackSchema.parse(
      (await shop.agent.get(`/owner/offline/pack?deviceId=${first.deviceId}`).expect(200)).body,
    );
    expect(pack.shopId).toBe(shop.shopId);
    expect(pack.planPaused).toBe(false);
    expect(pack.prices.length).toBeGreaterThan(0);
    expect(pack.prices.some((p) => p.ref === `variant:${shop.variantId}`)).toBe(true);
    const signer = app.get(PackSigner);
    for (const p of pack.prices) {
      expect(signer.verify(shop.shopId, pack.packId, p.ref, p.price, p.tag)).toBe(true);
    }
    // A changed price, another shop or a made-up pack never passes.
    const one = pack.prices[0];
    if (!one) throw new Error('no price');
    expect(signer.verify(shop.shopId, pack.packId, one.ref, one.price + 1, one.tag)).toBe(false);
    expect(signer.verify(randomUUID(), pack.packId, one.ref, one.price, one.tag)).toBe(false);
    expect(signer.verify(shop.shopId, 'k1.1.2', one.ref, one.price, one.tag)).toBe(false);

    await shop.agent
      .post('/owner/offline/heartbeat')
      .send({
        deviceId: first.deviceId,
        lastSeq: 4,
        queued: 2,
        needsCheck: 1,
        quarantined: 0,
        oldestAt: new Date().toISOString(),
        persisted: true,
        usageBytes: 12345,
        build: 'test',
      })
      .expect(204);
    const listed = OfflineDevicesSchema.parse(
      (await shop.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(listed.enabled).toBe(true);
    expect(listed.devices.map((d) => [d.label, d.name, d.mine])).toEqual([
      ['A', 'Cashier', true],
      ['B', 'Counter phone', true],
    ]);
    expect(listed.devices[0]).toMatchObject({ lastQueued: 2, lastNeedsCheck: 1, build: 'test' });
  });

  it('a turned-off phone gets device_revoked and its letter is never given again (A11)', async () => {
    const shop = await offlineShop('off-revoke');
    const phoneA = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    const revoked = await shop.agent
      .post(`/owner/offline/devices/${phoneA.deviceId}/revoke`)
      .send({})
      .expect(200);
    expect(revoked.body.revokedAt).toEqual(expect.any(String));
    for (const res of [
      await shop.agent.post('/owner/offline/devices').send(phoneInput(phoneA.deviceId)),
      await shop.agent.get(`/owner/offline/pack?deviceId=${phoneA.deviceId}`),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'device_revoked' });
    }
    const next = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    expect(next.label).toBe('B');
    await shop.agent.post('/owner/offline/devices/not-a-uuid/revoke').send({}).expect(404);

    // Super Admin switching the shop off turns every phone off too.
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: false }).expect(200);
    const listed = OfflineDevicesSchema.parse(
      (await shop.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(listed.enabled).toBe(false);
    expect(listed.devices.every((d) => d.revokedAt !== null)).toBe(true);
    // Taking the Test mark off a shop takes offline sales off with it.
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: true }).expect(200);
    await founder.put(`/admin/shops/${shop.shopId}/test`).send({ isTest: false }).expect(200);
    const after = await asAdmin(
      sql`select offline_sales from public.tenants where id = ${shop.shopId}::uuid`,
    );
    expect(after.rows[0]).toMatchObject({ offline_sales: false });
  });

  it("another shop's phone is Not found everywhere (A12, rule 12)", async () => {
    const mine = await offlineShop('off-wall-a');
    const other = await offlineShop('off-wall-b');
    const theirs = ArmedDeviceSchema.parse(
      (await other.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    await mine.agent.post(`/owner/offline/devices/${theirs.deviceId}/revoke`).send({}).expect(404);
    await mine.agent.get(`/owner/offline/pack?deviceId=${theirs.deviceId}`).expect(404);
    await mine.agent
      .post('/owner/offline/heartbeat')
      .send({
        deviceId: theirs.deviceId,
        lastSeq: 0,
        queued: 0,
        needsCheck: 0,
        quarantined: 0,
        oldestAt: null,
        persisted: null,
        usageBytes: null,
        build: 'test',
      })
      .expect(404);
    // Arming with their id answers as if it never existed, and leaves their phone alone.
    await mine.agent.post('/owner/offline/devices').send(phoneInput(theirs.deviceId)).expect(404);
    const listed = OfflineDevicesSchema.parse(
      (await mine.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(listed.devices).toEqual([]);
    const still = OfflineDevicesSchema.parse(
      (await other.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(still.devices.map((d) => [d.id, d.revokedAt])).toEqual([[theirs.deviceId, null]]);
  });

  it('a phone another person in the shop armed is Not found for the pack', async () => {
    const shop = await offlineShop('off-user');
    const armed = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    // Same shop, made-up user id on the row: the caller can't take another person's phone.
    await asAdmin(sql`
      update public.offline_devices set user_id = ${(await ownerWithShop(app, 'off-someone')).userId}::uuid
      where id = ${armed.deviceId}::uuid`);
    await shop.agent.get(`/owner/offline/pack?deviceId=${armed.deviceId}`).expect(404);
    const listed = OfflineDevicesSchema.parse(
      (await shop.agent.get('/owner/offline/devices').expect(200)).body,
    );
    expect(listed.devices[0]?.mine).toBe(false);
  });

  it('help mode can see Devices but never turns a phone on or takes a pack (A13, decision 17A)', async () => {
    const shop = await offlineShop('off-help');
    const armed = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    const email = uniqueEmail('offline-helper');
    const id = await makeAccount(email, 'Helper');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    const helper = await signedIn(app, email);
    await helper
      .post('/admin/support')
      .send({ shopId: shop.shopId, reason: 'fix_problem' })
      .expect(201);
    helper.set('x-help-shop', shop.shopId);
    await helper.get('/owner/offline/devices').expect(200);
    const arm = await helper.post('/owner/offline/devices').send(phoneInput()).expect(403);
    expect(arm.body).toMatchObject({ code: 'support_locked' });
    const pack = await helper.get(`/owner/offline/pack?deviceId=${armed.deviceId}`).expect(403);
    expect(pack.body).toMatchObject({ code: 'support_locked' });
    await helper.post('/admin/support/end').send({}).expect(200);
  });

  it('a paused plan turns no phone on, and the pack says the plan is paused (decision 15A)', async () => {
    const shop = await offlineShop('off-paused');
    const armed = ArmedDeviceSchema.parse(
      (await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(200)).body,
    );
    await asAdmin(sql`
      update public.tenants set trial_ends_at = null,
        paid_until = (now() at time zone 'Asia/Manila')::date - 10
      where id = ${shop.shopId}::uuid`);
    const refused = await shop.agent.post('/owner/offline/devices').send(phoneInput()).expect(409);
    expect(refused.body).toMatchObject({ code: 'plan_paused' });
    const pack = OfflinePackSchema.parse(
      (await shop.agent.get(`/owner/offline/pack?deviceId=${armed.deviceId}`).expect(200)).body,
    );
    expect(pack.planPaused).toBe(true);
  });
  it('Super Admin sees every phone with its last check-in, needing a look first; owners cannot (T182)', async () => {
    const shop = await offlineShop('off-admin-view');
    const detail = await founder.get(`/admin/shops/${shop.shopId}`).expect(200);
    expect(detail.body).toMatchObject({ offlineSales: true });
    const fine = randomUUID();
    const stuck = randomUUID();
    for (const deviceId of [fine, stuck]) {
      await shop.agent.post('/owner/offline/devices').send(phoneInput(deviceId)).expect(200);
    }
    const oldest = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();
    await shop.agent
      .post('/owner/offline/heartbeat')
      .send({
        deviceId: stuck,
        lastSeq: 9,
        queued: 3,
        needsCheck: 1,
        quarantined: 0,
        oldestAt: oldest,
        persisted: false,
        usageBytes: 1000,
        build: 'abc1234',
      })
      .expect(204);

    const res = await founder.get('/admin/offline/devices').expect(200);
    const list = AdminOfflineDevicesSchema.parse(res.body);
    const mine = list.rows.filter((r) => r.shopId === shop.shopId);
    expect(mine.map((r) => r.id)).toEqual([stuck, fine]);
    expect(mine[0]).toMatchObject({
      label: 'B',
      lastQueued: 3,
      lastNeedsCheck: 1,
      lastOldestAt: oldest,
      persisted: false,
      build: 'abc1234',
      isTest: true,
    });
    // Phones that need a look come before every fine phone in the whole list.
    const firstFine = list.rows.findIndex((r) => offlineDeviceAlarm(r, new Date()) === null);
    const lastAlarm = list.rows.findLastIndex((r) => offlineDeviceAlarm(r, new Date()) !== null);
    if (firstFine >= 0) expect(lastAlarm).toBeLessThan(firstFine);
    // No customer data: only these fields.
    expect(Object.keys(mine[0] ?? {}).sort()).toEqual(
      Object.keys(AdminOfflineDeviceSchema.shape).sort(),
    );

    // An owner never reads it: Super Admin pages answer Not found to anyone else (rule 12).
    await shop.agent.get('/admin/offline/devices').expect(404);
    // Turning the shop off turns its phones off: they leave the list.
    await founder.put(`/admin/shops/${shop.shopId}/offline`).send({ on: false }).expect(200);
    const after = AdminOfflineDevicesSchema.parse(
      (await founder.get('/admin/offline/devices').expect(200)).body,
    );
    expect(after.rows.some((r) => r.shopId === shop.shopId)).toBe(false);
  });
});
