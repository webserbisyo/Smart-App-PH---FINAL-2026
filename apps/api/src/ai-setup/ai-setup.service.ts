import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AI_LIMITS, ShopKindEnum, type AiReading, type ReadSetupInput } from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { callerOf } from '../auth/caller.js';
import { openHelp } from '../auth/help-session.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { tenants } from '../db/generated/schema.js';
import { secondStepRequired, type ApiEnv } from '../env.js';
import { readerPrompt } from './prompt.js';
import { READ_PATH } from './help-files.js';
import { SetupReader } from './reader.js';
import { toReading } from './to-reading.js';

/**
 * Set up with AI (T254): only the founder, only while helping a shop. It reads and answers; nothing is saved,
 * neither the files nor the draft. Posting goes through the owner's normal routes, each with its own checks.
 */
@Injectable()
export class AiSetupService {
  private readonly appEnv: ApiEnv;
  private readonly secondStep: boolean;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(SetupReader) private readonly reader: SetupReader,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.appEnv = config.get<ApiEnv>('APP_ENV') ?? 'development';
    this.secondStep = secondStepRequired(
      this.appEnv,
      config.get<'on' | 'off'>('ADMIN_SECOND_STEP'),
    );
  }

  async read(request: Request, input: ReadSetupInput): Promise<AiReading> {
    const user = callerOf(request).user;
    // An owner, their team or the founder outside help mode: the route is simply not there (rule 12).
    if (!user?.isAdmin) throw notFound();
    if (this.secondStep && user.aal2 !== true) throw new ApiFailure('second_step_needed', 403);
    const help = await openHelp(this.db, request, user.id, this.appEnv);
    if (!help) throw notFound();
    const bytes = input.files.reduce((sum, f) => sum + (f.data.length * 3) / 4, 0);
    if (bytes > AI_LIMITS.totalBytes) throw new ApiFailure('invalid_input', 400);

    const kind = await this.db.run(
      { userId: user.id, shopId: help.tenant_id, role: 'api', supportSessionId: help.id },
      async () => {
        const [shop] = await this.db.tx
          .select({ kind: tenants.kind })
          .from(tenants)
          .where(eq(tenants.id, help.tenant_id))
          .limit(1);
        if (!shop) throw notFound();
        // In the shop's log like every other thing done in help mode; what was in the files is not.
        await this.db.tx.execute(sql`
          insert into public.audit_log (actor_user_id, tenant_id, support_session_id, action, target)
          values (${user.id}::uuid, ${help.tenant_id}::uuid, ${help.id}::uuid, 'help.post', ${READ_PATH})`);
        return ShopKindEnum.parse(shop.kind);
      },
    );

    const answer = await this.reader.read(readerPrompt(kind), input);
    if (answer.kind === 'no_key') throw new ApiFailure('ai_not_set', 503);
    if (answer.kind === 'busy') throw new ApiFailure('ai_busy', 503);
    const reading = answer.kind === 'read' ? toReading(answer.json) : null;
    if (!reading) throw new ApiFailure('ai_unreadable', 422);
    return reading;
  }
}
