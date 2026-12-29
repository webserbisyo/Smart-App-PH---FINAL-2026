import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  IDLE_ENDS_MINUTES,
  LOGIN_HOURS,
  ShopDeviceKindEnum,
  StaffRoleEnum,
  type ShopDeviceKind,
  type StaffRole,
} from '@smartapp/core';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { shopDevices, staff, staffSessions } from '../db/generated/schema.js';

export type StaffSessionKind = 'setup' | 'in';

// After the first PIN there are this many minutes to pick an own one.
const SETUP_MINUTES = 15;
const MINUTE = 60_000;

export interface StaffLogin {
  sessionId: string;
  deviceId: string;
  staffId: string;
  role: StaffRole;
}

export interface NewStaffSession {
  token: string;
  maxAgeMs: number;
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOfToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/**
 * Who is logged in with a PIN on the shop's tablet or a work phone (T227). The cookie holds a random token, the
 * table only its SHA-256, and RLS keeps every look inside the shop of the transaction. A login ends by itself: after
 * a while without a request, when the person's login or the device is turned off, or at its last hour.
 */
@Injectable()
export class StaffSessions {
  constructor(@Inject(Db) private readonly db: Db) {}

  /** The open login behind this token at the transaction's shop, or null. */
  async find(token: string, kind: StaffSessionKind = 'in'): Promise<StaffLogin | null> {
    const now = new Date();
    const [row] = await this.db.tx
      .select({
        sessionId: staffSessions.id,
        usedAt: staffSessions.usedAt,
        staffId: staff.id,
        role: staff.role,
        deviceId: shopDevices.id,
        deviceKind: shopDevices.kind,
      })
      .from(staffSessions)
      .innerJoin(
        staff,
        and(
          eq(staff.tenantId, staffSessions.tenantId),
          eq(staff.id, staffSessions.staffId),
          isNull(staff.offAt),
        ),
      )
      .innerJoin(
        shopDevices,
        and(
          eq(shopDevices.tenantId, staffSessions.tenantId),
          eq(shopDevices.id, staffSessions.deviceId),
          isNull(shopDevices.revokedAt),
        ),
      )
      .where(
        and(
          eq(staffSessions.tenantId, this.db.shopId),
          eq(staffSessions.tokenHash, hashOfToken(token)),
          eq(staffSessions.kind, kind),
          isNull(staffSessions.endedAt),
          gt(staffSessions.expiresAt, now.toISOString()),
        ),
      );
    if (!row) return null;
    const idle = now.getTime() - new Date(row.usedAt).getTime();
    if (idle > IDLE_ENDS_MINUTES[ShopDeviceKindEnum.parse(row.deviceKind)] * MINUTE) return null;
    if (idle > MINUTE) await this.touch(row.sessionId);
    return {
      sessionId: row.sessionId,
      deviceId: row.deviceId,
      staffId: row.staffId,
      role: StaffRoleEnum.parse(row.role),
    };
  }

  /** Logs a person in on a device; whoever was on it is logged out. */
  async start(
    staffId: string,
    device: { id: string; kind: ShopDeviceKind },
    kind: StaffSessionKind,
  ): Promise<NewStaffSession> {
    // Two logins at the same moment on one device wait for each other.
    await this.db.tx.execute(
      sql`select 1 from public.shop_devices where id = ${device.id}::uuid and tenant_id = ${this.db.shopId}::uuid for update`,
    );
    await this.endOnDevice(device.id);
    const token = newToken();
    const maxAgeMs =
      kind === 'setup' ? SETUP_MINUTES * MINUTE : LOGIN_HOURS[device.kind] * 60 * MINUTE;
    await this.db.tx.insert(staffSessions).values({
      tenantId: this.db.shopId,
      staffId,
      deviceId: device.id,
      kind,
      tokenHash: hashOfToken(token),
      expiresAt: new Date(Date.now() + maxAgeMs).toISOString(),
    });
    return { token, maxAgeMs };
  }

  async endOnDevice(deviceId: string): Promise<void> {
    await this.end(eq(staffSessions.deviceId, deviceId));
  }

  /** A new PIN or a login turned off: the person is out everywhere. */
  async endAllOf(staffId: string): Promise<void> {
    await this.end(eq(staffSessions.staffId, staffId));
  }

  private async end(which: ReturnType<typeof eq>): Promise<void> {
    await this.db.tx
      .update(staffSessions)
      .set({ endedAt: sql`now()` })
      .where(and(eq(staffSessions.tenantId, this.db.shopId), which, isNull(staffSessions.endedAt)));
  }

  /** "On now", written once a minute. Requests that come together never wait for each other here. */
  private async touch(sessionId: string): Promise<void> {
    await this.db.tx.execute(sql`
      update public.staff_sessions set used_at = now() where id = (
        select id from public.staff_sessions
        where id = ${sessionId}::uuid and used_at < now() - interval '1 minute' for update skip locked)`);
  }
}
