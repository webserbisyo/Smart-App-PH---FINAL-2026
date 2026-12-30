import { sql } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { ApiFailure } from '../common/api-failure.js';
import type { Db } from '../db/db.service.js';
import type { ApiEnv } from '../env.js';
import { readCookie, supportCookieName } from './session-cookies.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HelpSchema = z.object({ id: z.string(), tenant_id: z.string() });
export type Help = z.infer<typeof HelpSchema>;
// The shop a dashboard tab is helping (T134, audit M3): each tab sends its own, the cookie is shared.
export const HELP_SHOP_HEADER = 'x-help-shop';

export function headerOf(request: Request, name: string): string | null {
  const value = request.headers[name];
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
}

/** The caller's own open support session from its cookie, or null (an ended or someone else's is ignored). */
export async function openHelp(
  db: Db,
  request: Request,
  userId: string,
  appEnv: ApiEnv,
): Promise<Help | null> {
  const id = readCookie(request.headers.cookie, supportCookieName(appEnv));
  if (!id || !UUID.test(id)) return null;
  // A tab that is not helping (no header) is the founder's own login, never the shop's owner.
  const tabShop = headerOf(request, HELP_SHOP_HEADER);
  if (!tabShop) return null;
  const rows = await db.run({ userId, shopId: null, role: 'admin' }, async () => {
    const result = await db.tx.execute(sql`
      select id, tenant_id from public.support_sessions
      where id = ${id}::uuid and admin_user_id = ${userId}::uuid and ended_at is null and ends_at > now()`);
    return z.array(HelpSchema).parse(result.rows);
  });
  const open = rows[0] ?? null;
  if (open && open.tenant_id !== tabShop) throw new ApiFailure('support_moved', 409);
  return open;
}
