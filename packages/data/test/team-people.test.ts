import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actorKey,
  StaffDoorSchema,
  TeamSchema,
  type StaffDoor,
  type StaffDoorOf,
} from '@smartapp/core';
import { createApiOwnerAuth } from '../src/adapters/api/owner-auth';
import { createApiOwnerTeamAdapter } from '../src/adapters/api/owner-team';
import { createApiStaffDoor } from '../src/adapters/api/staff-door';
import type { MockScenario } from '../src/mocks/scenario';
import { setMockOwnerSlug, setMockSupportSession } from '../src/mocks/session';
import { errorCode, mnl, testStore } from './helpers';

const NOW = mnl('2026-12-29 12:00');
const PERSON = {
  name: 'Ana Reyes',
  role: 'cashier' as const,
  avatar: { kind: 'initials' as const, theme: 'sky' as const },
};

let open: ReturnType<typeof testStore> | null = null;
function shop(slug = 'kanto-smash', scenario: Partial<MockScenario> = {}) {
  setMockOwnerSlug(slug);
  setMockSupportSession(null);
  open = testStore(NOW, { plan: 'pro', ...scenario });
  return { ...open, team: open.store.ownerTeam, door: open.store.staffDoor };
}
function locked(door: StaffDoor): StaffDoorOf<'locked'> {
  if (door.state !== 'locked') throw new Error(`not locked: ${door.state}`);
  return door;
}

beforeEach(() => open?.store.reset());
afterEach(() => {
  open?.store.reset();
  vi.unstubAllGlobals();
});

describe('sample team (T227)', () => {
  it.each([
    ['kanto-smash', ['owner', 'manager', 'cashier', 'cashier', 'kitchen'], 'Kitchen tablet'],
    ['tala-apparel', ['owner', 'manager', 'cashier', 'kitchen'], 'Packing tablet'],
  ])(
    '%s has the owner first, then every job, and a tablet for the board',
    async (slug, jobs, tablet) => {
      const team = TeamSchema.parse(await shop(slug).team.getTeam());
      expect(team.people.map((p) => p.role)).toEqual(jobs);
      expect(team.people.filter((p) => p.onNow)).toHaveLength(3);
      expect(team.devices.map((d) => d.kind)).toEqual(['shared', 'shared', 'own']);
      expect(team.people.find((p) => p.role === 'kitchen')?.where).toBe(tablet);
    },
  );

  it('a shop new to Pro starts with only its owner, and Starter gets plan_needed', async () => {
    const fresh = await shop('kanto-smash', { empty: true }).team.getTeam();
    expect(fresh.people.map((p) => p.role)).toEqual(['owner']);
    expect(fresh.devices).toEqual([]);
    expect(await errorCode(shop('kanto-smash', { plan: 'default' }).team.getTeam())).toBe(
      'plan_needed',
    );
  });

  it('adds up to 5 people, each with their own name', async () => {
    const { team } = shop();
    expect(await errorCode(team.addPerson({ ...PERSON, name: 'jen flores' }))).toBe(
      'person_name_taken',
    );
    const first = await team.addPerson(PERSON);
    expect(first.pin).toMatch(/^\d{4}$/);
    expect(first.person).toMatchObject({ name: 'Ana Reyes', pin: 'starter' });
    expect(await errorCode(team.addPerson({ ...PERSON, name: 'Carl' }))).toBe('staff_limit');
    // Someone turned off makes room, and keeps their name on their old orders.
    await team.turnOffPerson({ id: first.person.id });
    await team.addPerson({ ...PERSON, name: 'Carl' });
    expect(await errorCode(team.turnOnPerson({ id: first.person.id }))).toBe('staff_limit');
  });
});

describe('sample lock screen (T227)', () => {
  it('first PIN, own PIN, lock, and the lines they did carry their face', async () => {
    const { store, team, door, clock } = shop();
    const { person, pin } = await team.addPerson(PERSON);
    const faces = locked(await team.useThisDevice({ name: 'Counter tablet' }));
    expect(faces.people.map((p) => p.name)).toContain('Ana Reyes');
    // The owner is not among the faces until they pick a PIN of their own.
    expect(faces.people.some((p) => p.role === 'owner')).toBe(false);

    const wrong = pin === '2580' ? '2581' : '2580';
    expect(await errorCode(door.login({ staffId: person.id, pin: wrong }))).toBe('staff_pin_wrong');
    expect((await door.login({ staffId: person.id, pin })).state).toBe('setup');
    expect(await errorCode(door.setPin({ pin: '1234' }))).toBe('pin_too_easy');
    const inside = await door.setPin({ pin: '7391' });
    expect(inside).toMatchObject({ state: 'in', limit: 'small', person: { name: 'Ana Reyes' } });

    clock.now = new Date(NOW.replace('04:00', '04:01'));
    const item = store
      .inspect('kanto-smash')
      ?.shop.catalog.items.find((i) => i.variants[0]?.availability === 'available');
    const variantId = item?.variants[0]?.id;
    if (!variantId) throw new Error('no item');
    await store.ownerCatalog.setSoldOut({ variantId, availability: 'sold_out_today' });
    locked(await door.lock());

    const { lines } = await team.listActivity({ group: 'menu', cursor: null });
    expect(lines[0]).toMatchObject({
      kind: 'item_sold_out',
      by: { kind: 'staff', person: { name: 'Ana Reyes' } },
    });
    const mine = await team.listActivity({ group: 'all', who: person.id, cursor: null });
    expect(mine.lines.map((l) => l.kind)).toEqual(['item_sold_out']);
    const { people: today } = await team.getActivityToday();
    // Everyone who did something today, the owner first; the sample team has its own day behind it.
    expect(actorKey(today[0]?.by ?? { kind: 'support' })).toBe('owner');
    expect(today.map((p) => actorKey(p.by))).toContain(person.id);
    const people = await team.listActivity({ group: 'team', cursor: null });
    expect(people.lines.map((l) => l.kind)).toContain('person_added');
    expect(people.lines[0]?.by).toEqual({ kind: 'owner' });
  });

  it('five wrong tries make them wait, and a new first PIN lets them in again', async () => {
    const { team, door } = shop();
    const { person, pin } = await team.addPerson(PERSON);
    await team.useThisDevice({ name: 'Counter' });
    const wrong = pin === '2580' ? '2581' : '2580';
    for (let i = 0; i < 5; i += 1) await errorCode(door.login({ staffId: person.id, pin: wrong }));
    expect(await errorCode(door.login({ staffId: person.id, pin }))).toBe('staff_waiting');
    const face = locked(await door.door()).people.find((p) => p.id === person.id);
    expect(face?.waitUntil).not.toBeNull();
    const again = await team.newPin({ id: person.id });
    expect((await door.login({ staffId: person.id, pin: again.pin })).state).toBe('setup');
  });

  it('a link opens until its person logged in, and an own phone shows only them (T242)', async () => {
    const { team, door } = shop();
    const person = (await team.getTeam()).people.find((p) => p.name === 'Rey Cruz');
    if (!person) throw new Error('no Rey');
    const link = await team.linkDevice({ kind: 'own', staffId: person.id });
    expect(link.device).toMatchObject({ name: 'Rey’s phone', waitingUntil: link.until });
    const faces = locked(await door.openLink({ code: link.code }));
    expect(faces.people.map((p) => p.name)).toEqual(['Rey Cruz']);
    // Opened again, say in Chrome after Messenger: still fine. A second link works too, and shows as one phone.
    expect((await door.openLink({ code: link.code })).state).toBe('locked');
    const second = await team.linkDevice({ kind: 'own', staffId: person.id });
    const phones = () =>
      team.getTeam().then((t) => t.devices.filter((d) => d.staffId === person.id).map((d) => d.id));
    expect(await phones()).toEqual([second.device.id]);
    const { pin } = await team.newPin({ id: person.id });
    await door.openLink({ code: link.code });
    await door.login({ staffId: person.id, pin });
    expect((await door.setPin({ pin: pin === '2580' ? '2468' : '2580' })).state).toBe('in');
    expect(await errorCode(door.openLink({ code: link.code }))).toBe('link_ended');
    expect(await phones()).toEqual([link.device.id]);
    // Turned off: their phone is nobody's device any more.
    await team.turnOffPerson({ id: person.id });
    expect(await door.door()).toEqual({ state: 'none', unlinked: true });
  });

  it('on Starter again, the devices are paused and nobody is lost', async () => {
    await shop().team.useThisDevice({ name: 'Counter' });
    expect((await shop('kanto-smash', { plan: 'default' }).door.door()).state).toBe('paused');
  });
});

describe('team API adapters (T227)', () => {
  const answers = (body: unknown) => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
      });
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    return calls;
  };

  it('asks the routes in docs/api.md', async () => {
    const calls = answers({ ok: true });
    const team = createApiOwnerTeamAdapter({ baseUrl: '/api', getToken: async () => null });
    await team.setMyPin({ pin: '7391' });
    await team.setCashierLimit({ limit: 'ask' });
    await team.unlinkDevice({ id: 'd/1' });
    expect(calls).toEqual([
      { url: '/api/owner/team/my-pin', method: 'PUT', body: { pin: '7391' } },
      { url: '/api/owner/team/limit', method: 'PUT', body: { limit: 'ask' } },
      { url: '/api/owner/team/devices/d%2F1/unlink', method: 'POST', body: {} },
    ]);
  });

  it('the door reads and writes /staff', async () => {
    const calls = answers({ state: 'none', unlinked: true });
    const door = createApiStaffDoor('/api');
    expect(StaffDoorSchema.parse(await door.door())).toEqual({ state: 'none', unlinked: true });
    await door.lock();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /api/staff/door',
      'POST /api/staff/lock',
    ]);
  });

  it('the session says whether the team logs in on this browser, also from an older API', async () => {
    answers({ session: null, teamDevice: true });
    expect(await createApiOwnerAuth('/api').getLogin()).toEqual({ claims: null, teamDevice: true });
    answers({ session: null });
    expect(await createApiOwnerAuth('/api').getLogin()).toEqual({
      claims: null,
      teamDevice: false,
    });
  });
});
