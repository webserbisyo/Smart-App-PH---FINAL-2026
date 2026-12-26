// Members the shop adds and PIN login on sample data (T216). The API's rules on one device: PINs here are
// plain text, so nothing in this file is a pattern for the server (see apps/api/src/members/pin-vault.ts).
import {
  addMemberWords,
  AddMemberInputSchema,
  AddMemberListInputSchema,
  CheckMemberListInputSchema,
  countPinTry,
  EditMemberInputSchema,
  formatPhPhone,
  MyDetailsInputSchema,
  MyEmailInputSchema,
  MyPinInputSchema,
  isEasyPin,
  memberCodeMatches,
  normaliseMemberCode,
  normalisePhPhone,
  PinLoginInputSchema,
  pinProblem,
  PinSettingsSchema,
  PinSetupInputSchema,
  STARTER_PIN_DAYS,
  StarterPinSchema,
  takeBackPinTry,
  words,
  type AddMemberInput,
  type AddMemberListInput,
  type AddMemberListResult,
  type CheckMemberListInput,
  type MemberListCheck,
  type EditMemberInput,
  type ErrorCode,
  type MemberChange,
  type MemberChangeBy,
  type MemberProof,
  type MyDetailsInput,
  type MyEmailInput,
  type MyLogin,
  type MyPinInput,
  type PinLoginInput,
  type PinLoginResult,
  type PinSettings,
  type PinSetupInput,
  type StarterPin,
} from '@smartapp/core';
import { memberDetail, peopleOf } from './members-view';
import { memberEmail, type MemberRecord, type ShopState } from './state';

const DAY_MS = 86_400_000;
// Every sample member opens with this starter PIN until one is set for them on this device.
export const DEMO_STARTER_PIN = '4071';
const NO_TRIES = { fails: 0, lockedUntil: null, dayFails: 0, failsOn: null, offAt: null };

export interface MemberPinsMockOptions {
  now: () => Date;
  rng: () => number;
  fail: (code: ErrorCode, status?: number, fieldErrors?: Record<string, string[]>) => never;
  /** The customer on this phone is this member now. */
  signIn: (member: MemberRecord) => void;
  /** Throws unless this is the code just sent to that email. */
  checkCode: (email: string, code: string) => void;
  persist: () => void;
}

export function createMemberPinsMock(options: MemberPinsMockOptions) {
  const { now, rng, signIn, persist } = options;
  const fail: MemberPinsMockOptions['fail'] = options.fail;
  const settings = new Map<string, PinSettings>();
  // The first-login step on this phone: only this member, only for this visit.
  let settingUp: { slug: string; key: string } | null = null;

  const settingsOf = (slug: string): PinSettings =>
    settings.get(slug) ?? { length: 4, sharedPin: null };

  function phoneOf(typed: string): string {
    const phone = normalisePhPhone(typed);
    if (!phone.ok) fail('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
    return phone.e164;
  }

  function log(member: MemberRecord, what: MemberChange, by: MemberChangeBy): void {
    member.changes = [{ what, by, at: now().toISOString() }, ...(member.changes ?? [])];
  }

  function newPin(slug: string): string {
    const { length, sharedPin } = settingsOf(slug);
    if (sharedPin) return sharedPin;
    for (;;) {
      const pin = String(Math.floor(rng() * 10 ** length)).padStart(length, '0');
      if (!isEasyPin(pin)) return pin;
    }
  }

  function giveStarter(s: ShopState, member: MemberRecord): StarterPin {
    const pin = newPin(member.slug);
    const until = new Date(now().getTime() + STARTER_PIN_DAYS * DAY_MS).toISOString();
    member.pin = { kind: 'starter', value: pin, until, tries: NO_TRIES };
    member.byCustomer = true;
    persist();
    return StarterPinSchema.parse({ member: detail(s, member), pin, until });
  }

  function detail(s: ShopState, member: MemberRecord) {
    const person = peopleOf(s).find((p) => p.member === member);
    if (!person) fail('not_found', 404);
    return memberDetail(s, person, now());
  }

  function freeEmail(s: ShopState, typed: string | null, except: MemberRecord | null) {
    const email = typed?.trim().toLowerCase() || null;
    if (email && s.members.some((m) => m !== except && memberEmail(m) === email))
      fail('member_email_taken', 409);
    return email;
  }

  function makeCard(
    s: ShopState,
    person: { name: string; phone: string; email: string | null; stamps: number },
  ): MemberRecord {
    const slug = s.shop.storefront.slug;
    let memberCode = '';
    do memberCode = `${slug.slice(0, 2).toUpperCase()}-${String(Math.floor(rng() * 9000) + 1000)}`;
    while (s.members.some((m) => m.memberCode === memberCode));
    const at = now().toISOString();
    const member: MemberRecord = {
      slug,
      // Sample data finds members by this key; an added member may have no email to show.
      email: `${memberCode.toLowerCase()}@no-email.invalid`,
      contactEmail: person.email,
      name: person.name,
      phone: person.phone,
      memberCode,
      joinedAt: at,
      ledger:
        person.stamps > 0
          ? [
              {
                id: `${memberCode}-old`,
                kind: 'given',
                delta: person.stamps,
                reasonCategory: 'other',
                orderNo: null,
                at,
                note: addMemberWords.stampsNote,
                byOwner: true,
              },
            ]
          : [],
      addresses: [],
      claims: [],
      byCustomer: true,
      avatar: null,
      addedByShop: true,
    };
    log(member, 'added', 'shop');
    s.members.push(member);
    return member;
  }

  function cardOf(s: ShopState, person: { phone: string; email: string | null }) {
    const phone = normalisePhPhone(person.phone);
    const email = person.email?.trim().toLowerCase() || null;
    return s.members.find(
      (m) => (phone.ok && m.phone === phone.e164) || (email !== null && memberEmail(m) === email),
    );
  }

  function saveDetails(
    member: MemberRecord,
    next: { name: string; phone: string; email?: string | null },
    by: MemberChangeBy,
  ): void {
    if (next.name !== member.name) log(member, 'name', by);
    if (next.phone !== member.phone) log(member, 'phone', by);
    if (next.email !== undefined && next.email !== memberEmail(member)) {
      log(member, 'email', by);
      member.contactEmail = next.email;
    }
    member.name = next.name;
    member.phone = next.phone;
    member.byCustomer = true;
  }

  /** A new mobile or PIN: the member's own PIN, or a code from the email on the card. */
  function prove(member: MemberRecord, proof: MemberProof | null): void {
    if (!proof) fail('confirm_needed', 409);
    if ('pin' in proof) {
      const own = member.pin?.kind === 'own' ? member.pin : null;
      const counted = own ? countPinTry(own.tries, now()) : null;
      if (!own || !counted) fail('pin_wrong', 422);
      const ok = own.value === proof.pin;
      own.tries = ok ? takeBackPinTry(counted, true) : counted;
      persist();
      if (!ok) fail('pin_wrong', 422);
      return;
    }
    const email = memberEmail(member);
    if (!email) fail('invalid_code', 422);
    options.checkCode(email, proof.code);
  }

  return {
    myLogin: (member: MemberRecord): MyLogin => ({
      hasPin: member.pin?.kind === 'own' && member.pin.tries.offAt === null,
      pinLength: settingsOf(member.slug).length,
      confirmed: false,
    }),

    saveMine(member: MemberRecord, input: MyDetailsInput): MemberRecord {
      const body = MyDetailsInputSchema.parse(input);
      const phone = phoneOf(body.phone);
      if (phone !== member.phone) prove(member, body.proof);
      saveDetails(member, { name: body.name, phone }, 'member');
      persist();
      return member;
    },

    saveMyEmail(s: ShopState, member: MemberRecord, input: MyEmailInput): MemberRecord {
      const body = MyEmailInputSchema.parse(input);
      const email = body.email.trim().toLowerCase();
      options.checkCode(email, body.code);
      freeEmail(s, email, member);
      if (email !== memberEmail(member)) log(member, 'email', 'member');
      // Sample data finds a member by this key, so what points at it moves along.
      for (const order of s.orders) {
        if (order.memberEmail === member.email) order.memberEmail = email;
      }
      member.email = email;
      delete member.contactEmail;
      member.addedByShop = false;
      member.byCustomer = true;
      signIn(member);
      return member;
    },

    saveMyPin(member: MemberRecord, input: MyPinInput): void {
      const body = MyPinInputSchema.parse(input);
      prove(member, body.proof);
      const problem = pinProblem(body.pin, settingsOf(member.slug).length);
      if (problem === 'length') fail('invalid_input', 422);
      if (problem === 'easy') fail('pin_too_easy', 422);
      member.pin = { kind: 'own', value: body.pin, until: null, tries: NO_TRIES };
      member.byCustomer = true;
      log(member, 'own_pin', 'member');
      persist();
    },

    getSettings: (slug: string): PinSettings => settingsOf(slug),

    saveSettings(slug: string, input: PinSettings): PinSettings {
      const next = PinSettingsSchema.parse(input);
      settings.set(slug, next);
      return next;
    },

    add(s: ShopState, input: AddMemberInput): StarterPin {
      const body = AddMemberInputSchema.parse(input);
      const phone = phoneOf(body.phone);
      if (!body.sharedPhoneOk && s.members.some((m) => m.phone === phone))
        fail('member_phone_shared', 409);
      const email = freeEmail(s, body.email, null);
      return giveStarter(s, makeCard(s, { ...body, phone, email }));
    },

    checkList(s: ShopState, input: CheckMemberListInput): MemberListCheck {
      const { people } = CheckMemberListInputSchema.parse(input);
      return {
        members: people.flatMap((p, index) => {
          const card = cardOf(s, p);
          return card ? [{ index, name: card.name }] : [];
        }),
      };
    },

    addList(s: ShopState, input: AddMemberListInput): AddMemberListResult {
      const { people } = AddMemberListInputSchema.parse(input);
      const added = people.flatMap((p) => {
        if (cardOf(s, p)) return [];
        const phone = phoneOf(p.phone);
        const card = makeCard(s, { ...p, phone, email: p.email?.trim().toLowerCase() || null });
        const { member, pin, until } = giveStarter(s, card);
        return [
          {
            id: member.id,
            name: card.name,
            phone: formatPhPhone(phone),
            memberCode: card.memberCode,
            pin,
            until,
          },
        ];
      });
      return { added, skipped: people.length - added.length };
    },

    edit(s: ShopState, member: MemberRecord, input: EditMemberInput) {
      const body = EditMemberInputSchema.parse(input);
      const phone = phoneOf(body.phone);
      const email = body.email?.trim().toLowerCase() || null;
      if (!member.addedByShop && email !== memberEmail(member)) fail('member_email_linked', 409);
      saveDetails(member, { name: body.name, phone, email: freeEmail(s, email, member) }, 'shop');
      persist();
      return detail(s, member);
    },

    newStarter(s: ShopState, member: MemberRecord): StarterPin {
      log(member, 'starter_pin', 'shop');
      return giveStarter(s, member);
    },

    login(s: ShopState, input: PinLoginInput): PinLoginResult {
      const { who, pin } = PinLoginInputSchema.parse(input);
      const phone = normalisePhPhone(who);
      const code = normaliseMemberCode(who);
      const right: MemberRecord[] = [];
      for (const m of s.members) {
        if (
          phone.ok
            ? m.phone !== phone.e164
            : code.length < 4 || !memberCodeMatches(m.memberCode, who)
        )
          continue;
        const has = (m.pin ??= {
          kind: 'starter',
          value: DEMO_STARTER_PIN,
          until: new Date(now().getTime() + STARTER_PIN_DAYS * DAY_MS).toISOString(),
          tries: NO_TRIES,
        });
        if (has.until && new Date(has.until) <= now()) continue;
        const counted = countPinTry(has.tries, now());
        if (!counted) continue;
        const ok = has.value === pin;
        has.tries = ok ? takeBackPinTry(counted, true) : counted;
        if (ok) right.push(m);
      }
      persist();
      const [member] = right;
      if (!member) fail('pin_login_failed', 401);
      if (right.length > 1) fail('pin_needs_code', 409);
      if (member.pin?.kind === 'own') {
        signIn(member);
        return { step: 'in' };
      }
      settingUp = { slug: member.slug, key: member.email };
      return {
        step: 'setup',
        name: member.name,
        phone: formatPhPhone(member.phone),
        pinLength: settingsOf(member.slug).length,
      };
    },

    setUp(s: ShopState, input: PinSetupInput): MemberRecord {
      const body = PinSetupInputSchema.parse(input);
      const member = s.members.find((m) => settingUp?.slug === m.slug && settingUp.key === m.email);
      if (!member) fail('not_signed_in', 401);
      const phone = phoneOf(body.phone);
      const problem = pinProblem(body.pin, settingsOf(member.slug).length);
      if (problem === 'length') fail('invalid_input', 422);
      if (problem === 'easy' || body.pin === member.pin?.value) fail('pin_too_easy', 422);
      saveDetails(member, { name: body.name, phone }, 'member');
      member.pin = { kind: 'own', value: body.pin, until: null, tries: NO_TRIES };
      log(member, 'own_pin', 'member');
      settingUp = null;
      signIn(member);
      return member;
    },
  };
}
