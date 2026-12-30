import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  FirstPinSchema,
  OwnerOrderCreatedSchema,
  OwnerOrderSchema,
  type PersonInput,
  RECEIPT_START,
  type ReceiptLook,
  ReceiptSettingsSchema,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Db } from '../../src/db/db.service.js';
import { integrationApp, liveShop, phone, putOnPro, signedIn } from './support.js';

type Shop = Awaited<ReturnType<typeof liveShop>>;
type Agent = ReturnType<typeof phone>;

const ADMIN = { userId: null, shopId: null, role: 'admin' } as const;
const LOOK: ReceiptLook = {
  logo: false,
  address: true,
  served: false,
  stamps: false,
  qr: 'review',
  lastLine: 'Balik po kayo!',
};

describe('the shop’s receipt (T234)', () => {
  let app: NestExpressApplication;
  let db: Db;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
  });
  afterAll(async () => {
    await app.close();
  });

  const pro = async (name: string): Promise<Shop> => {
    const shop = await liveShop(app, name, { gcash: true });
    await putOnPro(app, shop.shopId);
    return shop;
  };
  const enter = async (shop: Shop, name: string, role: PersonInput['role'], pin: string) => {
    const input: PersonInput = { name, role, avatar: { kind: 'initials', theme: 'sky' } };
    const first = FirstPinSchema.parse(
      (await shop.agent.post('/owner/team').send(input).expect(201)).body,
    );
    const agent = await signedIn(app, shop.email);
    await agent.post('/owner/team/devices').send({ name }).expect(201);
    await agent.post('/staff/login').send({ staffId: first.person.id, pin: first.pin }).expect(200);
    await agent.post('/staff/pin').send({ pin }).expect(200);
    return agent;
  };
  const read = async (agent: Agent) =>
    ReceiptSettingsSchema.parse((await agent.get('/owner/receipt').expect(200)).body);
  const facts = (shop: Shop, showAddress: boolean) =>
    db.run(ADMIN, () =>
      db.tx.execute(sql`
        update public.shop_settings
        set address = '12 Rizal St., Marikina', show_address = ${showAddress},
            google_review_url = 'https://g.page/r/tests/review', facebook_url = null
        where tenant_id = ${shop.shopId}::uuid`),
    );

  it('starts with everything on, then keeps what the owner saves', async () => {
    const shop = await pro('receipt-owner');
    await facts(shop, true);
    expect(await read(shop.agent)).toEqual({
      look: RECEIPT_START,
      address: '12 Rizal St., Marikina',
      reviewUrl: 'https://g.page/r/tests/review',
      facebookUrl: null,
    });

    const saved = await shop.agent.put('/owner/receipt').send(LOOK).expect(200);
    expect(ReceiptSettingsSchema.parse(saved.body).look).toEqual(LOOK);
    // Saved a second time over the first, and an empty last line stays empty.
    await shop.agent
      .put('/owner/receipt')
      .send({ ...LOOK, qr: 'none', lastLine: '   ' })
      .expect(200);
    expect((await read(shop.agent)).look).toEqual({ ...LOOK, qr: 'none', lastLine: '' });
  });

  it('never gives out an address the shop hides from customers', async () => {
    const shop = await pro('receipt-hidden');
    await facts(shop, false);
    expect((await read(shop.agent)).address).toBeNull();
  });

  it('a cashier reads it to print, but only the owner changes it; the kitchen has no use for it', async () => {
    const shop = await pro('receipt-team');
    const cashier = await enter(shop, 'Jen Flores', 'cashier', '4821');
    const manager = await enter(shop, 'Mika Santos', 'manager', '7306');
    const kitchen = await enter(shop, 'Carlo Reyes', 'kitchen', '7305');
    for (const agent of [cashier, manager]) {
      expect((await read(agent)).look).toEqual(RECEIPT_START);
      await agent.put('/owner/receipt').send(LOOK).expect(403);
    }
    await kitchen.get('/owner/receipt').expect(403);
    await phone(app).get('/owner/receipt').expect(401);
    expect((await read(shop.agent)).look).toEqual(RECEIPT_START);
  });

  it('refuses what does not fit on paper, and anything it does not know', async () => {
    const shop = await pro('receipt-bad');
    for (const bad of [
      { ...LOOK, lastLine: 'x'.repeat(81) },
      { ...LOOK, qr: 'https://evil.test' },
      { ...LOOK, tenantId: randomUUID() },
      { logo: true },
    ])
      await shop.agent.put('/owner/receipt').send(bad).expect(400);
    expect((await read(shop.agent)).look).toEqual(RECEIPT_START);
  });

  it('one shop’s receipt never changes another’s, and Starter has its own receipt too (T256)', async () => {
    const a = await pro('receipt-a');
    const b = await pro('receipt-b');
    await a.agent.put('/owner/receipt').send(LOOK).expect(200);
    expect((await read(b.agent)).look).toEqual(RECEIPT_START);

    const starter = await liveShop(app, 'receipt-starter');
    expect((await read(starter.agent)).look).toEqual(RECEIPT_START);
    await starter.agent.put('/owner/receipt').send(LOOK).expect(200);
    expect((await read(starter.agent)).look).toEqual(LOOK);
    expect((await read(a.agent)).look).toEqual(LOOK);
  });

  it('an order says who took it, for “Served by”', async () => {
    const shop = await pro('receipt-served');
    const cashier = await enter(shop, 'Jen Flores', 'cashier', '4821');
    const sell = async (agent: Agent) => {
      const made = await agent
        .post('/owner/orders')
        .send({
          payload: {
            type: 'walk_in',
            scheduledAt: null,
            lines: [
              {
                itemId: shop.itemId,
                variantId: shop.variantId,
                optionIds: [],
                qty: 1,
                note: '',
              },
            ],
            customer: { kind: 'guest', name: '', phone: null },
            delivery: null,
            deliveryFee: null,
            paymentMethod: 'cash',
            paymentAccountId: null,
            note: null,
            useReward: false,
            override: false,
          },
          pay: { kind: 'paid', amount: null },
          handedOver: true,
          clientKey: randomUUID(),
        })
        .expect(200);
      const { orderId } = OwnerOrderCreatedSchema.parse(made.body);
      return OwnerOrderSchema.parse((await agent.get(`/owner/orders/${orderId}`).expect(200)).body);
    };
    const hers = await sell(cashier);
    expect(hers.takenBy).toMatchObject({ kind: 'staff', person: { name: 'Jen Flores' } });
    expect(hers.memberStamps).toBeNull();
    expect((await sell(shop.agent)).takenBy).toEqual({ kind: 'owner' });
  });
});
