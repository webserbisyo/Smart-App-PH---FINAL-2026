import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { needsShop, pinRole, roleAllows, StaffRoleEnum, type Permission } from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { ApiFailure, notFound, notSignedIn } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { tenantMembers } from '../db/generated/schema.js';
import { callerOf } from './caller.js';
import { shopTier } from '../platform/plan-columns.js';
import { Can, NEEDS_PRO_KEY, NO_TRANSACTION_KEY, NOT_IN_HELP_KEY } from './decorators.js';
import { readCookie, supportCookieName, type StaffCard } from './session-cookies.js';
import { SessionService } from './session.service.js';
import { StaffSessions } from './staff-sessions.js';
import { secondStepRequired, type ApiEnv } from '../env.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HelpSchema = z.object({ id: z.string(), tenant_id: z.string() });
const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// The shop a dashboard tab is helping (T134, audit M3): each tab sends its own, the cookie is shared.
export const HELP_SHOP_HEADER = 'x-help-shop';
// A write sent again with the same key runs once (T134, audit S6).
export const IDEMPOTENCY_HEADER = 'idempotency-key';
const KeptSchema = z.object({
  route: z.string(),
  response: z.object({ body: z.unknown() }).nullable(),
});

function headerOf(request: Request, name: string): string | null {
  const value = request.headers[name];
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
}

/**
 * Runs each route inside one database transaction as the caller (decision T116):
 * 1. opens the transaction with app.user_id set and the app_api role (app_admin for the founder's routes),
 * 2. finds the caller's shop in tenant_members (rule 12: never from the URL or body) and sets app.tenant_id,
 * 3. checks the role allows the route's permission, and the shop's plan has it (`@NeedsPro`),
 * 4. runs the handler, and commits before the answer is sent.
 * No shop, or the founder's routes for anyone else, answers Not found (rule 12).
 *
 * Help mode (T91, D8): a Super Admin with an open support session (its cookie, looked up for that same login)
 * runs the shop's routes as the shop's owner, still as app_api, and every write is logged in audit_log. The
 * tab names the shop it shows (x-help-shop): help started on another shop in another tab answers
 * support_moved, never a write into the wrong shop (T134, audit M3).
 *
 * The team (T227): with no email login, the PIN login's cookie is looked up in its own shop, and the request runs as
 * that person with what their job allows. The shop's id in the cookie only says where to look; without a matching
 * row nothing opens. An owner's PIN allows what a manager may do, and nothing works while the shop is on Starter.
 *
 * A write with an Idempotency-Key runs once per login and key: the key is kept with the answer in the same
 * transaction, so a retry (or two copies at once) gets the first answer and changes nothing (T134, audit S6).
 */
@Injectable()
export class ScopeInterceptor implements NestInterceptor {
  private readonly supportCookie: string;
  private readonly secondStep: boolean;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Db) private readonly db: Db,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(StaffSessions) private readonly staff: StaffSessions,
    @Inject(ConfigService) config: ConfigService,
  ) {
    const appEnv = config.get<ApiEnv>('APP_ENV') ?? 'development';
    this.supportCookie = supportCookieName(appEnv);
    this.secondStep = secondStepRequired(appEnv, config.get<'on' | 'off'>('ADMIN_SECOND_STEP'));
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(NO_TRANSACTION_KEY, targets) === true) {
      return next.handle();
    }
    const permission = this.reflector.getAllAndOverride(Can, targets);
    const request = context.switchToHttp().getRequest<Request>();
    const caller = callerOf(request);
    const user = caller.user;
    const admin = permission === 'platform:admin';
    const card = !user && permission && !admin ? this.sessions.staffCard(request, 'staff') : null;

    return from(
      (async () => {
        const help =
          !admin && permission && user?.isAdmin ? await this.openSupport(request, user.id) : null;
        // Super Admin and help mode need this login's authenticator code (T118 Q16); others never see this.
        if ((admin || help) && user?.isAdmin && this.secondStep && user.aal2 !== true) {
          throw new ApiFailure('second_step_needed', 403);
        }
        return this.db.run(
          {
            userId: user?.id ?? null,
            shopId: null,
            role: admin ? 'admin' : 'api',
            supportSessionId: help?.id ?? null,
          },
          async () => {
            if (admin && !user?.isAdmin) throw notFound();
            if (card) await this.openStaff(request, card);
            // Whose key it is: this login's, or this person's.
            const who = this.db.staff
              ? { column: sql.raw('staff_id'), id: this.db.staff.id }
              : user
                ? { column: sql.raw('user_id'), id: user.id }
                : null;
            const key =
              who && WRITES.has(request.method) ? headerOf(request, IDEMPOTENCY_HEADER) : null;
            const route = `${request.method} ${request.originalUrl.split('?')[0] ?? ''}`.slice(
              0,
              200,
            );
            if (key && who) {
              const claimed = await this.db.tx.execute(sql`
                insert into public.request_keys (${who.column}, key, route)
                values (${who.id}::uuid, ${key}::uuid, ${route})
                on conflict (${who.column}, key) do nothing returning key`);
              if (claimed.rows.length === 0) {
                const kept = await this.db.tx.execute(sql`
                  select route, response from public.request_keys
                  where ${who.column} = ${who.id}::uuid and key = ${key}::uuid`);
                const row = KeptSchema.array().parse(kept.rows)[0];
                if (!row || row.route !== route || !row.response)
                  throw new ApiFailure('invalid_input', 400);
                return row.response.body;
              }
            }
            const answer = await this.handle(context, next, request, permission, help);
            if (key && who)
              await this.db.tx.execute(sql`
                update public.request_keys set response = ${JSON.stringify({ body: answer ?? null })}::jsonb
                where ${who.column} = ${who.id}::uuid and key = ${key}::uuid`);
            return answer;
          },
        );
      })(),
    );
  }

  /** The route itself, as the shop's owner (help mode) or as the caller in their own shop. */
  private async handle(
    context: ExecutionContext,
    next: CallHandler,
    request: Request,
    permission: Permission | undefined,
    help: { id: string; tenant_id: string } | null,
  ): Promise<unknown> {
    const targets = [context.getHandler(), context.getClass()];
    const caller = callerOf(request);
    const user = caller.user;
    if (help && permission) {
      if (!roleAllows('owner', permission)) throw new ApiFailure('not_allowed', 403);
      if (this.reflector.getAllAndOverride<boolean>(NOT_IN_HELP_KEY, targets) === true) {
        throw new ApiFailure('support_locked', 403);
      }
      await this.db.useShop(help.tenant_id);
      caller.shop = { id: help.tenant_id, role: 'owner' };
      await this.checkPlan(targets, help.tenant_id);
      const result: unknown = await lastValueFrom(next.handle(), { defaultValue: undefined });
      if (WRITES.has(request.method)) {
        const route: unknown = Reflect.get(request, 'route');
        const path =
          typeof route === 'object' && route !== null ? Reflect.get(route, 'path') : null;
        await this.db.tx.execute(sql`
          insert into public.audit_log (actor_user_id, tenant_id, support_session_id, action, target)
          values (${user?.id ?? null}::uuid, ${help.tenant_id}::uuid, ${help.id}::uuid,
            ${`help.${request.method.toLowerCase()}`}, ${typeof path === 'string' ? path.slice(0, 200) : null})`);
      }
      return result;
    }
    const staff = caller.staff;
    if (staff && permission) {
      const role = pinRole(staff.role);
      if (!roleAllows(role, permission)) {
        // The owner themselves, with a PIN: they can, with their email login.
        throw new ApiFailure(
          roleAllows(staff.role, permission) ? 'email_login_needed' : 'not_allowed',
          403,
        );
      }
      caller.shop = { id: this.db.shopId, role };
      return lastValueFrom(next.handle(), { defaultValue: undefined });
    }
    if (permission && user && needsShop(permission)) {
      const [member] = await this.db.tx
        .select({ tenantId: tenantMembers.tenantId, role: tenantMembers.role })
        .from(tenantMembers)
        .where(eq(tenantMembers.userId, user.id))
        .limit(1);
      if (!member) throw notFound();
      const role = StaffRoleEnum.parse(member.role);
      if (!roleAllows(role, permission)) throw new ApiFailure('not_allowed', 403);
      await this.db.useShop(member.tenantId);
      caller.shop = { id: member.tenantId, role };
      await this.checkPlan(targets, member.tenantId);
    }
    return lastValueFrom(next.handle(), { defaultValue: undefined });
  }

  /** The person behind a PIN login's cookie, in the shop it names; an ended login needs a PIN again. */
  private async openStaff(request: Request, card: StaffCard): Promise<void> {
    await this.db.useShop(card.shopId);
    const login = await this.staff.find(card.token);
    if (!login) throw notSignedIn();
    if ((await shopTier(this.db, card.shopId)) !== 'pro') throw new ApiFailure('plan_needed', 403);
    await this.db.useStaff({ id: login.staffId, role: login.role });
    callerOf(request).staff = {
      id: login.staffId,
      role: login.role,
      deviceId: login.deviceId,
    };
  }

  private async checkPlan(targets: Parameters<Reflector['getAllAndOverride']>[1], shopId: string) {
    if (this.reflector.getAllAndOverride<boolean>(NEEDS_PRO_KEY, targets) !== true) return;
    if ((await shopTier(this.db, shopId)) !== 'pro') throw new ApiFailure('plan_needed', 403);
  }

  /** The caller's own open support session from its cookie, or null (an ended or someone else's is ignored). */
  private async openSupport(
    request: Request,
    userId: string,
  ): Promise<{ id: string; tenant_id: string } | null> {
    const id = readCookie(request.headers.cookie, this.supportCookie);
    if (!id || !UUID.test(id)) return null;
    // A tab that is not helping (no header) is the founder's own login, never the shop's owner.
    const tabShop = headerOf(request, HELP_SHOP_HEADER);
    if (!tabShop) return null;
    const rows = await this.db.run({ userId, shopId: null, role: 'admin' }, async () => {
      const result = await this.db.tx.execute(sql`
        select id, tenant_id from public.support_sessions
        where id = ${id}::uuid and admin_user_id = ${userId}::uuid and ended_at is null and ends_at > now()`);
      return z.array(HelpSchema).parse(result.rows);
    });
    const open = rows[0] ?? null;
    if (open && open.tenant_id !== tabShop) throw new ApiFailure('support_moved', 409);
    return open;
  }
}
