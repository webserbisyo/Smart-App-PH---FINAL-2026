import { describe, expect, it } from 'vitest';
import { DEMO_STARTER_PIN } from '../src/mocks/member-pins';
import { setMockOwnerSlug } from '../src/mocks/store';
import { errorCode, mnl, testStore } from './helpers';

const SLUG = 'kanto-smash';
const typed = {
  name: 'Aling Nena',
  phone: '0917 555 4100',
  email: null,
  stamps: 3,
  agreed: true,
  sharedPhoneOk: false,
} as const;

function shop() {
  setMockOwnerSlug(SLUG);
  return testStore(mnl('2026-11-02 12:00')).store;
}

describe('members the shop adds and PIN login on sample data (T216)', () => {
  it('adds a member, opens with the starter PIN, then only with their own', async () => {
    const { ownerMembers, customerAuth, storefront } = shop();
    const made = await ownerMembers.addMember(typed);
    expect(made.member).toMatchObject({ email: null, balance: 3, pin: { state: 'starter' } });

    const who = made.member.memberCode ?? '';
    const first = await customerAuth.loginWithPin({ slug: SLUG, who, pin: made.pin });
    expect(first).toMatchObject({ step: 'setup', name: 'Aling Nena', pinLength: 4 });
    // The starter PIN alone shows no card.
    expect(await storefront.getMyAccount({ slug: SLUG })).toBeNull();
    const own = { slug: SLUG, name: 'Aling Nena', phone: typed.phone, agreed: true } as const;
    expect(await errorCode(customerAuth.setUpPin({ ...own, pin: '1234' }))).toBe('pin_too_easy');
    const account = await customerAuth.setUpPin({ ...own, pin: '7294' });
    expect(account).toMatchObject({ email: null, balance: 3 });

    await customerAuth.signOutCustomer();
    const wrong = customerAuth.loginWithPin({ slug: SLUG, who, pin: made.pin });
    expect(await errorCode(wrong)).toBe('pin_login_failed');
    const again = await customerAuth.loginWithPin({ slug: SLUG, who: typed.phone, pin: '7294' });
    expect(again).toEqual({ step: 'in' });
    const seen = await ownerMembers.getMember({ customerId: made.member.id });
    expect(seen.pin.state).toBe('own');
    expect(seen.changes.map((c) => c.what)).toEqual(['own_pin', 'added']);
  });

  it('asks before two cards share a number, and keeps one email to one card', async () => {
    const { ownerMembers } = shop();
    await ownerMembers.addMember({ ...typed, email: 'nena@example.com' });
    expect(await errorCode(ownerMembers.addMember(typed))).toBe('member_phone_shared');
    const other = { ...typed, sharedPhoneOk: true };
    const taken = ownerMembers.addMember({ ...other, email: 'Nena@example.com' });
    expect(await errorCode(taken)).toBe('member_email_taken');
    const second = await ownerMembers.addMember(other);
    const fixed = await ownerMembers.editMember({
      customerId: second.member.id,
      name: 'Tito Boy',
      phone: '0917 555 4101',
      email: 'boy@example.com',
    });
    expect(fixed).toMatchObject({
      id: second.member.id,
      name: 'Tito Boy',
      email: 'boy@example.com',
    });
  });

  it('every sample member opens with the demo starter PIN', async () => {
    const { ownerMembers, customerAuth } = shop();
    const page = await ownerMembers.listCustomers({
      filter: 'all',
      q: '',
      stamps: null,
      sort: 'name',
      cursor: 0,
      limit: 1,
    });
    const who = page.rows[0]?.memberCode ?? '';
    const result = await customerAuth.loginWithPin({ slug: SLUG, who, pin: DEMO_STARTER_PIN });
    expect(result.step).toBe('setup');
  });
});
