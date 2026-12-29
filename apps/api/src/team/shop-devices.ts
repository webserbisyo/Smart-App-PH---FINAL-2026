import { Inject, Injectable } from '@nestjs/common';
import { DEVICE_LINK_MINUTES, ShopDeviceKindEnum, type ShopDeviceKind } from '@smartapp/core';
import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { hashOfToken, newToken, StaffSessions } from '../auth/staff-sessions.js';
import { Db } from '../db/db.service.js';
import { shopDevices } from '../db/generated/schema.js';

export interface ShopDevice {
  id: string;
  kind: ShopDeviceKind;
  // A shared device's name; a person's own phone is named after its person.
  name: string | null;
  staffId: string | null;
}

export type NewDevice = { kind: 'shared'; name: string } | { kind: 'own'; staffId: string };

const COLUMNS = {
  id: shopDevices.id,
  kind: shopDevices.kind,
  name: shopDevices.name,
  staffId: shopDevices.staffId,
};

/** The tablets and phones the owner let in (T227). A device opens only the faces; a login still needs a PIN. */
@Injectable()
export class ShopDevices {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(StaffSessions) private readonly sessions: StaffSessions,
  ) {}

  /** The device behind this cookie token at the transaction's shop, or null when it was logged out. */
  async find(token: string): Promise<ShopDevice | null> {
    const [row] = await this.db.tx
      .select(COLUMNS)
      .from(shopDevices)
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.tokenHash, hashOfToken(token)),
          isNull(shopDevices.revokedAt),
        ),
      );
    if (!row) return null;
    // "Open just now" in Team, written once in five minutes; a tablet's own reads never wait on each other.
    await this.db.tx.execute(sql`
      update public.shop_devices set last_seen_at = now() where id = (
        select id from public.shop_devices
        where id = ${row.id}::uuid and (last_seen_at is null or last_seen_at < now() - interval '5 minutes')
        for update skip locked)`);
    return { ...row, kind: ShopDeviceKindEnum.parse(row.kind) };
  }

  /** A device that is let in now: the browser the owner is on. */
  async add(device: NewDevice): Promise<{ id: string; token: string }> {
    const token = newToken();
    return { id: await this.insert(device, { tokenHash: hashOfToken(token) }), token };
  }

  /** A device that is let in when its link is opened, once, within some minutes. */
  async addLink(device: NewDevice): Promise<{ id: string; token: string; until: string }> {
    const token = newToken();
    const until = new Date(Date.now() + DEVICE_LINK_MINUTES * 60_000).toISOString();
    // A newer link for the same phone replaces the one nobody opened.
    if (device.kind === 'own') {
      await this.db.tx
        .update(shopDevices)
        .set({ revokedAt: sql`now()` })
        .where(
          and(
            eq(shopDevices.tenantId, this.db.shopId),
            eq(shopDevices.staffId, device.staffId),
            isNotNull(shopDevices.linkHash),
            isNull(shopDevices.revokedAt),
          ),
        );
    }
    const id = await this.insert(device, { linkHash: hashOfToken(token), linkExpiresAt: until });
    return { id, token, until };
  }

  /** Opens a link: it stops working, and the device gets its own token. Null when it was used, ended or stopped. */
  async openLink(linkToken: string): Promise<{ device: ShopDevice; token: string } | null> {
    const token = newToken();
    const [row] = await this.db.tx
      .update(shopDevices)
      .set({
        tokenHash: hashOfToken(token),
        linkHash: null,
        linkExpiresAt: null,
        lastSeenAt: sql`now()`,
      })
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.linkHash, hashOfToken(linkToken)),
          isNull(shopDevices.revokedAt),
          gt(shopDevices.linkExpiresAt, sql`now()`),
        ),
      )
      .returning(COLUMNS);
    return row ? { device: { ...row, kind: ShopDeviceKindEnum.parse(row.kind) }, token } : null;
  }

  async rename(deviceId: string, name: string): Promise<void> {
    await this.db.tx
      .update(shopDevices)
      .set({ name })
      .where(and(eq(shopDevices.tenantId, this.db.shopId), eq(shopDevices.id, deviceId)));
  }

  /** Logged out for good: nothing opens on it any more, not even the faces. Null when it already was. */
  async revoke(deviceId: string): Promise<ShopDevice | null> {
    const [row] = await this.db.tx
      .update(shopDevices)
      .set({ revokedAt: sql`now()` })
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.id, deviceId),
          isNull(shopDevices.revokedAt),
        ),
      )
      .returning(COLUMNS);
    if (!row) return null;
    await this.sessions.endOnDevice(row.id);
    return { ...row, kind: ShopDeviceKindEnum.parse(row.kind) };
  }

  /** Someone's own phones, when their login is turned off. */
  async revokeOf(staffId: string): Promise<void> {
    await this.db.tx
      .update(shopDevices)
      .set({ revokedAt: sql`now()` })
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.staffId, staffId),
          isNull(shopDevices.revokedAt),
        ),
      );
  }

  private async insert(
    device: NewDevice,
    secret: { tokenHash: string } | { linkHash: string; linkExpiresAt: string },
  ): Promise<string> {
    const [row] = await this.db.tx
      .insert(shopDevices)
      .values({
        tenantId: this.db.shopId,
        kind: device.kind,
        name: device.kind === 'shared' ? device.name : null,
        staffId: device.kind === 'own' ? device.staffId : null,
        ...('tokenHash' in secret ? { lastSeenAt: new Date().toISOString() } : {}),
        ...secret,
      })
      .returning({ id: shopDevices.id });
    if (!row) throw new Error('The device was not saved.');
    return row.id;
  }
}
