import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { JobsService } from '../jobs/jobs.service.js';

// "Last here" in Team looks back this far.
const KEEP_DAYS = 30;

/** 4:00 AM Manila, as app_admin: links nobody opened, devices logged out and logins over for a month are deleted. */
@Injectable()
export class TeamJobs {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}

  @Cron('0 4 * * *', { name: 'staff-logins-old', timeZone: 'Asia/Manila' })
  async removeOld(): Promise<void> {
    await this.jobs.runLocked('staff-logins-old', async () => {
      const before = sql`now() - make_interval(days => ${KEEP_DAYS})`;
      // A device takes its logins along.
      await this.db.tx.execute(sql`
        delete from public.shop_devices
        where revoked_at < ${before} or link_expires_at < now() - interval '1 day'`);
      // The newest login of each person stays, so "Last here" never turns into "Has not logged in yet".
      await this.db.tx.execute(sql`
        delete from public.staff_sessions s
        where s.used_at < ${before} and (s.ended_at is not null or s.expires_at < now())
          and (s.kind = 'setup' or exists (
            select 1 from public.staff_sessions newer
            where newer.staff_id = s.staff_id and newer.kind = 'in'
              and (newer.used_at, newer.id) > (s.used_at, s.id)))`);
    });
  }
}
