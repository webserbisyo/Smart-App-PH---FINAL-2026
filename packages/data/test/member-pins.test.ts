import { describe, expect, it } from 'vitest';
import { DEMO_STARTER_PIN } from '../src/mocks/member-pins';
import { setMockOwnerSlug } from '../src/mocks/session';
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

  it('lets a member change their mobile, email, PIN and default address (T217)', async () => {
    const { ownerMembers, customerAuth, storefront } = shop();
    const made = await ownerMembers.addMember(typed);
    const slug = SLUG;
    const who = made.member.memberCode ?? '';
    await customerAuth.loginWithPin({ slug, who, pin: made.pin });
    await customerAuth.setUpPin({
      slug,
      name: 'Aling Nena',
      phone: typed.phone,
      pin: '7294',
      agreed: true,
    });

    const move = { slug, name: 'Nena', phone: '0917 555 4200' };
    expect(await errorCode(customerAuth.saveMyDetails({ ...move, proof: null }))).toBe(
      'confirm_needed',
    );
    expect(await errorCode(customerAuth.saveMyDetails({ ...move, proof: { pin: '1111' } }))).toBe(
      'pin_wrong',
    );
    await customerAuth.saveMyDetails({ ...move, proof: { pin: '7294' } });

    const email = 'nena@example.com';
    const { devCode } = await customerAuth.sendCustomerCode({ email });
    const code = devCode ?? '';
    const changed = await customerAuth.saveMyEmail({ slug, email, code });
    expect(changed).toMatchObject({ name: 'Nena', phone: '+639175554200', email });

    // The email on the card now proves it is them.
    await customerAuth.saveMyPin({ slug, pin: '8305', proof: { code } });
    expect(await customerAuth.loginWithPin({ slug, who, pin: '8305' })).toEqual({ step: 'in' });

    const place = {
      label: 'Home',
      addressLine: '12 Mabini St',
      houseNo: null,
      floor: null,
      landmark: null,
      spot: null,
      zoneId: null,
      isDefault: true,
    };
    await storefront.saveAddress({ slug, address: { ...place, id: 'a' } });
    const list = await storefront.saveAddress({ slug, address: { ...place, id: 'b' } });
    expect(list.map((a) => a.isDefault)).toEqual([false, true]);
  });

  it('adds a list once, and keeps who has not logged in yet in one group (T218)', async () => {
    const { ownerMembers, customerAuth } = shop();
    const people = [
      { name: 'Ana Cruz', phone: '0917 555 4201', email: null, stamps: 2 },
      { name: 'Ben Reyes', phone: '0917 555 4202', email: 'ben@example.com', stamps: 0 },
    ];
    expect(await ownerMembers.checkMemberList({ people })).toEqual({ members: [] });
    const { added } = await ownerMembers.addMemberList({ people, agreed: true });
    expect(added.map((m) => m.name)).toEqual(['Ana Cruz', 'Ben Reyes']);
    expect(await ownerMembers.addMemberList({ people, agreed: true })).toEqual({
      added: [],
      skipped: 2,
    });
    expect((await ownerMembers.checkMemberList({ people })).members).toHaveLength(2);

    const waiting = () =>
      ownerMembers.listCustomers({
        filter: 'waiting',
        q: '',
        stamps: null,
        sort: 'name',
        cursor: 0,
        limit: 10,
      });
    expect((await waiting()).rows.map((r) => r.name)).toEqual(['Ana Cruz', 'Ben Reyes']);
    const ana = { slug: SLUG, who: added[0]?.phone ?? '', pin: added[0]?.pin ?? '' };
    expect((await customerAuth.loginWithPin(ana)).step).toBe('setup');
    await customerAuth.setUpPin({
      slug: SLUG,
      name: 'Ana Cruz',
      phone: ana.who,
      pin: '7294',
      agreed: true,
    });
    expect((await waiting()).total).toBe(1);
    expect((await ownerMembers.getMembersOverview()).waiting).toBe(1);
  });
});
