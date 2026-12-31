import { describe, expect, it } from 'vitest';
import {
  AdminInboxSchema,
  AdminOfflineDevicesSchema,
  AdminShopListSchema,
  AdminTodaySchema,
  TrackingSummarySchema,
  type SupportSession,
} from '@smartapp/core';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';
import { mockOwnerAuth } from '../src/mocks/owner-auth';

const START = mnl('2026-11-13 12:00');

function store(scenario = {}) {
  setMockOwnerSlug('kanto-smash');
  setMockSupportSession(null);
  return testStore(START, scenario).store;
}

describe('Super Admin mock (T88 to T92)', () => {
  it('Today lists what needs the founder, with numbers that add up', async () => {
    const s = store();
    const today = await s.platform.getAdminToday();
    expect(AdminTodaySchema.safeParse(today).success).toBe(true);
    const kinds = today.needs.map((n) => n.kind);
    expect(kinds).toContain('payment');
    expect(kinds).toContain('go_live');
    expect(kinds).toContain('tracking_failed');
    expect(kinds[0]).toBe('payment');
    expect(today.funnel.visits).toBeGreaterThanOrEqual(today.funnel.leads);
    expect(today.funnel.leads).toBeGreaterThanOrEqual(today.funnel.signedUp);
    expect(today.funnel.signedUp).toBeGreaterThanOrEqual(today.funnel.live);
    expect(today.payingShops).toBeLessThanOrEqual(today.liveShops);
  });

  it('Messages: newest chat first, unread until it is on screen (T253)', async () => {
    const s = store();
    const inbox = await s.platform.getAdminInbox();
    expect(AdminInboxSchema.safeParse(inbox).success).toBe(true);
    const times = inbox.rows.map((r) => Date.parse(r.last.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    const wrote = inbox.rows.find((r) => r.unseen > 0);
    if (!wrote) throw new Error('the sample data has no unread chat');
    const again = async () =>
      (await s.platform.getAdminInbox()).rows.find((r) => r.shopId === wrote.shopId)?.unseen;
    // Opening the shop alone reads nothing.
    await s.platform.getAdminShop({ shopId: wrote.shopId });
    expect(await again()).toBe(wrote.unseen);
    await s.platform.markBillingSeen({ shopId: wrote.shopId });
    expect(await again()).toBe(0);
    expect((await s.platform.getAdminInbox()).unread).toBe(inbox.unread - 1);
  });

  it('chips count shops, search finds an owner, leads are their own list', async () => {
    const s = store();
    const all = await s.platform.listAdminShops({ filter: 'all' });
    expect(AdminShopListSchema.safeParse(all).success).toBe(true);
    expect(all.rows).toHaveLength(20);
    expect(all.counts.leads).toBe(6);
    const found = await s.platform.listAdminShops({ filter: 'all', q: 'paolo' });
    expect(found.rows.map((r) => r.slug)).toEqual(['kanto-smash']);
    const asked = await s.platform.listAdminShops({ filter: 'setting_up' });
    expect(asked.rows.length).toBe(5);
  });

  it('approve to go live starts the trial then; a payment needs approving, a reject says why', async () => {
    const s = store();
    const { rows } = await s.platform.listAdminShops({ filter: 'needs_you' });
    const waiting = rows.find((r) => r.stage === 'asked');
    expect(waiting).toBeDefined();
    const live = await s.platform.approveGoLive({ shopId: waiting?.id ?? '' });
    expect(live.stage).toBe('live');
    expect(live.planStatus).toBe('trial');
    expect(live.trialEndsAt).toBe(
      new Date(new Date(START).getTime() + 14 * 86_400_000).toISOString(),
    );
    expect(live.thread.at(-1)?.kind).toBe('live');

    const paying = rows.find((r) => r.pending !== null);
    const pending = paying?.pending;
    expect(pending).toBeTruthy();
    expect(
      await errorCode(
        s.platform.reviewPlanPayment({
          shopId: paying?.id ?? '',
          paymentId: pending?.id ?? '',
          verdict: 'approve',
          amount: 100,
          amountReason: null,
        }),
      ),
    ).toBe('invalid_input');
    const rejected = await s.platform.reviewPlanPayment({
      shopId: paying?.id ?? '',
      paymentId: pending?.id ?? '',
      verdict: 'reject',
      reason: 'unreadable',
    });
    expect(rejected.pending).toBeNull();
    expect(rejected.thread.at(-1)).toMatchObject({ kind: 'rejected', reason: 'unreadable' });
  });

  it('record a payment, extra days, close at the period end, delete only with the name', async () => {
    const s = store();
    const { rows } = await s.platform.listAdminShops({ filter: 'overdue' });
    const late = rows[0];
    expect(late).toBeDefined();
    const paid = await s.platform.recordPlanPayment({
      shopId: late?.id ?? '',
      months: 1,
      method: 'cash',
      reference: 'CASH-1113',
      amount: 39_900,
      note: 'Paid at the bazaar',
    });
    expect(paid.planStatus).toBe('active');
    expect(paid.activity[0]?.kind).toBe('payment_recorded');
    expect(paid.activity[0]?.events).toContain('Purchase');

    const more = await s.platform.extendPlan({
      shopId: late?.id ?? '',
      days: 7,
      reason: 'Typhoon week',
    });
    expect(more.paidUntil).not.toBe(paid.paidUntil);

    const closing = await s.platform.closeShop({
      shopId: late?.id ?? '',
      reason: 'owner_asked',
      when: 'period_end',
      note: null,
    });
    expect(closing.stage).toBe('live');
    expect(closing.closesOn).toBe(more.paidUntil);

    const closed = (await s.platform.listAdminShops({ filter: 'closed' })).rows[0];
    expect(
      await errorCode(s.platform.deleteShop({ shopId: closed?.id ?? '', confirmName: 'nope' })),
    ).toBe('name_mismatch');
    await s.platform.deleteShop({ shopId: closed?.id ?? '', confirmName: closed?.name ?? '' });
    expect((await s.platform.listAdminShops({ filter: 'closed' })).rows).toHaveLength(0);
  });

  it('help mode locks plan payments and the password while it lasts (T91)', async () => {
    const s = store();
    const session: SupportSession = await s.platform.startSupport({
      shopId: 'shop_kanto-smash',
      reason: 'set_up',
    });
    setMockSupportSession(session);
    expect(
      await errorCode(
        s.ownerSettings.submitPlanPayment({
          months: 1,
          method: 'gcash',
          reference: '1234 567 890',
          proofPath: 'uploads/plan_proof/a.webp',
        }),
      ),
    ).toBe('support_locked');
    expect((await s.onboarding.getOnboarding()).helpedNow).toBe(true);
    const shop = await s.platform.getAdminShop({ shopId: 'shop_kanto-smash' });
    expect(shop.activity[0]).toMatchObject({ kind: 'support', minutes: 60, reason: 'set_up' });
    await s.platform.endSupport();
    setMockSupportSession(null);
    expect((await s.onboarding.getOnboarding()).helpedNow).toBe(false);
  });

  it('owner side: ask to go live needs the 4 steps, then shows on Today', async () => {
    const s = store({ stage: 'setting_up' });
    const before = await s.onboarding.getOnboarding();
    expect(before.stage).toBe('setting_up');
    const asked = await s.onboarding.askToGoLive();
    expect(asked.stage).toBe('asked');
    const today = await s.platform.getAdminToday();
    expect(
      today.needs.some((n) => n.kind === 'go_live' && n.shopName === 'Kanto Smash Burgers'),
    ).toBe(true);
  });

  it('tracking: switching off skips events; Retry clears failures; a lead is logged with a masked phone', async () => {
    const s = store();
    const t0 = await s.platform.getTracking();
    expect(TrackingSummarySchema.safeParse(t0).success).toBe(true);
    expect(t0.failed).toBe(2);
    const retried = await s.platform.retryTrackEvents();
    expect(retried.failed).toBe(0);
    await s.platform.setTracking({ sending: false, testMode: false });
    await s.onboarding.saveSignupLead({
      fullName: 'Ana Reyes',
      email: 'ana@example.com',
      phone: '+639171112222',
      termsVersion: '2026-11',
      source: { channel: 'facebook_ad', campaign: 'nov-launch-food' },
      eventId: 'lead:test-0001',
      fbp: null,
      fbc: null,
      pageUrl: 'https://app.webserbisyo.com/signup',
    });
    const after = await s.platform.getTracking();
    expect(after.events[0]).toMatchObject({
      name: 'Lead',
      status: 'skipped',
      subject: '0917 ••• 2222',
    });
    const leads = await s.platform.listLeads();
    expect(leads[0]?.fullName).toBe('Ana Reyes');
  });

  it('short sign up: a lead and a shop with no owner name or city; one Lead per sign up (T249)', async () => {
    const s = store();
    const lead = {
      phone: '+639171112222',
      shopName: 'Aling Nena',
      shopKind: 'food' as const,
      termsVersion: '2026-11',
      source: { channel: 'direct' as const, campaign: null },
      eventId: 'lead:test-0002',
      fbp: null,
      fbc: null,
      pageUrl: 'https://app.webserbisyo.com/signup',
    };
    const first = await s.onboarding.saveSignupLead({ ...lead, email: 'worng@example.com' });
    expect(first.isNew).toBe(true);
    // The corrected email is saved as its own lead, and Meta hears nothing new.
    const second = await s.onboarding.saveSignupLead({
      ...lead,
      email: 'right@example.com',
      leadSent: true,
    });
    expect(second.isNew).toBe(false);
    const { events } = await s.platform.getTracking();
    expect(events.filter((e) => e.eventId === lead.eventId)).toHaveLength(1);
    const saved = (await s.platform.listLeads()).find((l) => l.email === 'right@example.com');
    expect(saved).toMatchObject({
      named: false,
      fullName: 'No name yet',
      shopName: 'Aling Nena',
      shopKind: 'food',
    });

    // A shop with no city loads in the list and on its page.
    const { rows } = await s.platform.listAdminShops({ filter: 'setting_up' });
    const bare = rows.find((r) => r.city === '');
    expect(bare).toMatchObject({ ownerName: 'No name yet', ownerSetupDone: 0 });
    const detail = await s.platform.getAdminShop({ shopId: bare?.id ?? '' });
    expect(detail.ownerSteps.map((o) => o.done)).toEqual([false, false, false]);
  });

  it('a new sample owner has no shop until they make it, then that one (T249)', async () => {
    const s = store();
    const email = 'fresh.owner@example.com';
    await mockOwnerAuth.signUp({ email });
    await mockOwnerAuth.verifySignupCode({ email, code: '123456' });
    try {
      expect(await s.onboarding.getMyShop()).toBeNull();
      const made = await s.onboarding.registerShop({
        leadId: null,
        shop: {
          shopName: 'Fresh Lumpia',
          kind: 'food',
          city: '',
          facebookPage: null,
          brandColor: null,
        },
        eventId: 'reg:test-0003',
        fbp: null,
        fbc: null,
        pageUrl: 'https://app.webserbisyo.com/signup',
      });
      expect(made.ownerSteps.every((o) => !o.done)).toBe(true);
      expect(await s.onboarding.getMyShop()).toMatchObject({ name: 'Fresh Lumpia' });
      // A new picture alone never turns the name guessed from the email into theirs.
      const { name, avatar } = await s.ownerSettings.getProfile();
      expect(await s.ownerSettings.saveProfile({ avatar })).toMatchObject({ name, unnamed: true });
      const typed = await s.ownerSettings.saveProfile({ name: 'Nena Cruz', avatar });
      expect(typed).toMatchObject({ name: 'Nena Cruz', unnamed: false });
    } finally {
      await mockOwnerAuth.signOut();
    }
  });

  it('the city saves with the shop facts, and an older page never wipes it (T249)', async () => {
    const s = store();
    const { shop } = await s.ownerSettings.getSettings();
    expect(shop.city).toBe('Marikina');
    await s.ownerSettings.saveShopFacts({ ...shop, city: 'Pasig' });
    const older = { name: shop.name, contact: shop.contact };
    expect((await s.ownerSettings.saveShopFacts(older)).shop.city).toBe('Pasig');
    // A sample shop's owner has a password: changing it needs a code.
    expect(
      await errorCode(s.ownerSettings.setFirstPassword({ newPassword: 'My-first-pass-1' })),
    ).toBe('not_allowed');
  });

  it('billing Test tools move a test shop through every plan state (T140)', async () => {
    const s = store();
    const { rows } = await s.platform.listAdminShops({ filter: 'all' });
    const live = rows.find((r) => r.stage === 'live' && !r.hasDemoData && r.pending === null);
    expect(live).toBeDefined();
    const shopId = live?.id ?? '';
    // Not a test shop: no card, and the tools refuse.
    expect((await s.platform.getAdminShop({ shopId })).testTools).toBe(false);
    expect(await errorCode(s.platform.testPlan({ shopId, action: 'paused' }))).toBe(
      'invalid_transition',
    );
    expect((await s.platform.setTestShop({ shopId, isTest: true })).testTools).toBe(true);
    const status = async (action: Parameters<typeof s.platform.testPlan>[0]['action']) =>
      (await s.platform.testPlan({ shopId, action })).planStatus;
    expect(await status('trial_ending')).toBe('trial');
    expect(await status('due')).toBe('due');
    expect(await status('overdue')).toBe('overdue');
    expect(await status('grace_last')).toBe('overdue');
    expect(await status('paused')).toBe('paused');
    // Paused, but the payment went in on the last day of grace: open while it waits.
    const held = await s.platform.testPlan({ shopId, action: 'held' });
    expect(held.planStatus).toBe('overdue');
    expect(held.pending).not.toBeNull();
    expect(await errorCode(s.platform.testPlan({ shopId, action: 'payment' }))).toBe(
      'payment_not_pending',
    );
    expect(await status('paid')).toBe('active');
  });
  it('Offline phones: needing a look first; the shop switch is for test or sample shops only (T182)', async () => {
    const s = store();
    const list = await s.platform.listOfflineDevices();
    expect(AdminOfflineDevicesSchema.safeParse(list).success).toBe(true);
    expect(list.rows.map((r) => r.label)).toEqual(['B', 'A']);
    const shopId = list.rows[0]?.shopId ?? '';
    expect((await s.platform.getAdminShop({ shopId })).offlineSales).toBe(true);

    // A real (not test, not sample) shop can't turn it on.
    const all = await s.platform.listAdminShops({ filter: 'all' });
    const real = all.rows.find((r) => !r.isTest && !r.hasDemoData);
    expect(await errorCode(s.platform.setOfflineSales({ shopId: real?.id ?? '', on: true }))).toBe(
      'not_allowed',
    );

    // Turning the sample shop off turns its phones off.
    expect((await s.platform.setOfflineSales({ shopId, on: false })).offlineSales).toBe(false);
    expect((await s.platform.listOfflineDevices()).rows).toHaveLength(0);
  });
});
