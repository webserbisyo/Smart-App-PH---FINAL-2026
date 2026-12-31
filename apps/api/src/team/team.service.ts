import { Inject, Injectable } from '@nestjs/common';
import {
  callName,
  CashierLimitEnum,
  ON_NOW_MINUTES,
  STAFF_MAX,
  StaffRoleEnum,
  TeamSchema,
  teamWords,
  type CashierLimit,
  type DeviceLink,
  type DeviceLinkInput,
  type FirstPin,
  type PersonInput,
  type Team,
  type TeamDevice,
  type TeamPerson,
} from '@smartapp/core';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Actors } from '../activity/actors.js';
import { ShopLog } from '../activity/shop-log.js';
import { pictureOf, StaffFaces } from '../activity/staff-faces.js';
import { staffCardText, type StaffCard } from '../auth/session-cookies.js';
import { StaffSessions } from '../auth/staff-sessions.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopSettings, staff } from '../db/generated/schema.js';
import { ShopDevices, type NewDevice, type ShopDevice } from './shop-devices.js';
import { pinStateOf, StaffPins } from './staff-pins.js';

const isoOf = (at: string | null) => (at === null ? null : new Date(at).toISOString());

const PeopleRowSchema = z.array(
  z.object({
    id: z.string(),
    role: StaffRoleEnum,
    name: z.string().nullable(),
    avatar: z.unknown(),
    off_at: z.string().nullable(),
    pin_kind: z.enum(['starter', 'own']).nullable(),
    pin_expires_at: z.string().nullable(),
    pin_locked_until: z.string().nullable(),
    pin_off_at: z.string().nullable(),
    // Their newest login.
    used_at: z.string().nullable(),
    on_now: z.boolean(),
    device_kind: z.enum(['shared', 'own']).nullable(),
    device_name: z.string().nullable(),
  }),
);

const DeviceRowSchema = z.array(
  z.object({
    id: z.string(),
    kind: z.enum(['shared', 'own']),
    name: z.string().nullable(),
    staff_id: z.string().nullable(),
    used_by: z.string().nullable(),
    last_seen_at: z.string().nullable(),
    waiting_until: z.string().nullable(),
  }),
);

/** The owner's Team page (T227): who can log in, on which devices, and how much money a cashier may give back. */
@Injectable()
export class TeamService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopDevices) private readonly devices: ShopDevices,
    @Inject(StaffSessions) private readonly sessions: StaffSessions,
    @Inject(StaffPins) private readonly pins: StaffPins,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
    @Inject(Actors) private readonly actors: Actors,
    @Inject(ShopLog) private readonly log: ShopLog,
  ) {}

  async team(): Promise<Team> {
    await this.actors.ownerId();
    const people = await this.people();
    const [settings] = await this.db.tx
      .select({ limit: shopSettings.cashierLimit })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return TeamSchema.parse({
      people,
      devices: await this.shopDevices(people),
      limit: CashierLimitEnum.parse(settings?.limit ?? 'small'),
      pinsReady: this.pins.ready,
    });
  }

  // ---- People ----------------------------------------------------------------------------------

  async add(input: PersonInput): Promise<FirstPin> {
    this.pins.needVault();
    await this.needRoom();
    const [row] = await this.db.tx
      .insert(staff)
      .values({
        tenantId: this.db.shopId,
        role: input.role,
        name: input.name,
        avatar: input.avatar,
      })
      .returning({ id: staff.id });
    if (!row) throw new Error('The person was not saved.');
    await this.log.add([{ action: 'person_added', subject: input.name }]);
    return this.firstPin(row.id);
  }

  async change(staffId: string, input: PersonInput): Promise<TeamPerson> {
    const before = await this.lockPerson(staffId);
    await this.db.tx
      .update(staff)
      .set({ name: input.name, avatar: input.avatar, role: input.role })
      .where(this.isPerson(staffId));
    // A new job counts from their very next tap: the role is read again on every request.
    if (before.role !== input.role) {
      await this.log.add([{ action: 'job_changed', subject: input.name }]);
    }
    return this.person(staffId);
  }

  /** A new first PIN; the old one stops and they are logged out everywhere. */
  async newPin(staffId: string): Promise<FirstPin> {
    const person = await this.lockPerson(staffId);
    if (person.offAt) throw new ApiFailure('person_changed', 409);
    await this.log.add([{ action: 'pin_new', subject: person.name ?? '' }]);
    return this.firstPin(staffId);
  }

  /** Off right away, on every device. Their old orders and lines keep their name. */
  async turnOff(staffId: string): Promise<TeamPerson> {
    const person = await this.lockPerson(staffId);
    if (!person.offAt) {
      await this.db.tx
        .update(staff)
        .set({ offAt: sql`now()` })
        .where(this.isPerson(staffId));
      await this.sessions.endAllOf(staffId);
      await this.pins.forget(staffId);
      await this.devices.revokeOf(staffId);
      await this.log.add([{ action: 'person_off', subject: person.name ?? '' }]);
    }
    return this.person(staffId);
  }

  /** Back on the team, with a new first PIN. */
  async turnOn(staffId: string): Promise<FirstPin> {
    this.pins.needVault();
    await this.needRoom();
    const person = await this.lockPerson(staffId);
    if (!person.offAt) throw new ApiFailure('person_changed', 409);
    await this.db.tx.update(staff).set({ offAt: null }).where(this.isPerson(staffId));
    await this.log.add([{ action: 'person_on', subject: person.name ?? '' }]);
    return this.firstPin(staffId);
  }

  /** The owner's own PIN, for the shop's tablet. */
  async setMyPin(pin: string): Promise<void> {
    await this.pins.setOwn(await this.actors.ownerId(), pin);
  }

  async setLimit(limit: CashierLimit): Promise<void> {
    const changed = await this.db.tx
      .update(shopSettings)
      .set({ cashierLimit: limit })
      .where(
        and(
          eq(shopSettings.tenantId, this.db.shopId),
          sql`${shopSettings.cashierLimit} <> ${limit}`,
        ),
      )
      .returning({ id: shopSettings.tenantId });
    if (changed.length > 0) await this.log.add([{ action: 'limit_changed', subject: limit }]);
  }

  // ---- Devices ---------------------------------------------------------------------------------

  /** This browser is the team's from now on. A tablet that already was only gets the new name. */
  async useHere(
    name: string,
    current: StaffCard | null,
  ): Promise<{ device: ShopDevice; card: StaffCard }> {
    const shopId = this.db.shopId;
    const known = current?.shopId === shopId ? await this.devices.find(current.token) : null;
    if (current && known?.kind === 'shared') {
      await this.devices.rename(known.id, name);
      return { device: { ...known, name }, card: current };
    }
    const { id, token } = await this.devices.add({ kind: 'shared', name });
    await this.log.add([{ action: 'device_added', subject: name }]);
    return { device: { id, kind: 'shared', name, staffId: null }, card: { shopId, token } };
  }

  async addLink(input: DeviceLinkInput): Promise<DeviceLink> {
    let device: NewDevice = { kind: 'shared', name: input.kind === 'shared' ? input.name : '' };
    if (input.kind === 'own') {
      const person = await this.lockPerson(input.staffId);
      if (person.offAt) throw new ApiFailure('person_changed', 409);
      device = { kind: 'own', staffId: input.staffId };
    }
    const { id, token, teamCode, until } = await this.devices.addLink(device);
    const added = (await this.shopDevices(await this.people())).find((d) => d.id === id);
    if (!added) throw new Error('The link was not saved.');
    await this.log.add([{ action: 'device_added', subject: added.name }]);
    return {
      device: added,
      code: staffCardText({ shopId: this.db.shopId, token }),
      teamCode,
      until,
    };
  }

  async unlink(deviceId: string): Promise<void> {
    const people = await this.people();
    const device = await this.devices.revoke(deviceId);
    if (!device) throw notFound();
    await this.log.add([{ action: 'device_off', subject: this.nameOf(device, people) }]);
  }

  // ---- Inside ----------------------------------------------------------------------------------

  private isPerson(staffId: string) {
    return and(
      eq(staff.tenantId, this.db.shopId),
      eq(staff.id, staffId),
      // The owner's row is never changed here.
      sql`${staff.role} <> 'owner'`,
    );
  }

  private async lockPerson(staffId: string) {
    const [row] = await this.db.tx
      .select({ role: staff.role, name: staff.name, offAt: staff.offAt })
      .from(staff)
      .where(this.isPerson(staffId))
      .for('update');
    if (!row) throw notFound();
    return row;
  }

  /** Two people added at the same moment can't pass the limit: each waits for the owner's row. */
  private async needRoom(): Promise<void> {
    const owner = await this.actors.ownerId();
    await this.db.tx.execute(sql`select 1 from public.staff where id = ${owner}::uuid for update`);
    const result = await this.db.tx.execute<{ n: number }>(sql`
      select count(*)::integer as n from public.staff
      where tenant_id = ${this.db.shopId}::uuid and role <> 'owner' and off_at is null`);
    if (Number(result.rows[0]?.n ?? 0) >= STAFF_MAX) throw new ApiFailure('staff_limit', 409);
  }

  private async firstPin(staffId: string): Promise<FirstPin> {
    const { pin, until } = await this.pins.giveFirst(staffId);
    return { person: await this.person(staffId), pin, until };
  }

  private async person(staffId: string): Promise<TeamPerson> {
    const person = (await this.people()).find((p) => p.id === staffId);
    if (!person) throw notFound();
    return person;
  }

  private async people(): Promise<TeamPerson[]> {
    const result = await this.db.tx.execute(sql`
      select s.id, s.role, s.name, s.avatar, s.off_at,
        p.kind as pin_kind, p.expires_at as pin_expires_at, p.locked_until as pin_locked_until,
        p.off_at as pin_off_at,
        l.used_at, coalesce(l.on_now, false) as on_now, l.device_kind, l.device_name
      from public.staff s
      left join public.staff_pins p on p.tenant_id = s.tenant_id and p.staff_id = s.id
      left join lateral (
        select n.used_at, d.kind as device_kind, d.name as device_name,
          n.ended_at is null and n.expires_at > now() and d.revoked_at is null
            and n.used_at > now() - make_interval(mins => ${ON_NOW_MINUTES}) as on_now
        from public.staff_sessions n
        join public.shop_devices d on d.tenant_id = n.tenant_id and d.id = n.device_id
        where n.tenant_id = s.tenant_id and n.staff_id = s.id and n.kind = 'in'
        order by n.used_at desc
        limit 1
      ) l on true
      where s.tenant_id = ${this.db.shopId}::uuid
      order by s.role = 'owner' desc, s.off_at is not null, s.created_at, s.id`);
    const rows = PeopleRowSchema.parse(result.rows);
    const owner = await this.faces.owner();
    const names = [owner.name, ...rows.filter((r) => !r.off_at).map((r) => r.name ?? '')];
    const now = new Date();
    return rows.map((r) => {
      const { state, until } = pinStateOf(
        r.pin_kind && {
          kind: r.pin_kind,
          expiresAt: r.pin_expires_at,
          lockedUntil: r.pin_locked_until,
          offAt: r.pin_off_at,
        },
        now,
      );
      const face = r.role === 'owner' ? owner : { name: r.name ?? '', avatar: pictureOf(r.avatar) };
      return {
        id: r.id,
        role: r.role,
        ...face,
        pin: state,
        pinUntil: until,
        offAt: isoOf(r.off_at),
        onNow: r.on_now,
        where:
          r.device_kind === 'own' ? teamWords.phoneOf(callName(face.name, names)) : r.device_name,
        lastSeenAt: isoOf(r.used_at),
      };
    });
  }

  /** Devices that can open, and links nobody logged in with yet: one a person, the newest. */
  private async shopDevices(people: readonly TeamPerson[]): Promise<TeamDevice[]> {
    const result = await this.db.tx.execute(sql`
      select d.id, d.kind, d.name, d.staff_id, d.last_seen_at,
        case when d.token_hash is null then d.link_expires_at end as waiting_until,
        (select n.staff_id from public.staff_sessions n
          where n.device_id = d.id and n.ended_at is null and n.kind = 'in' and n.expires_at > now()
            and n.used_at > now() - make_interval(mins => ${ON_NOW_MINUTES})) as used_by
      from public.shop_devices d
      where d.tenant_id = ${this.db.shopId}::uuid and d.revoked_at is null
        and (d.link_hash is null or d.token_hash is not null or d.link_expires_at > now())
        and not (d.kind = 'own' and d.link_hash is not null and exists (
          select 1 from public.shop_devices l
          where l.staff_id = d.staff_id and l.link_hash is not null and l.revoked_at is null
            and l.link_expires_at > now() and (l.created_at, l.id) > (d.created_at, d.id)))
      order by d.kind = 'own', d.created_at, d.id`);
    return DeviceRowSchema.parse(result.rows).map((d) => ({
      id: d.id,
      kind: d.kind,
      name: this.nameOf({ name: d.name, staffId: d.staff_id }, people),
      staffId: d.staff_id,
      usedBy: d.used_by,
      lastSeenAt: isoOf(d.last_seen_at),
      waitingUntil: isoOf(d.waiting_until),
    }));
  }

  private nameOf(
    device: Pick<ShopDevice, 'name' | 'staffId'>,
    people: readonly TeamPerson[],
  ): string {
    if (device.name !== null) return device.name;
    const person = people.find((p) => p.id === device.staffId);
    const names = people.filter((p) => !p.offAt).map((p) => p.name);
    return teamWords.phoneOf(callName(person?.name ?? '', names));
  }
}
