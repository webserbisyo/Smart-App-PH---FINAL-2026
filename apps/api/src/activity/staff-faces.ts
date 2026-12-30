import { Inject, Injectable } from '@nestjs/common';
import {
  OwnerAvatarSchema,
  StaffRoleEnum,
  startingAvatar,
  type Actor,
  type OwnerAvatar,
  type StaffFaceData,
} from '@smartapp/core';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db } from '../db/db.service.js';
import { staff } from '../db/generated/schema.js';

const OwnerRowSchema = z.object({ full_name: z.string().nullable(), avatar: z.unknown() });

/** A saved picture, or null when it is empty or from an older shape: the screens draw the initials then. */
export function pictureOf(saved: unknown): OwnerAvatar | null {
  const avatar = OwnerAvatarSchema.safeParse(saved);
  return avatar.success ? avatar.data : null;
}

/** Who a line names: our support, the owner, or someone of the team with their face. */
export function actorOf(support: boolean, person: StaffFaceData | undefined): Actor {
  if (support) return { kind: 'support' };
  return !person || person.role === 'owner' ? { kind: 'owner' } : { kind: 'staff', person };
}

/** Names and faces of the shop's people as they are now (T227); the owner's come from their own login. */
@Injectable()
export class StaffFaces {
  constructor(@Inject(Db) private readonly db: Db) {}

  async owner(): Promise<{ name: string; avatar: OwnerAvatar | null }> {
    const result = await this.db.tx.execute(
      sql`select full_name, avatar from private.owner_face()`,
    );
    const row = z.array(OwnerRowSchema).parse(result.rows)[0];
    const name = row?.full_name?.trim() ?? '';
    // Until they pick a picture, the same starting one their own login shows (SettingsService.profile).
    return { name, avatar: pictureOf(row?.avatar) ?? startingAvatar(name) };
  }

  async byId(ids: readonly (string | null)[]): Promise<ReadonlyMap<string, StaffFaceData>> {
    const wanted = [...new Set(ids.filter((id) => id !== null))];
    if (wanted.length === 0) return new Map();
    const rows = await this.db.tx
      .select({ id: staff.id, role: staff.role, name: staff.name, avatar: staff.avatar })
      .from(staff)
      .where(and(eq(staff.tenantId, this.db.shopId), inArray(staff.id, wanted)));
    return new Map(
      rows.map((r) => [
        r.id,
        {
          id: r.id,
          role: StaffRoleEnum.parse(r.role),
          name: r.name ?? '',
          avatar: pictureOf(r.avatar),
        },
      ]),
    );
  }
}
