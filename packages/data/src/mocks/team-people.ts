// The mock back end for the team (T227): people, their PINs, the shop's devices and the staff login, with the same
// answers NestJS gives. Sample people log in with any four numbers except 0000, so anyone can try the sample shop.
import {
  type AskHelper,
  type CashierLimit,
  boardNames,
  callName,
  CashierLimitEnum,
  countPinTry,
  DEVICE_LINK_MINUTES,
  FIRST_PIN_HOURS,
  nextTeamEmailAt,
  ON_NOW_MINUTES,
  PersonInputSchema,
  pinProblem,
  ShopDeviceKindEnum,
  STAFF_MAX,
  STAFF_PIN_LENGTH,
  StaffDoorSchema,
  teamCodeOf,
  TEAM_CODE_ALPHABET,
  TEAM_CODE_LENGTH,
  teamEmailProblem,
  TeamSchema,
  teamWords,
  type ErrorCode,
  type FirstPin,
  type MyShop,
  type OwnerAvatar,
  type PersonInput,
  type PinTries,
  type PlanTier,
  type ShopKind,
  type StaffDoor,
  type StaffFaceData,
  type TeamDevice,
  type TeamPerson,
} from '@smartapp/core';
import { z } from 'zod';
import type { OwnerTeamAdapter } from '../adapters/types';
import type { StaffDoorClient } from '../staff-door';
import { addMinutes } from './state';
import type { TeamLogEntry } from './team';
import {
  mockTeamBrowser,
  resetMockTeamBrowser,
  setMockTeamBrowser,
  type MockTeamBrowser,
} from './team-browser';
import { hasSampleTeam, SAMPLE_PEOPLE } from './team-sample';

const ANY_PIN = 'any';
const WRONG_SAMPLE = '0000';
export const OWNER_STAFF_ID = 'staff-owner';
const TABLET = 'device-counter';
const BOARD_TABLET = 'device-board';

const PinSchema = z.object({
  kind: z.enum(['starter', 'own']),
  value: z.string(),
  until: z.string().nullable(),
  tries: z.object({
    fails: z.number(),
    lockedUntil: z.string().nullable(),
    dayFails: z.number(),
    failsOn: z.string().nullable(),
    offAt: z.string().nullable(),
  }),
});
const PersonSchema = PersonInputSchema.extend({
  id: z.string(),
  offAt: z.string().nullable(),
  pin: PinSchema.nullable(),
  seen: z.object({ device: z.string(), at: z.string() }).nullable(),
});
const DeviceSchema = z.object({
  id: z.string(),
  kind: ShopDeviceKindEnum,
  name: z.string().nullable(),
  staffId: z.string().nullable(),
  seenAt: z.string().nullable(),
  link: z.object({ code: z.string(), until: z.string() }).nullable(),
});
/** One sample shop's team, kept in the tab so a reload keeps the people and the lock screen. */
const TeamStateSchema = z.object({
  people: z.array(PersonSchema),
  devices: z.array(DeviceSchema),
  limit: CashierLimitEnum,
  ownerPin: PinSchema.nullable(),
  // Links sent by email, for the day's limits (T244).
  emails: z.array(z.object({ staffId: z.string(), at: z.string() })).default([]),
});
type Pin = z.infer<typeof PinSchema>;
type Person = z.infer<typeof PersonSchema>;
type Device = z.infer<typeof DeviceSchema>;
type TeamState = z.infer<typeof TeamStateSchema>;

const noTries: PinTries = { fails: 0, lockedUntil: null, dayFails: 0, failsOn: null, offAt: null };

/** A shop at work: a manager, a cashier or two, someone who makes it, their tablets and one own phone. */
function sampleTeam(kind: ShopKind, now: Date): TeamState {
  if (!hasSampleTeam())
    return { people: [], devices: [], limit: 'small', ownerPin: null, emails: [] };
  const people = SAMPLE_PEOPLE[kind];
  const [manager, first] = people;
  const ago = (minutes: number) => addMinutes(now, -minutes);
  const own = { id: 'device-own', kind: 'own' as const, name: null, seenAt: ago(2), link: null };
  const shared = (id: string, name: string, seenAt: string) => ({
    id,
    kind: 'shared' as const,
    name,
    staffId: null,
    seenAt,
    link: null,
  });
  // The manager on their phone, a cashier at the counter and the board's own tablet are on now; anyone else was
  // here last evening.
  const seenOf = (p: StaffFaceData, i: number) => {
    if (p.id === manager?.id) return { device: own.id, at: ago(2) };
    if (p.role === 'kitchen') return { device: BOARD_TABLET, at: ago(1) };
    return { device: TABLET, at: p.id === first?.id ? ago(0) : ago(15 * 60 + i * 7) };
  };
  return {
    limit: 'small',
    ownerPin: null,
    emails: [],
    people: people.map((p, i) => ({
      ...p,
      offAt: null,
      pin: { kind: 'own', value: ANY_PIN, until: null, tries: noTries },
      seen: seenOf(p, i),
    })),
    devices: [
      shared(TABLET, 'Counter tablet', ago(0)),
      shared(BOARD_TABLET, `${boardNames[kind].short} tablet`, ago(1)),
      { ...own, staffId: manager?.id ?? null },
    ],
  };
}

const faceOf = ({ id, role, name, avatar }: StaffFaceData): StaffFaceData => ({
  id,
  role,
  name,
  avatar,
});

export interface TeamPeopleDeps {
  run: <T>(area: 'team', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  tier: (slug: string) => Promise<PlanTier>;
  shopOf: (slug: string, plan: PlanTier) => MyShop;
  owner: (slug: string) => Promise<{ name: string; avatar: OwnerAvatar | null }>;
  newOrders: (slug: string) => number;
  // The owner is logged out on this browser, as the API does when a device turns into the team's.
  logOutOwner: () => void;
  log: (slug: string, entry: TeamLogEntry) => void;
  now: () => Date;
  fail: (code: ErrorCode, status: number) => never;
}

type PeopleAdapter = Omit<OwnerTeamAdapter, 'listActivity' | 'getActivityToday'>;

export interface TeamPeopleMock {
  adapter: PeopleAdapter;
  door: StaffDoorClient;
  // Who can log in now, for the faces above Activity.
  people: (slug: string) => readonly StaffFaceData[];
  // Who may say yes to big money (T230): the owner first, then the managers.
  helpers: (slug: string) => Promise<Omit<AskHelper, 'rings'>[]>;
  limit: (slug: string) => CashierLimit;
  // Someone's PIN beside the person who is on. A wrong one is counted, like at the login.
  checkPin: (slug: string, staffId: string, pin: string) => void;
  reset: () => void;
}

// The short team codes of the sample shops (T255), beside the link each stands for. Kept for every tab, so a code
// typed in another tab, or in the app on the Home Screen, opens like the real one.
const TEAM_CODES_KEY = 'smartapp:mock-team-codes';
function savedTeamCodes(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(TEAM_CODES_KEY) ?? '{}');
    return z.record(z.string(), z.string()).safeParse(saved).data ?? {};
  } catch {
    return {};
  }
}
function rememberTeamCode(link: string): string {
  let code = '';
  for (let i = 0; i < TEAM_CODE_LENGTH; i++)
    code += TEAM_CODE_ALPHABET[Math.floor(Math.random() * TEAM_CODE_ALPHABET.length)];
  try {
    globalThis.localStorage?.setItem(
      TEAM_CODES_KEY,
      JSON.stringify({ ...savedTeamCodes(), [code]: link }),
    );
  } catch {
    // Storage blocked: the code works in this tab's link only.
  }
  return code;
}
const teamCodeLink = (code: string): string | null => savedTeamCodes()[code] ?? null;

let nextId = 0;
const newId = (what: string) => `${what}-${Date.now().toString(36)}-${++nextId}`;
const fourNumbers = (): string => {
  for (;;) {
    const pin = String(Math.floor(Math.random() * 10_000)).padStart(STAFF_PIN_LENGTH, '0');
    if (pinProblem(pin, STAFF_PIN_LENGTH) === null) return pin;
  }
};

export function createTeamPeopleMock(deps: TeamPeopleDeps): TeamPeopleMock {
  const iso = () => deps.now().toISOString();
  const setBrowser = (next: MockTeamBrowser | null) => setMockTeamBrowser(next, iso());

  // ---- Kept in the tab ----

  const teams = new Map<string, TeamState>();
  const keyOf = (slug: string) =>
    `smartapp:mock-team:${slug}:${hasSampleTeam() ? 'sample' : 'new'}`;

  function teamOf(slug: string): TeamState {
    const key = keyOf(slug);
    const open = teams.get(key);
    if (open) return open;
    let team: TeamState | null = null;
    try {
      const saved = globalThis.sessionStorage?.getItem(key);
      if (saved) team = TeamStateSchema.safeParse(JSON.parse(saved)).data ?? null;
    } catch {
      // Storage blocked: the sample team starts over.
    }
    team ??= sampleTeam(deps.shopOf(slug, 'pro').kind, deps.now());
    teams.set(key, team);
    return team;
  }

  function keep(slug: string): void {
    try {
      globalThis.sessionStorage?.setItem(keyOf(slug), JSON.stringify(teamOf(slug)));
    } catch {
      // Storage blocked: kept in memory only.
    }
  }

  // ---- What the screens see ----

  function pinState(pin: Pin | null): Pick<TeamPerson, 'pin' | 'pinUntil'> {
    if (!pin) return { pin: 'none', pinUntil: null };
    if (pin.tries.offAt) return { pin: 'blocked', pinUntil: null };
    if (pin.tries.lockedUntil && pin.tries.lockedUntil > iso())
      return { pin: 'waiting', pinUntil: pin.tries.lockedUntil };
    if (pin.kind === 'own') return { pin: 'own', pinUntil: null };
    return { pin: (pin.until ?? '') > iso() ? 'starter' : 'ended', pinUntil: pin.until };
  }

  const names = (team: TeamState) => team.people.filter((p) => !p.offAt).map((p) => p.name);
  function deviceName(team: TeamState, d: Pick<Device, 'name' | 'staffId'>): string {
    if (d.name !== null) return d.name;
    const person = team.people.find((p) => p.id === d.staffId);
    return teamWords.phoneOf(callName(person?.name ?? '', names(team)));
  }
  const onNow = (p: Person): boolean =>
    !p.offAt &&
    p.seen !== null &&
    deps.now().getTime() - Date.parse(p.seen.at) < ON_NOW_MINUTES * 60_000;

  function personView(team: TeamState, p: Person): TeamPerson {
    const device = team.devices.find((d) => d.id === p.seen?.device);
    return {
      ...faceOf(p),
      ...pinState(p.pin),
      offAt: p.offAt,
      onNow: onNow(p),
      where: device ? deviceName(team, device) : null,
      lastSeenAt: p.seen?.at ?? null,
    };
  }

  function deviceView(team: TeamState, d: Device): TeamDevice {
    return {
      id: d.id,
      kind: d.kind,
      name: deviceName(team, d),
      staffId: d.staffId,
      usedBy: team.people.find((p) => p.seen?.device === d.id && onNow(p))?.id ?? null,
      lastSeenAt: d.seenAt,
      waitingUntil: d.seenAt === null ? (d.link?.until ?? null) : null,
    };
  }

  /** A person's links show as one, the newest (T242). */
  const newerLink = (team: TeamState, d: Device): boolean =>
    d.staffId !== null &&
    team.devices
      .slice(team.devices.indexOf(d) + 1)
      .some((l) => l.link && l.staffId === d.staffId && l.link.until > iso());

  function stopLinks(team: TeamState, { id, staffId }: Device): void {
    if (staffId === null) return;
    team.devices = team.devices.filter((d) => d.id === id || !d.link || d.staffId !== staffId);
  }

  /** Someone is in: the link ends, and so do that person's other links (T242). */
  function settle(team: TeamState, device: Device): void {
    if (!device.link) return;
    device.link = null;
    stopLinks(team, device);
  }

  // ---- The owner's side ----

  async function asOwner<T>(fn: (team: TeamState, slug: string) => T): Promise<T> {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    return deps.run('team', () => {
      if (tier === 'starter') deps.fail('plan_needed', 403);
      const answer = fn(teamOf(slug), slug);
      keep(slug);
      return answer;
    });
  }
  function personOf(team: TeamState, id: string): Person {
    return team.people.find((p) => p.id === id) ?? deps.fail('not_found', 404);
  }
  function needRoom(team: TeamState): void {
    if (names(team).length >= STAFF_MAX) deps.fail('staff_limit', 409);
  }
  function needName(team: TeamState, name: string, self?: string): void {
    const same = team.people.some(
      (p) => !p.offAt && p.id !== self && p.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (same) deps.fail('person_name_taken', 409);
  }
  function firstPin(team: TeamState, p: Person): FirstPin {
    const pin = fourNumbers();
    const until = addMinutes(deps.now(), FIRST_PIN_HOURS * 60);
    p.pin = { kind: 'starter', value: pin, until, tries: noTries };
    if (p.seen) p.seen = { ...p.seen, at: addMinutes(deps.now(), -ON_NOW_MINUTES) };
    logOutPerson(p.id);
    return { person: personView(team, p), pin, until };
  }
  function logOutPerson(staffId: string): void {
    const browser = mockTeamBrowser();
    if (browser?.login?.person.id === staffId) setBrowser({ ...browser, login: null });
  }
  function needPin(pin: string, before: Pin | null): void {
    if (pinProblem(pin, STAFF_PIN_LENGTH) !== null || before?.value === pin)
      deps.fail('pin_too_easy', 422);
  }

  const adapter: PeopleAdapter = {
    getTeam: async () => {
      const owner = await deps.owner(await deps.ownerShop());
      return asOwner((team) =>
        TeamSchema.parse({
          people: [
            {
              id: OWNER_STAFF_ID,
              role: 'owner',
              ...owner,
              ...pinState(team.ownerPin),
              offAt: null,
              onNow: false,
              where: null,
              lastSeenAt: null,
            },
            ...[...team.people]
              .sort((a, b) => Number(a.offAt !== null) - Number(b.offAt !== null))
              .map((p) => personView(team, p)),
          ],
          devices: team.devices
            .filter((d) => d.link === null || d.seenAt !== null || d.link.until > iso())
            .filter((d) => !d.link || !newerLink(team, d))
            .sort((a, b) => Number(a.kind === 'own') - Number(b.kind === 'own'))
            .map((d) => deviceView(team, d)),
          limit: team.limit,
          pinsReady: true,
        }),
      );
    },
    addPerson: (input: PersonInput) =>
      asOwner((team, slug) => {
        needRoom(team);
        needName(team, input.name);
        const p: Person = {
          id: newId('staff'),
          name: input.name.trim(),
          role: input.role,
          avatar: input.avatar,
          offAt: null,
          pin: null,
          seen: null,
        };
        team.people.push(p);
        deps.log(slug, { kind: 'person_added', subject: p.name });
        return firstPin(team, p);
      }),
    changePerson: ({ id, ...input }) =>
      asOwner((team, slug) => {
        const p = personOf(team, id);
        needName(team, input.name, id);
        if (p.role !== input.role) deps.log(slug, { kind: 'job_changed', subject: input.name });
        Object.assign(p, { ...input, name: input.name.trim() });
        return personView(team, p);
      }),
    newPin: ({ id }) =>
      asOwner((team, slug) => {
        const p = personOf(team, id);
        if (p.offAt) deps.fail('person_changed', 409);
        deps.log(slug, { kind: 'pin_new', subject: p.name });
        return firstPin(team, p);
      }),
    turnOffPerson: ({ id }) =>
      asOwner((team, slug) => {
        const p = personOf(team, id);
        if (!p.offAt) {
          p.offAt = iso();
          p.pin = null;
          logOutPerson(p.id);
          team.devices = team.devices.filter((d) => d.staffId !== p.id);
          deps.log(slug, { kind: 'person_off', subject: p.name });
        }
        return personView(team, p);
      }),
    turnOnPerson: ({ id }) =>
      asOwner((team, slug) => {
        const p = personOf(team, id);
        needRoom(team);
        if (!p.offAt) deps.fail('person_changed', 409);
        needName(team, p.name, p.id);
        p.offAt = null;
        deps.log(slug, { kind: 'person_on', subject: p.name });
        return firstPin(team, p);
      }),
    setMyPin: ({ pin }) =>
      asOwner((team) => {
        needPin(pin, team.ownerPin);
        team.ownerPin = { kind: 'own', value: pin, until: null, tries: noTries };
        return { ok: true as const };
      }),
    setCashierLimit: ({ limit }) =>
      asOwner((team, slug) => {
        if (team.limit !== limit) deps.log(slug, { kind: 'limit_changed', limit });
        team.limit = limit;
        return { ok: true as const };
      }),
    useThisDevice: async ({ name }) => {
      await asOwner((team, slug) => {
        const here = mockTeamBrowser();
        const known = team.devices.find((d) => d.id === here?.device.id && d.kind === 'shared');
        const device: Device = known ?? {
          id: newId('device'),
          kind: 'shared',
          name,
          staffId: null,
          seenAt: iso(),
          link: null,
        };
        device.name = name;
        if (!known) {
          team.devices.push(device);
          deps.log(slug, { kind: 'device_added', subject: name });
        }
        setBrowser({ slug, device: { id: device.id, kind: 'shared', name }, login: null });
      });
      deps.logOutOwner();
      return door.door();
    },
    linkDevice: (input) =>
      asOwner((team, slug) => {
        const staffId = input.kind === 'own' ? personOf(team, input.staffId).id : null;
        const id = newId('device');
        const what = input.kind === 'shared' ? encodeURIComponent(input.name) : input.staffId;
        const device: Device = {
          id,
          kind: input.kind,
          name: input.kind === 'shared' ? input.name : null,
          staffId,
          seenAt: null,
          // Says it all, so a link opened in another tab of the sample shop works too.
          link: {
            code: [slug, id, input.kind, what].join('~').slice(0, 120),
            until: addMinutes(deps.now(), DEVICE_LINK_MINUTES[input.kind]),
          },
        };
        team.devices.push(device);
        const view = deviceView(team, device);
        deps.log(slug, { kind: 'device_added', subject: view.name });
        const code = device.link?.code ?? '';
        return {
          device: view,
          code,
          teamCode: rememberTeamCode(code),
          until: device.link?.until ?? iso(),
        };
      }),
    emailLink: ({ id, code }) =>
      asOwner((team) => {
        const device = team.devices.find((d) => d.id === id);
        const { staffId, link } = device ?? {};
        if (!staffId || link?.code !== code || link.until <= iso()) deps.fail('link_ended', 410);
        const now = deps.now();
        const problem = teamEmailProblem(staffId, { sent: team.emails, sentByAll: 0 }, now);
        if (problem) deps.fail(problem, 429);
        const nextAt = nextTeamEmailAt(staffId, team.emails, now);
        team.emails.push({ staffId, at: iso() });
        return { nextAt };
      }),
    unlinkDevice: ({ id }) =>
      asOwner((team, slug) => {
        const device = team.devices.find((d) => d.id === id) ?? deps.fail('not_found', 404);
        deps.log(slug, { kind: 'device_off', subject: deviceName(team, device) });
        team.devices = team.devices.filter((d) => d.id !== id);
        if (device.link) stopLinks(team, device);
        for (const p of team.people)
          if (p.seen?.device === id)
            p.seen = { ...p.seen, at: addMinutes(deps.now(), -ON_NOW_MINUTES) };
        return { ok: true as const };
      }),
  };

  // ---- The device's side ----

  async function look(browser: MockTeamBrowser | null): Promise<StaffDoor> {
    if (!browser) return { state: 'none', unlinked: false };
    const { slug } = browser;
    const tier = await deps.tier(slug);
    const owner = await deps.owner(slug);
    return deps.run('team', () => {
      const shop = deps.shopOf(slug, tier);
      if (tier === 'starter') return { state: 'paused', shop };
      const team = teamOf(slug);
      const device = team.devices.find((d) => d.id === browser.device.id);
      if (!device) {
        setBrowser(null);
        return { state: 'none', unlinked: true };
      }
      device.seenAt = iso();
      const shown = { kind: device.kind, name: deviceName(team, device) };
      const all = [
        ...team.people.filter((p) => !p.offAt && p.pin),
        ...(team.ownerPin ? [ownerPerson(owner, team)] : []),
      ].filter((p) => device.kind === 'shared' || p.id === device.staffId);
      const on = all.find((p) => p.id === browser.login?.person.id);
      if (on && browser.login) {
        on.seen = { device: device.id, at: iso() };
        keep(slug);
        const base = { shop, device: shown, person: faceOf(on) };
        return StaffDoorSchema.parse(
          browser.login.kind === 'setup'
            ? { state: 'setup', ...base }
            : { state: 'in', ...base, limit: on.role === 'cashier' ? team.limit : null },
        );
      }
      return StaffDoorSchema.parse({
        state: 'locked',
        shop,
        device: shown,
        people: all.map((p) => {
          const { pin, pinUntil } = pinState(p.pin);
          return {
            ...faceOf(p),
            waitUntil: pin === 'waiting' ? pinUntil : null,
            blocked: pin === 'blocked' || pin === 'ended',
          };
        }),
        newOrders: deps.newOrders(slug),
      });
    });
  }

  // The owner's own face among the team's, once they have a PIN too.
  function ownerPerson(
    owner: { name: string; avatar: OwnerAvatar | null },
    team: TeamState,
  ): StaffFaceData & Pick<Person, 'pin' | 'seen'> {
    return { id: OWNER_STAFF_ID, role: 'owner', ...owner, pin: team.ownerPin, seen: null };
  }

  function pinHolder(team: TeamState, staffId: string): { pin: Pin | null } | undefined {
    if (staffId !== OWNER_STAFF_ID) return team.people.find((p) => p.id === staffId && !p.offAt);
    return {
      get pin() {
        return team.ownerPin;
      },
      set pin(next) {
        team.ownerPin = next;
      },
    };
  }

  /** Counts the try and refuses a wrong PIN. Answers whether it is their own or the first one. */
  function tryPin(slug: string, staffId: string, pin: string): Pin['kind'] {
    const holder = pinHolder(teamOf(slug), staffId);
    const own = holder?.pin;
    if (!holder || !own || pinState(own).pin === 'ended') deps.fail('staff_pin_wrong', 401);
    const next = countPinTry(own.tries, deps.now());
    if (!next) deps.fail(own.tries.offAt ? 'staff_pin_blocked' : 'staff_waiting', 429);
    const right = own.value === ANY_PIN ? pin !== WRONG_SAMPLE : pin === own.value;
    holder.pin = { ...own, tries: right ? noTries : next };
    keep(slug);
    if (!right) deps.fail('staff_pin_wrong', 401);
    return own.kind;
  }

  const door: StaffDoorClient = {
    door: () => look(mockTeamBrowser()),
    login: async ({ staffId, pin }) => {
      const browser = mockTeamBrowser() ?? deps.fail('device_unlinked', 401);
      if ((await deps.tier(browser.slug)) === 'starter') deps.fail('plan_needed', 403);
      const owner = await deps.owner(browser.slug);
      await deps.run('team', () => {
        const team = teamOf(browser.slug);
        const device = team.devices.find((d) => d.id === browser.device.id);
        if (!device) deps.fail('device_unlinked', 401);
        if (device.kind !== 'shared' && device.staffId !== staffId)
          deps.fail('staff_pin_wrong', 401);
        const kind = tryPin(browser.slug, staffId, pin);
        if (kind === 'own') settle(team, device);
        const who = team.people.find((p) => p.id === staffId) ?? ownerPerson(owner, team);
        setBrowser({
          ...browser,
          login: { kind: kind === 'starter' ? 'setup' : 'in', person: faceOf(who) },
        });
      });
      return look(mockTeamBrowser());
    },
    setPin: async ({ pin }) => {
      const browser = mockTeamBrowser();
      const login = browser?.login;
      if (!browser || login?.kind !== 'setup') deps.fail('not_signed_in', 401);
      await deps.run('team', () => {
        const holder = pinHolder(teamOf(browser.slug), login.person.id);
        if (!holder) deps.fail('not_signed_in', 401);
        needPin(pin, holder.pin);
        holder.pin = { kind: 'own', value: pin, until: null, tries: noTries };
        const team = teamOf(browser.slug);
        const device = team.devices.find((d) => d.id === browser.device.id);
        if (device) settle(team, device);
        keep(browser.slug);
        setBrowser({ ...browser, login: { ...login, kind: 'in' } });
      });
      return look(mockTeamBrowser());
    },
    lock: async () => {
      const browser = mockTeamBrowser();
      if (browser) {
        setBrowser({ ...browser, login: null });
        deps.logOutOwner();
      }
      return look(mockTeamBrowser());
    },
    openLink: async ({ code: typed }) => {
      const short = teamCodeOf(typed);
      const code = short ? (teamCodeLink(short) ?? deps.fail('link_ended', 410)) : typed;
      const [slug = '', id = '', kind, what = ''] = code.split('~');
      await deps.run('team', () => {
        const team = teamOf(slug);
        const known = team.devices.find((d) => d.id === id);
        const person = team.people.find((p) => p.id === what && !p.offAt);
        if (known ? !known.link || known.link.until <= iso() : kind === 'own' && !person)
          deps.fail('link_ended', 410);
        const device: Device = known ?? {
          id,
          kind: kind === 'own' ? 'own' : 'shared',
          name: kind === 'own' ? null : decodeURIComponent(what),
          staffId: person?.id ?? null,
          seenAt: null,
          link: null,
        };
        if (!known) team.devices.push(device);
        device.seenAt = iso();
        keep(slug);
        setBrowser({
          slug,
          device: { id: device.id, kind: device.kind, name: deviceName(team, device) },
          login: null,
        });
      });
      deps.logOutOwner();
      return look(mockTeamBrowser());
    },
  };

  return {
    adapter,
    door,
    people: (slug) =>
      teamOf(slug)
        .people.filter((p) => !p.offAt)
        .map(faceOf),
    helpers: async (slug) => {
      const team = teamOf(slug);
      const owner = ownerPerson(await deps.owner(slug), team);
      const managers = team.people.filter((p) => !p.offAt && p.role === 'manager');
      return [owner, ...managers].map((p) => {
        const { pin } = pinState(p.pin);
        return {
          ...faceOf(p),
          pin: pin === 'own' ? 'ready' : pin === 'waiting' ? 'waiting' : 'none',
        };
      });
    },
    limit: (slug) => teamOf(slug).limit,
    checkPin: (slug, staffId, pin) => {
      if (tryPin(slug, staffId, pin) !== 'own') deps.fail('staff_pin_wrong', 401);
    },
    reset: () => {
      teams.clear();
      resetMockTeamBrowser();
    },
  };
}
