import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  ActivityPageSchema,
  AdminShopDetailSchema,
  PublicShopSchema,
  ShopLinkSchema,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { Db } from '../../src/db/db.service.js';
import {
  admin,
  integrationApp,
  liveShop,
  makeAccount,
  ownerWithShop,
  phone,
  putOnPro,
  signedIn,
  uniqueEmail,
} from './support.js';

const name = (word: string) => `${word}-${randomUUID().slice(0, 6)}`;

// T263: an owner changes the shop's link, and the old one (printed on QR codes) keeps opening the shop.
describe('the shop link (T263)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  type Agent = Awaited<ReturnType<typeof ownerWithShop>>['agent'];
  const put = (agent: Agent, slug: string) => agent.put('/owner/shop/link').send({ slug });

  it('changes as often as needed before going live, and keeps every old link for the shop', async () => {
    const owner = await ownerWithShop(app, 'nena-kitchen');
    const other = await ownerWithShop(app, 'ana-closet', 'retail');
    const [first, second] = [name('nena'), name('kusina')];
    await put(owner.agent, first).expect(200);
    const link = ShopLinkSchema.parse((await put(owner.agent, second).expect(200)).body);
    expect(link).toMatchObject({ slug: second, changeFrom: null, wentLive: false, fixed: false });
    expect(new Set(link.oldSlugs)).toEqual(new Set([owner.slug, first]));
    expect((await owner.agent.get('/owner/shop').expect(200)).body.shop.slug).toBe(second);

    expect((await phone(app).get(`/slugs/${first}`).expect(200)).body).toEqual({ free: false });
    const refused = await put(other.agent, first).expect(409);
    expect(refused.body.code).toBe('slug_taken');
    await put(other.agent, second).expect(409);
    await put(other.agent, 'dashboard-').expect(400);
    await put(other.agent, 'app').expect(409);
  });

  it('the old link of a live shop still opens it, and says where the shop is now', async () => {
    const owner = await liveShop(app, 'tala-closet', { kind: 'retail' });
    const next = name('tala');
    await put(owner.agent, next).expect(200);

    const now = PublicShopSchema.parse((await phone(app).get(`/s/${next}`).expect(200)).body);
    expect(now.storefront.slug).toBe(next);
    expect(now.storefront.movedTo).toBeUndefined();
    const old = PublicShopSchema.parse((await phone(app).get(`/s/${owner.slug}`).expect(200)).body);
    // The page keeps its own address, so an app installed from the old link goes on working there.
    expect(old.storefront).toMatchObject({ slug: owner.slug, movedTo: next });
    expect(old.storefront.info.name).toBe(now.storefront.info.name);
    await phone(app)
      .post(`/s/${owner.slug}/schedule`)
      .send({ type: 'pickup', lines: [{ itemId: owner.itemId, qty: 1 }] })
      .expect(200);
  });

  it('a live shop waits 30 days; Super Admin does not, and both books keep the change', async () => {
    const owner = await liveShop(app, 'kape-nena');
    const [first, second] = [name('kape'), name('kapihan')];
    const link = ShopLinkSchema.parse((await put(owner.agent, first).expect(200)).body);
    const days = (new Date(link.changeFrom ?? 0).getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(30);
    expect((await put(owner.agent, second).expect(409)).body.code).toBe('link_wait');
    // Saving the same link again is no change.
    await put(owner.agent, first).expect(200);

    const email = uniqueEmail('founder');
    const adminId = await makeAccount(email);
    const db = app.get(Db);
    await admin.auth.admin.updateUserById(adminId, { app_metadata: { platform_admin: true } });
    await owner.agent.put(`/admin/shops/${owner.shopId}/link`).send({ slug: second }).expect(404);
    const founder = await signedIn(app, email);
    const shop = AdminShopDetailSchema.parse(
      (await founder.put(`/admin/shops/${owner.shopId}/link`).send({ slug: second }).expect(200))
        .body,
    );
    expect(shop.slug).toBe(second);
    expect(shop.oldSlugs).toEqual([first, owner.slug]);
    expect(
      shop.activity.filter((a) => a.kind === 'link_changed').map((a) => [a.by, a.note]),
    ).toEqual([
      ['admin', `${first} → ${second}`],
      ['owner', `${owner.slug} → ${first}`],
    ]);
    // The Activity page comes with Pro; the line is there either way.
    await putOnPro(app, owner.shopId);
    const page = ActivityPageSchema.parse((await owner.agent.get('/owner/activity')).body);
    expect(page.lines.filter((l) => l.kind === 'link_changed')).toHaveLength(1);

    // The owner's own wait still counts from the owner's change, and ends after 30 days.
    await put(owner.agent, name('kape')).expect(409);
    await db.run({ userId: null, shopId: null, role: 'admin' }, () =>
      db.tx.execute(
        sql`update public.tenants set slug_changed_at = now() - interval '31 days' where id = ${owner.shopId}::uuid`,
      ),
    );
    // Back to the first link: it was the shop's own, so it is free for it.
    const back = ShopLinkSchema.parse((await put(owner.agent, owner.slug).expect(200)).body);
    expect(back.oldSlugs).not.toContain(owner.slug);
  });
});
