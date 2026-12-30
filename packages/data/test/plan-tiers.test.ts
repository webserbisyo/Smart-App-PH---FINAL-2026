import { describe, expect, it } from 'vitest';
import {
  AdminShopDetailSchema,
  PlanSchema,
  addDays,
  type SubmitPlanPaymentInput,
} from '@smartapp/core';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const START = mnl('2026-12-27 12:00');
const TODAY = '2026-12-27';
const SHOP = 'shop_kanto-smash';

// Starter paid 17 days ago for 31 days, so 14 days are left: 399 × 14 / 31 = ₱180.
const CREDIT = 18_000;
const MOVE_TODAY = 81_900;

function open(plan: MockScenario['plan']) {
  setMockOwnerSlug('kanto-smash');
  setMockSupportSession(null);
  return testStore(START, { plan });
}

const pay = (part: Partial<SubmitPlanPaymentInput> = {}): SubmitPlanPaymentInput => ({
  months: 1,
  method: 'gcash',
  reference: '1234567890',
  proofPath: 'uploads/plan_proof/pro.webp',
  ...part,
});

describe('Starter and Pro on sample data (T225)', () => {
  it('a normal shop never sees Pro', async () => {
    const { store } = open('default');
    const plan = await store.ownerSettings.getPlan();
    expect(plan).toMatchObject({ name: 'starter', payFor: 'starter', proOpen: false, move: null });
    expect(await errorCode(store.ownerSettings.submitPlanPayment(pay({ moveAsOf: TODAY })))).toBe(
      'plan_changed',
    );
  });

  it('moves up: the bill, our check, then Pro with its order emails; Undo puts it all back', async () => {
    const { store } = open('pro-open');
    const plan = PlanSchema.parse(await store.ownerSettings.getPlan());
    expect(plan.move).toMatchObject({ asOf: TODAY, days: 14, credit: CREDIT });
    expect(plan.move?.choices[0]).toMatchObject({ months: 1, amount: MOVE_TODAY });
    expect((await store.ownerSettings.getNotificationPrefs()).orderEmails).toBe(false);

    const sent = await store.ownerSettings.submitPlanPayment(pay({ moveAsOf: plan.move?.asOf }));
    expect(sent.name).toBe('starter');
    expect(sent.move).toBeNull();
    expect(sent.pending).toMatchObject({ tier: 'pro', amount: MOVE_TODAY, credit: CREDIT });

    const paymentId = sent.pending?.id ?? '';
    const approved = AdminShopDetailSchema.parse(
      await store.platform.reviewPlanPayment({
        shopId: SHOP,
        paymentId,
        verdict: 'approve',
        amount: null,
        amountReason: null,
      }),
    );
    expect(approved).toMatchObject({ planTier: 'pro', priceMonthly: 99_900, move: null });
    expect(approved.activity.map((a) => a.kind)).toContain('moved_to_pro');
    expect(await store.ownerSettings.getPlan()).toMatchObject({
      name: 'pro',
      payFor: 'pro',
      paidUntil: plan.move?.choices[0]?.coversUntil,
    });
    expect((await store.ownerSettings.getNotificationPrefs()).orderEmails).toBe(true);

    await store.platform.undoPlanApproval({ shopId: SHOP, paymentId });
    expect(await store.ownerSettings.getPlan()).toMatchObject({
      name: 'starter',
      paidUntil: plan.paidUntil,
      pending: { status: 'pending', amount: MOVE_TODAY },
    });
  });

  it('a payment whose days came off the move is voided only after the move itself', async () => {
    const { store } = open('pro-open');
    const before = await store.platform.getAdminShop({ shopId: SHOP });
    const cash = { shopId: SHOP, months: 1, method: 'cash', note: null } as const;
    const starter = await store.platform.recordPlanPayment({
      ...cash,
      reference: 'CASH-00',
      amount: 39_900,
    });
    const move = starter.move?.choices[0];
    const pro = await store.platform.recordPlanPayment({
      ...cash,
      reference: 'CASH-01',
      amount: move?.amount ?? 0,
      move: true,
    });
    expect(pro).toMatchObject({ planTier: 'pro', paidUntil: move?.coversUntil });
    const idOf = (reference: string) =>
      pro.payments.find((p) => p.reference === reference)?.id ?? '';
    const undo = (reference: string) =>
      store.platform.voidPlanPayment({
        shopId: SHOP,
        paymentId: idOf(reference),
        reason: 'The cash was short',
      });
    expect(await errorCode(undo('CASH-00'))).toBe('plan_void_newer');
    expect(await undo('CASH-01')).toMatchObject({
      planTier: 'starter',
      paidUntil: starter.paidUntil,
    });
    expect((await undo('CASH-00')).paidUntil).toBe(before.paidUntil);
  });

  it('goes back to Starter after the paid days, or keeps Pro until Starter is paid', async () => {
    const { store, clock } = open('pro');
    const plan = await store.ownerSettings.getPlan();
    const from = addDays(plan.paidUntil ?? '', 1);
    const leaving = await store.ownerSettings.setPlanNext({ tier: 'starter' });
    expect(leaving).toMatchObject({ name: 'pro', payFor: 'starter', priceMonthly: 39_900 });
    expect(leaving.next).toEqual({ tier: 'starter', from });
    expect((await store.ownerSettings.setPlanNext({ tier: 'pro' })).next).toBeNull();

    await store.ownerSettings.setPlanNext({ tier: 'starter' });
    const waiting = await store.ownerSettings.submitPlanPayment(pay());
    expect(waiting.pending).toMatchObject({ tier: 'starter', amount: 39_900 });
    expect(waiting.pending?.coversFrom).toBe(plan.paidUntil);
    expect(await errorCode(store.ownerSettings.setPlanNext({ tier: 'pro' }))).toBe(
      'plan_payment_waiting',
    );
    clock.now = new Date(mnl(`${from} 00:01`));
    expect((await store.ownerSettings.getPlan()).name).toBe('starter');
  });

  it('Super Admin moves a shop with no payment, never over a waiting one', async () => {
    const { store } = open('pro-checking');
    expect(await errorCode(store.platform.setShopPlan({ shopId: SHOP, tier: 'pro' }))).toBe(
      'plan_payment_waiting',
    );
    const { store: other } = open('pro-open');
    const pro = await other.platform.setShopPlan({ shopId: SHOP, tier: 'pro' });
    expect(pro).toMatchObject({ planTier: 'pro', priceMonthly: 99_900 });
    const starter = await other.platform.setShopPlan({ shopId: SHOP, tier: 'starter' });
    expect(starter).toMatchObject({ planTier: 'starter', paidUntil: pro.paidUntil });
  });
});
