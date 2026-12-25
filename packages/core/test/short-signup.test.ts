import { describe, expect, it } from 'vitest';
import {
  AdminLeadSchema,
  AdminShopRowSchema,
  canAskToGoLive,
  OWNER_STEPS,
  OwnerOnboardingSchema,
  RegisterShopInputSchema,
  ShopFactsSchema,
  SignUpSchema,
  SignupLeadInputSchema,
  slugCandidates,
} from '../src/index.js';

// Short sign up (T215): name, city and password come after, and pages opened before the change keep working.
const AT = '2026-12-27T00:00:00.000Z';
const lead = {
  email: 'Nena@Example.com',
  phone: '+639171234567',
  termsVersion: '2026-11',
  source: { channel: 'direct', campaign: null },
  eventId: 'Lead-12345678',
  fbp: null,
  fbc: null,
  pageUrl: 'https://app.example.com/signup',
};
const register = {
  leadId: null,
  eventId: 'CompleteRegistration-1',
  fbp: null,
  fbc: null,
  pageUrl: 'https://app.example.com/signup',
};
const steps = (done: boolean) =>
  (['items', 'look', 'hours', 'payments'] as const).map((step) => ({ step, done }));
const owner = (missing?: (typeof OWNER_STEPS)[number]) =>
  OWNER_STEPS.map((step) => ({ step, done: step !== missing }));

describe('short sign up', () => {
  it('a lead needs no owner name, and carries the shop', () => {
    const parsed = SignupLeadInputSchema.parse({
      ...lead,
      shopName: ' Aling Nena ',
      shopKind: 'food',
    });
    expect(parsed).toMatchObject({
      fullName: null,
      shopName: 'Aling Nena',
      shopKind: 'food',
      leadSent: false,
    });
  });

  it('the form from before still sends its name and no shop', () => {
    const parsed = SignupLeadInputSchema.parse({ ...lead, fullName: 'Ana Cruz' });
    expect(parsed).toMatchObject({ fullName: 'Ana Cruz', shopName: null, shopKind: null });
    expect(SignUpSchema.parse({ email: 'a@b.co', fullName: 'Ana' }).fullName).toBe('Ana');
    expect(SignUpSchema.parse({ email: 'a@b.co' }).fullName).toBeNull();
  });

  it('a shop is made without a city or a password; one letter is not a city', () => {
    const parsed = RegisterShopInputSchema.parse({
      ...register,
      shop: { shopName: 'Aling Nena', kind: 'food' },
    });
    expect(parsed).toMatchObject({ password: null, shop: { city: '', facebookPage: null } });
    const short = { ...register, shop: { shopName: 'Aling Nena', kind: 'food', city: 'C' } };
    expect(RegisterShopInputSchema.safeParse(short).success).toBe(false);
  });

  it('Settings saves a city, and an old page that sends none changes nothing', () => {
    const contact = {
      phone: null,
      messengerUsername: null,
      facebookUrl: null,
      googleReviewUrl: null,
      address: null,
      showAddress: true,
      pin: null,
      pickupNote: null,
    };
    expect(ShopFactsSchema.parse({ name: 'A', contact }).city).toBeUndefined();
    expect(ShopFactsSchema.parse({ name: 'A', contact, city: ' Calamba ' }).city).toBe('Calamba');
    expect(ShopFactsSchema.safeParse({ name: 'A', contact, city: 'C' }).success).toBe(false);
  });

  it('asking to go live needs the 4 steps AND the name, city and password', () => {
    expect(canAskToGoLive('setting_up', steps(true), owner())).toBe(true);
    for (const missing of OWNER_STEPS)
      expect(canAskToGoLive('setting_up', steps(true), owner(missing))).toBe(false);
    expect(canAskToGoLive('setting_up', steps(false), owner())).toBe(false);
    expect(canAskToGoLive('asked', steps(true), owner())).toBe(false);
  });

  it('with no city the link is the shop name, then numbered', () => {
    expect(slugCandidates('Aling Nena', '')).toEqual([
      'aling-nena',
      'aling-nena-2',
      'aling-nena-3',
      'aling-nena-4',
      'aling-nena-5',
    ]);
  });

  it('a shop with no city and a lead with no name load in Super Admin', () => {
    const row = {
      id: 'a',
      slug: 'abc',
      name: 'Shop',
      kind: 'food',
      city: '',
      ownerName: 'No name yet',
      ownerEmail: 'a@b.co',
      ownerPhone: null,
      stage: 'setting_up',
      planStatus: null,
      trialEndsAt: null,
      paidUntil: null,
      graceUntil: null,
      priceMonthly: 39900,
      storageUsedBytes: 0,
      storageLimitBytes: 5,
      orders7d: 0,
      members: 0,
      lastActiveAt: null,
      createdAt: AT,
      askedAt: null,
      liveAt: null,
      closedAt: null,
      closesOn: null,
      source: { channel: 'direct', campaign: null },
      flags: [],
      pending: null,
      setupDone: 0,
      hasDemoData: false,
    };
    expect(AdminShopRowSchema.parse(row).city).toBe('');
    const old = {
      id: 'l',
      fullName: 'Ana',
      email: 'a@b.co',
      phone: '+639171234567',
      createdAt: AT,
      source: row.source,
      contactedAt: null,
    };
    expect(AdminLeadSchema.parse(old)).toMatchObject({
      named: true,
      shopName: null,
      shopKind: null,
    });
  });

  it('an answer from the API before this change still reads', () => {
    const before = {
      stage: 'setting_up',
      askedAt: null,
      liveAt: null,
      steps: steps(false),
      helpedNow: false,
    };
    expect(OwnerOnboardingSchema.parse(before)).toMatchObject({ ownerSteps: [], facebook: false });
  });
});
