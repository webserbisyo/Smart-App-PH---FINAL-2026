import { Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import {
  DEVICE_LINK_MINUTES,
  ShopDeviceKindEnum,
  TEAM_CODE_ALPHABET,
  TEAM_CODE_LENGTH,
  type ShopDeviceKind,
} from '@smartapp/core';
import { and, eq, gt, isNotNull, isNull, ne, sql, type SQL } from 'drizzle-orm';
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

/** A new short team code (T255): from the crypto random source, like every other secret here. */
function newTeamCode(): string {
  let code = '';
  for (let i = 0; i < TEAM_CODE_LENGTH; i++)
    code += TEAM_CODE_ALPHABET[randomInt(TEAM_CODE_ALPHABET.length)];
  return code;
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

  /** A device that is let in when its link is opened. An earlier link of the same person keeps working too. */
  async addLink(
    device: NewDevice,
  ): Promise<{ id: string; token: string; teamCode: string; until: string }> {
    const token = newToken();
    // A short code beside it, for the app on an iPhone's Home Screen (T255). The same life as the link.
    const teamCode = newTeamCode();
    const until = new Date(Date.now() + DEVICE_LINK_MINUTES[device.kind] * 60_000).toISOString();
    const id = await this.insert(device, {
      linkHash: hashOfToken(token),
      codeHash: hashOfToken(teamCode),
      linkExpiresAt: until,
    });
    return { id, token, teamCode, until };
  }

  /**
   * Opens a link: this browser gets the device's token, and the one that opened it before is out. Null when it ended,
   * was stopped, or someone already logged in with it.
   */
  openLink(linkToken: string): Promise<{ device: ShopDevice; token: string } | null> {
    return this.open(eq(shopDevices.linkHash, hashOfToken(linkToken)));
  }

  /** The same with the short team code typed in the app (T255). */
  openCode(teamCode: string): Promise<{ device: ShopDevice; token: string } | null> {
    return this.open(eq(shopDevices.codeHash, hashOfToken(teamCode)));
  }

  private async open(which: SQL): Promise<{ device: ShopDevice; token: string } | null> {
    const token = newToken();
    const [row] = await this.db.tx
      .update(shopDevices)
      .set({
        tokenHash: hashOfToken(token),
        lastSeenAt: sql`now()`,
      })
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          which,
          isNull(shopDevices.revokedAt),
          gt(shopDevices.linkExpiresAt, sql`now()`),
        ),
      )
      .returning(COLUMNS);
    return row ? { device: { ...row, kind: ShopDeviceKindEnum.parse(row.kind) }, token } : null;
  }

  /** Someone is in: the link ends, and so do that person's other links nobody logged in with. */
  async settle(device: ShopDevice): Promise<void> {
    const links = and(eq(shopDevices.tenantId, this.db.shopId), isNotNull(shopDevices.linkHash));
    const ended = await this.db.tx
      .update(shopDevices)
      .set({ linkHash: null, codeHash: null, linkExpiresAt: null })
      .where(and(links, eq(shopDevices.id, device.id)))
      .returning({ id: shopDevices.id });
    if (ended.length > 0 && device.staffId !== null) await this.stopLinks(device);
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
      .returning({ ...COLUMNS, linkHash: shopDevices.linkHash });
    if (!row) return null;
    const { linkHash, ...found } = row;
    const device = { ...found, kind: ShopDeviceKindEnum.parse(row.kind) };
    await this.sessions.endOnDevice(device.id);
    // Team shows a person's links as one, so stopping it stops them all.
    if (linkHash !== null && device.staffId !== null) await this.stopLinks(device);
    return device;
  }

  /** The other links of this phone's person. */
  private async stopLinks(device: ShopDevice): Promise<void> {
    if (device.staffId === null) return;
    await this.db.tx
      .update(shopDevices)
      .set({ revokedAt: sql`now()` })
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.staffId, device.staffId),
          ne(shopDevices.id, device.id),
          isNotNull(shopDevices.linkHash),
          isNull(shopDevices.revokedAt),
        ),
      );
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
    secret: { tokenHash: string } | { linkHash: string; codeHash: string; linkExpiresAt: string },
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
