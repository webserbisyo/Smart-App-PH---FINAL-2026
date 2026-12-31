import { Inject, Injectable } from '@nestjs/common';
import {
  callName,
  CashierLimitEnum,
  MyShopSchema,
  StaffDoorSchema,
  StaffRoleEnum,
  teamWords,
  type DoorPerson,
  type MyShop,
  type StaffDoor,
  type StaffLoginInput,
} from '@smartapp/core';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { pictureOf, StaffFaces } from '../activity/staff-faces.js';
import type { StaffCard } from '../auth/session-cookies.js';
import { hashOfToken, StaffSessions, type NewStaffSession } from '../auth/staff-sessions.js';
import { ApiFailure, notSignedIn } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopSettings, staff, staffPins, tenants } from '../db/generated/schema.js';
import { shopTier } from '../platform/plan-columns.js';
import { ShopDevices, type ShopDevice } from './shop-devices.js';
import { pinStateOf, StaffPins } from './staff-pins.js';

const CodeShopSchema = z.array(z.object({ shop: z.string().uuid().nullable() })).length(1);

/** The two cookies of a team browser. */
export interface TeamBrowser {
  device: StaffCard | null;
  staff: StaffCard | null;
}

export interface OpenedLogin {
  door: StaffDoor;
  card: StaffCard;
  maxAgeMs: number;
}

/**
 * The staff login on the shop's tablet or someone's work phone (T227). The device shows the faces; a person taps
 * theirs and types four numbers. Runs its own transactions, each inside the one shop the device's cookie names.
 */
@Injectable()
export class StaffDoors {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopDevices) private readonly devices: ShopDevices,
    @Inject(StaffSessions) private readonly sessions: StaffSessions,
    @Inject(StaffPins) private readonly pins: StaffPins,
    @Inject(StaffFaces) private readonly faces: StaffFaces,
  ) {}

  /** What this browser may open now. */
  async door(browser: TeamBrowser): Promise<StaffDoor> {
    const { device } = browser;
    if (!device) return { state: 'none', unlinked: false };
    return this.inShop(device.shopId, async () => {
      const found = await this.devices.find(device.token);
      return found ? this.look(found, this.staffToken(browser)) : { state: 'none', unlinked: true };
    });
  }

  /** The right face and PIN on a device the owner let in. */
  async login(card: StaffCard | null, input: StaffLoginInput): Promise<OpenedLogin> {
    if (!card) throw new ApiFailure('device_unlinked', 401);
    await this.inShop(card.shopId, async () => {
      const device = await this.openDevice(card);
      if (device.kind === 'own' && device.staffId !== input.staffId) {
        throw new ApiFailure('staff_pin_wrong', 401);
      }
    });
    const right = await this.pins.check(card.shopId, input.staffId, input.pin);
    if (!right) throw new ApiFailure('staff_pin_wrong', 401);
    return this.inShop(card.shopId, async () => {
      const device = await this.openDevice(card);
      const [person] = await this.db.tx
        .select({ id: staff.id })
        .from(staff)
        .where(and(this.active(), eq(staff.id, input.staffId)));
      // Turned off, or the PIN was changed, while it was being checked.
      if (!person || !(await this.pins.settle(person.id, right))) {
        throw new ApiFailure('staff_pin_wrong', 401);
      }
      const kind = right.kind === 'starter' ? 'setup' : 'in';
      if (kind === 'in') await this.devices.settle(device);
      return this.opened(device, card.shopId, await this.sessions.start(person.id, device, kind));
    });
  }

  /** After the first PIN: the person picks their own four numbers and is in. */
  async setPin(browser: TeamBrowser, pin: string): Promise<OpenedLogin> {
    const { device: card } = browser;
    const token = this.staffToken(browser);
    if (!card || !token) throw notSignedIn();
    return this.inShop(card.shopId, async () => {
      const device = await this.openDevice(card);
      const login = await this.sessions.find(token, 'setup');
      if (!login || login.deviceId !== device.id) throw notSignedIn();
      await this.pins.setOwn(login.staffId, pin);
      await this.devices.settle(device);
      return this.opened(
        device,
        card.shopId,
        await this.sessions.start(login.staffId, device, 'in'),
      );
    });
  }

  /** Locks the screen: the person on it is logged out, the device stays. */
  async lock(browser: TeamBrowser): Promise<StaffDoor> {
    const { device } = browser;
    if (!device) return { state: 'none', unlinked: false };
    return this.inShop(device.shopId, async () => {
      const found = await this.devices.find(device.token);
      if (!found) return { state: 'none', unlinked: true };
      await this.sessions.endOnDevice(found.id);
      return this.look(found, null);
    });
  }

  /** Opens the owner's link (T242: again too, until someone logged in): this browser is the shop's from now on. */
  /**
   * The short team code typed in the app (T255). Its shop is found first, by the one function that may look across
   * shops; then it opens in that shop like the link. A wrong code and an ended one say the same.
   */
  async openCode(teamCode: string): Promise<{ door: StaffDoor; card: StaffCard }> {
    const shopId = await this.db.run({ userId: null, shopId: null, role: 'api' }, async () => {
      const result = await this.db.tx.execute(
        sql`select private.team_code_shop(${hashOfToken(teamCode)}) as shop`,
      );
      return CodeShopSchema.parse(result.rows)[0]?.shop ?? null;
    });
    if (!shopId) throw new ApiFailure('link_ended', 410);
    return this.inShop(shopId, async () => {
      const opened = await this.devices.openCode(teamCode);
      if (!opened) throw new ApiFailure('link_ended', 410);
      return { door: await this.look(opened.device, null), card: { shopId, token: opened.token } };
    });
  }

  async openLink(link: StaffCard | null): Promise<{ door: StaffDoor; card: StaffCard }> {
    if (!link) throw new ApiFailure('link_ended', 410);
    return this.inShop(link.shopId, async () => {
      const opened = await this.devices.openLink(link.token);
      if (!opened) throw new ApiFailure('link_ended', 410);
      return {
        door: await this.look(opened.device, null),
        card: { shopId: link.shopId, token: opened.token },
      };
    });
  }

  /** The faces of a device that was just let in, inside the owner's own request. */
  look(device: ShopDevice, staffToken: string | null): Promise<StaffDoor> {
    return this.read(device, staffToken);
  }

  /**
   * Runs `work` as the person who is logged in on this device, in a transaction of its own (T230). For the few things
   * that need a second person's PIN on it.
   */
  async asPerson<T>(browser: TeamBrowser, work: (staffId: string) => Promise<T>): Promise<T> {
    const { device: card } = browser;
    const token = this.staffToken(browser);
    if (!card || !token) throw notSignedIn();
    return this.inShop(card.shopId, async () => {
      const device = await this.openDevice(card);
      const login = await this.sessions.find(token, 'in');
      if (!login || login.deviceId !== device.id) throw notSignedIn();
      await this.db.useStaff({ id: login.staffId, role: login.role });
      return work(login.staffId);
    });
  }

  // ---- Inside ----------------------------------------------------------------------------------

  private inShop<T>(shopId: string, work: () => Promise<T>): Promise<T> {
    return this.db.run({ userId: null, shopId, role: 'api' }, work);
  }

  /** The login's token, only when it belongs to the same shop as the device. */
  private staffToken({ device, staff: login }: TeamBrowser): string | null {
    return device && login?.shopId === device.shopId ? login.token : null;
  }

  private async openDevice(card: StaffCard): Promise<ShopDevice> {
    const device = await this.devices.find(card.token);
    if (!device) throw new ApiFailure('device_unlinked', 401);
    if ((await shopTier(this.db, this.db.shopId)) !== 'pro') {
      throw new ApiFailure('plan_needed', 403);
    }
    return device;
  }

  private async opened(
    device: ShopDevice,
    shopId: string,
    session: NewStaffSession,
  ): Promise<OpenedLogin> {
    return {
      door: await this.read(device, session.token),
      card: { shopId, token: session.token },
      maxAgeMs: session.maxAgeMs,
    };
  }

  private async read(device: ShopDevice, staffToken: string | null): Promise<StaffDoor> {
    const shop = await this.shop();
    if (shop.stage === 'closed') return { state: 'none', unlinked: true };
    if (shop.plan !== 'pro') return { state: 'paused', shop };
    const people = await this.people(device);
    const theirs = people.find((p) => p.id === device.staffId)?.name ?? shop.name;
    const shownDevice = {
      kind: device.kind,
      name: device.name ?? teamWords.phoneOf(callName(theirs, [])),
    };
    for (const kind of ['in', 'setup'] as const) {
      const login = staffToken ? await this.sessions.find(staffToken, kind) : null;
      const person = people.find((p) => p.id === login?.staffId);
      if (!login || !person || login.deviceId !== device.id) continue;
      return StaffDoorSchema.parse(
        kind === 'setup'
          ? { state: 'setup', shop, device: shownDevice, person }
          : {
              state: 'in',
              shop,
              device: shownDevice,
              person,
              limit: person.role === 'cashier' ? await this.limit() : null,
            },
      );
    }
    return StaffDoorSchema.parse({
      state: 'locked',
      shop,
      device: shownDevice,
      people,
      newOrders: await this.newOrders(),
    });
  }

  private async shop(): Promise<MyShop> {
    const [row] = await this.db.tx
      .select({
        id: tenants.id,
        slug: tenants.slug,
        name: tenants.name,
        kind: tenants.kind,
        stage: tenants.stage,
        isDemo: tenants.isDemo,
      })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    return MyShopSchema.parse({ ...row, plan: await shopTier(this.db, this.db.shopId) });
  }

  private active() {
    return and(eq(staff.tenantId, this.db.shopId), isNull(staff.offAt));
  }

  /** Who can tap their face here: everyone with a PIN, or on a work phone only its person. */
  private async people(device: ShopDevice): Promise<DoorPerson[]> {
    const rows = await this.db.tx
      .select({
        id: staff.id,
        role: staff.role,
        name: staff.name,
        avatar: staff.avatar,
        kind: staffPins.kind,
        expiresAt: staffPins.expiresAt,
        lockedUntil: staffPins.lockedUntil,
        offAt: staffPins.offAt,
      })
      .from(staff)
      .innerJoin(
        staffPins,
        and(eq(staffPins.tenantId, staff.tenantId), eq(staffPins.staffId, staff.id)),
      )
      .where(and(this.active(), device.staffId === null ? undefined : eq(staff.id, device.staffId)))
      .orderBy(sql`${staff.role} = 'owner'`, asc(staff.createdAt), asc(staff.id));
    const now = new Date();
    const owner = rows.some((r) => r.role === 'owner') ? await this.faces.owner() : null;
    return rows.map((r) => {
      const { state, until } = pinStateOf(r, now);
      const face =
        r.role === 'owner' && owner ? owner : { name: r.name ?? '', avatar: pictureOf(r.avatar) };
      return {
        id: r.id,
        role: StaffRoleEnum.parse(r.role),
        ...face,
        waitUntil: state === 'waiting' ? until : null,
        blocked: state === 'blocked' || state === 'ended',
      };
    });
  }

  private async limit() {
    const [row] = await this.db.tx
      .select({ limit: shopSettings.cashierLimit })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return CashierLimitEnum.parse(row?.limit ?? 'small');
  }

  /** Orders nobody opened yet. A locked tablet shows only how many. */
  private async newOrders(): Promise<number> {
    const result = await this.db.tx.execute<{ n: number }>(sql`
      select count(*)::integer as n from public.orders
      where tenant_id = ${this.db.shopId}::uuid and status = 'placed' and seen_at is null and source <> 'owner'`);
    return Number(result.rows[0]?.n ?? 0);
  }
}
