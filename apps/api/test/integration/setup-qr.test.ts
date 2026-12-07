import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ConfirmUploadResultSchema,
  PlanSchema,
  PlatformSetupSchema,
  UploadResultSchema,
} from '@smartapp/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  admin,
  integrationApp,
  makeAccount,
  ownerWithShop,
  signedIn,
  uniqueEmail,
  WEBP,
} from './support.js';

/** T156: the founder's GCash and Maya QR in Super Admin › Setup, shown to every owner on Plan › Pay. */
describe('Setup QR (T156)', () => {
  let app: NestExpressApplication;
  let founder: Awaited<ReturnType<typeof signedIn>>;

  beforeAll(async () => {
    app = await integrationApp();
    const email = uniqueEmail('qrfounder');
    const id = await makeAccount(email, 'QR Founder');
    await admin.auth.admin.updateUserById(id, { app_metadata: { platform_admin: true } });
    founder = await signedIn(app, email);
  });

  afterAll(async () => {
    await app.close();
  });

  it('uploads a GCash QR, saves it, and owners see it; a made-up address is a field error', async () => {
    const before = PlatformSetupSchema.parse((await founder.get('/admin/setup').expect(200)).body);
    const created = UploadResultSchema.parse(
      (
        await founder
          .post('/admin/setup/qr')
          .send({ method: 'gcash', bytes: WEBP.length })
          .expect(201)
      ).body,
    );
    expect(created.path).toMatch(/^platform\/qr\/gcash-[0-9a-f-]{36}$/);
    const sent = await fetch(created.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/webp' },
      body: WEBP,
    });
    expect(sent.ok).toBe(true);
    const done = ConfirmUploadResultSchema.parse(
      (await founder.post('/admin/setup/qr/confirm').send({ path: created.path }).expect(200)).body,
    );
    expect(done.ref).toContain(created.path);

    const saved = PlatformSetupSchema.parse(
      (
        await founder
          .put('/admin/setup')
          .send({ ...before, payTo: { ...before.payTo, gcashQr: done.ref } })
          .expect(200)
      ).body,
    );
    expect(saved.payTo.gcashQr).toBe(done.ref);

    const owner = await ownerWithShop(app, 'qrowner');
    const plan = PlanSchema.parse((await owner.agent.get('/owner/plan').expect(200)).body);
    expect(plan.payTo.gcashQr).toBe(done.ref);

    const bad = await founder
      .put('/admin/setup')
      .send({ ...before, payTo: { ...before.payTo, mayaQr: 'https://example.com/qr.png' } })
      .expect(400);
    expect(bad.body.fieldErrors).toEqual({ mayaQr: ['invalid'] });

    // Owners can't ask for a place in the founder's folder.
    await owner.agent.post('/admin/setup/qr').send({ method: 'gcash', bytes: 10 }).expect(404);

    await founder.put('/admin/setup').send(before).expect(200);
  });
});
