import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  AddMemberListResultSchema,
  CustomerPageSchema,
  MEMBER_LIST_BATCH,
  MEMBER_LIST_MAX,
  MemberListCheckSchema,
  MembersOverviewSchema,
} from '@smartapp/core';
import { integrationApp, liveShop, nextPhone, phone, uniqueEmail } from './support.js';

describe('adding a whole customer list (T218)', () => {
  let app: NestExpressApplication;
  type Shop = Awaited<ReturnType<typeof liveShop>>;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const person = (over: Record<string, unknown> = {}) => ({
    name: 'Aling Nena',
    phone: nextPhone(),
    email: null,
    stamps: 0,
    ...over,
  });

  async function addList(shop: Shop, people: ReturnType<typeof person>[]) {
    const res = await shop.agent
      .post('/owner/member-list')
      .send({ people, agreed: true })
      .expect(200);
    return AddMemberListResultSchema.parse(res.body);
  }

  async function check(shop: Shop, people: ReturnType<typeof person>[]) {
    const res = await shop.agent.post('/owner/member-list/check').send({ people }).expect(200);
    return MemberListCheckSchema.parse(res.body).members;
  }

  async function waiting(shop: Shop) {
    const list = await shop.agent
      .get('/owner/members?filter=waiting&q=&sort=name&cursor=0&limit=50')
      .expect(200);
    const overview = await shop.agent.get('/owner/members/overview').expect(200);
    const names = CustomerPageSchema.parse(list.body).rows.map((r) => r.name);
    expect(MembersOverviewSchema.parse(overview.body).waiting).toBe(names.length);
    return names;
  }

  it('makes a card and a working starter PIN for each, and never doubles one', async () => {
    const shop = await liveShop(app, 'listadd');
    const ana = person({ name: 'Ana Cruz', stamps: 3 });
    const ben = person({ name: 'Ben Reyes', email: uniqueEmail('listben') });
    expect(await check(shop, [ana, ben])).toEqual([]);
    const { added, skipped } = await addList(shop, [ana, ben, { ...ana, name: 'Ana Again' }]);
    expect(skipped).toBe(1);
    expect(added.map((m) => m.name)).toEqual(['Ana Cruz', 'Ben Reyes']);
    const [first] = added;
    if (!first) throw new Error('nobody was added');
    const panel = await shop.agent.get(`/owner/members/${first.id}`).expect(200);
    expect(panel.body).toMatchObject({ balance: 3, pin: { state: 'starter' }, waiting: true });

    // The same batch again, as after a lost answer: nobody new.
    expect(await addList(shop, [ana, ben])).toEqual({ added: [], skipped: 2 });
    // The check names whose card it is, by number or by email.
    expect(await check(shop, [person(), ana, person({ email: ben.email })])).toEqual([
      { index: 1, name: 'Ana Cruz' },
      { index: 2, name: 'Ben Reyes' },
    ]);

    expect(await waiting(shop)).toEqual(['Ana Cruz', 'Ben Reyes']);
    const ownPhone = phone(app);
    const login = await ownPhone
      .post(`/s/${shop.slug}/pin/login`)
      .send({ who: first.phone, pin: first.pin })
      .expect(200);
    expect(login.body.step).toBe('setup');
    await ownPhone
      .post(`/s/${shop.slug}/pin/setup`)
      .send({ name: 'Ana Cruz', phone: first.phone, pin: '7294', agreed: true })
      .expect(200);
    expect(await waiting(shop)).toEqual(['Ben Reyes']);
  });

  it('uses the shared starter PIN when the shop has one', async () => {
    const shop = await liveShop(app, 'listshared');
    await shop.agent
      .put('/owner/pin-settings')
      .send({ length: 6, sharedPin: '482913' })
      .expect(200);
    const { added } = await addList(shop, [person(), person()]);
    expect(added.map((m) => m.pin)).toEqual(['482913', '482913']);
  });

  it('knows only its own shop, and refuses strangers, no consent and lists too long', async () => {
    const shop = await liveShop(app, 'listwall');
    const other = await liveShop(app, 'listother');
    const nena = person();
    await addList(shop, [nena]);
    expect(await check(other, [nena])).toEqual([]);
    expect((await addList(other, [nena])).added).toHaveLength(1);

    const people = [person()];
    await phone(app).post('/owner/member-list').send({ people, agreed: true }).expect(401);
    await phone(app).post('/owner/member-list/check').send({ people }).expect(401);
    await shop.agent.post('/owner/member-list').send({ people }).expect(400);
    const many = (n: number) => Array.from({ length: n }, () => ({ ...nena }));
    await shop.agent
      .post('/owner/member-list')
      .send({ people: many(MEMBER_LIST_BATCH + 1), agreed: true })
      .expect(400);
    await shop.agent
      .post('/owner/member-list/check')
      .send({ people: many(MEMBER_LIST_MAX + 1) })
      .expect(400);
    // One wrong number saves nothing from the batch.
    const good = person({ name: 'Not Saved' });
    await shop.agent
      .post('/owner/member-list')
      .send({ people: [good, person({ phone: '0917 123' })], agreed: true })
      .expect(422);
    expect(await check(shop, [good])).toEqual([]);
  });

  it('a full list with long emails fits in one check', async () => {
    const shop = await liveShop(app, 'listfull');
    const people = Array.from({ length: MEMBER_LIST_MAX }, (_, i) => ({
      phone: `0917 ${String(100 + (i % 900))} ${String(1000 + i)}`,
      email: `${'maria.clara.delos.santos.reyes'}${i}@example-business.com.ph`,
    }));
    await shop.agent.post('/owner/member-list/check').send({ people }).expect(200);
  });
});
