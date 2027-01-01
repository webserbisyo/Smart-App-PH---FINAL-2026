import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import {
  EMAIL_DAILY_LIMIT,
  manilaDate,
  planEmailWords,
  planHeldByCheck,
  planReminderStage,
  planStatus,
  type PlanReminderStage,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { Db, type TxScope } from '../db/db.service.js';
import { EmailCounter } from '../email/email-counter.js';
import { EmailSender } from '../email/email-sender.js';
import { FounderAlert } from '../email/founder-alert.js';
import { JobsService } from '../jobs/jobs.service.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { AdminService } from './admin.service.js';
import { day, iso } from './plan-columns.js';

const ADMIN: TxScope = { userId: null, shopId: null, role: 'admin' };
// D6: a sign-up that stopped after step 1 is deleted after 180 days.
const LEAD_KEEP_DAYS = 180;
const TimeSchema = z.union([z.string(), z.date()]);
const Num = z.coerce.number();

const ShopSchema = z.object({
  id: z.string(),
  trial_ends_at: TimeSchema.nullable(),
  paid_until: TimeSchema.nullable(),
  pending: z.boolean(),
});
type ShopRow = z.infer<typeof ShopSchema>;

// Live shops with the plan dates and their waiting payment's send time (T140).
const PlanRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  trial_ends_at: TimeSchema.nullable(),
  paid_until: TimeSchema.nullable(),
  pending_sent_at: TimeSchema.nullable(),
});
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The plan's daily jobs (T118, phases-7-9.md tasks 7.5 and 8.6), each under its own lock so two API copies
 * never both run one:
 * - 9:00 Manila: the reminders (Q9), each stage once per end day, by email and a Billing line; a shop with a
 *   payment waiting for the founder gets none.
 * - 0:05 Manila: shops set to close at the end of their paid time close, and the pages of shops whose plan
 *   paused overnight are read again, so customers see Paused at once (T140).
 * - 0:05 Manila: a planned move back to Starter whose day came is written down (T225). The plan already counts
 *   from that day by itself, so a late run changes nothing for the shop.
 * - 3:00 Manila: sign-ups that stopped after step 1 for 180 days are deleted (D6).
 * - 8:00 Manila: the founder's "all good" summary email (Q17).
 */
@Injectable()
export class PlanJobs {
  private readonly logger = new Logger('PlanJobs');
  private readonly adminEmail: string | null;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(EmailSender) private readonly sender: EmailSender,
    @Inject(EmailCounter) private readonly emailCount: EmailCounter,
    @Inject(FounderAlert) private readonly founder: FounderAlert,
    @Inject(StorefrontCache) private readonly cache: StorefrontCache,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.adminEmail = config.get<string>('ADMIN_EMAIL') ?? null;
  }

  @Cron('0 9 * * *', { name: 'plan-reminders', timeZone: 'Asia/Manila' })
  async reminders(now: Date = new Date()): Promise<number> {
    let sent = 0;
    let failed = 0;
    await this.jobs.runLocked('plan-reminders', async () => {
      const result = await this.db.tx.execute(sql`
        select t.id, t.trial_ends_at, t.paid_until,
          exists (select 1 from public.plan_payments p where p.tenant_id = t.id and p.status = 'pending') as pending
        from public.tenants t
        where t.stage = 'live' and not t.is_demo and t.closes_on is null`);
      for (const shop of ShopSchema.array().parse(result.rows)) {
        const outcome = await this.remindOne(shop, now);
        if (outcome === 'sent') sent += 1;
        if (outcome === 'failed') failed += 1;
      }
    });
    if (failed > 0) await this.alert('Plan reminders', failed, now);
    return sent;
  }

  /**
   * One shop's reminder for the day, if it is owed one and has not had it: once per stage and end day (the
   * job's own audit row says it went; the email is queued after the commit). Also run by the staging Test
   * tools (T140) for a single shop.
   */
  async remindOne(
    shop: ShopRow,
    now: Date,
  ): Promise<'sent' | 'failed' | 'none' | PlanReminderStage> {
    if (shop.pending) return 'none';
    const due = planReminderStage(
      { trialEndsAt: iso(shop.trial_ends_at), paidUntil: day(shop.paid_until) },
      now,
    );
    if (!due) return 'none';
    const key = `reminder:${due.stage}:${due.end}`;
    const seen = await this.db.tx.execute(sql`
      select 1 from public.audit_log
      where tenant_id = ${shop.id}::uuid and action = 'plan.reminder_auto' and target = ${key} limit 1`);
    if (seen.rows.length > 0) return 'none';
    const ok = await this.oneShop(shop.id, async () => {
      await this.admin.sendReminder(shop.id, due.stage, 'system', key);
      await this.admin.audit(shop.id, 'plan.reminder_auto', key, { stage: due.stage });
    });
    return ok ? 'sent' : 'failed';
  }

  /** Live shops (not demo, not closing) with their plan dates and waiting payment (T140). */
  private async planRows(): Promise<z.infer<typeof PlanRowSchema>[]> {
    const result = await this.db.tx.execute(sql`
      select t.id, t.slug, t.trial_ends_at, t.paid_until,
        (select min(p.created_at) from public.plan_payments p
          where p.tenant_id = t.id and p.status = 'pending') as pending_sent_at
      from public.tenants t
      where t.stage = 'live' and not t.is_demo`);
    return PlanRowSchema.array().parse(result.rows);
  }

  /**
   * Midnight pauses change no row, so nothing told the storefront: read the pages of shops whose plan
   * paused since yesterday again (T140). Orders were refused either way; this is what customers see.
   */
  @Cron('5 0 * * *', { name: 'plan-paused-pages', timeZone: 'Asia/Manila' })
  async pausedPages(now: Date = new Date()): Promise<string[]> {
    const slugs: string[] = [];
    await this.jobs.runLocked('plan-paused-pages', async () => {
      const before = new Date(now.getTime() - DAY_MS);
      for (const r of await this.planRows()) {
        const plan = {
          trialEndsAt: iso(r.trial_ends_at),
          paidUntil: day(r.paid_until),
          pendingSentAt: iso(r.pending_sent_at),
        };
        if (planStatus(plan, now) === 'paused' && planStatus(plan, before) !== 'paused')
          slugs.push(r.slug);
      }
      await this.cache.slugsChanged(slugs);
    });
    return slugs;
  }

  /**
   * One shop's step inside the job's transaction, behind a savepoint (S11): a shop that fails is rolled
   * back and skipped, and the other shops still go through.
   */
  private async oneShop(shopId: string, fn: () => Promise<void>): Promise<boolean> {
    await this.db.tx.execute(sql`savepoint plan_shop`);
    try {
      await fn();
      await this.db.tx.execute(sql`release savepoint plan_shop`);
      return true;
    } catch (error) {
      await this.db.tx.execute(sql`rollback to savepoint plan_shop`);
      this.logger.error(`Shop ${shopId} skipped: ${error instanceof Error ? error.name : 'error'}`);
      return false;
    }
  }

  /** Tells the founder by email that a job skipped shops (S11). */
  private async alert(job: string, count: number, now: Date): Promise<void> {
    await this.founder.send(job, planEmailWords.jobFailed, count, now);
  }

  @Cron('5 0 * * *', { name: 'plan-close-on', timeZone: 'Asia/Manila' })
  async closeDue(now: Date = new Date()): Promise<void> {
    let failed = 0;
    await this.jobs.runLocked('plan-close-on', async () => {
      const due = await this.db.tx.execute(sql`
        select id from public.tenants
        where stage <> 'closed' and closes_on is not null and closes_on < ${manilaDate(now)}::date
          and close_reason is not null`);
      for (const { id } of z.array(z.object({ id: z.string() })).parse(due.rows)) {
        const ok = await this.oneShop(id, async () => {
          await this.db.tx.execute(sql`
            update public.tenants set stage = 'closed', closed_at = now(), closes_on = null, updated_at = now()
            where id = ${id}::uuid and stage <> 'closed'`);
        });
        if (!ok) failed += 1;
      }
    });
    if (failed > 0) await this.alert('Closing shops', failed, now);
  }

  @Cron('5 0 * * *', { name: 'plan-next-tier', timeZone: 'Asia/Manila' })
  async nextTiers(now: Date = new Date()): Promise<void> {
    let failed = 0;
    await this.jobs.runLocked('plan-next-tier', async () => {
      const due = await this.db.tx.execute(sql`
        select id from public.tenants where next_tier_from <= ${manilaDate(now)}::date`);
      for (const { id } of z.array(z.object({ id: z.string() })).parse(due.rows)) {
        const ok = await this.oneShop(id, () => this.admin.applyNext(id, now));
        if (!ok) failed += 1;
      }
    });
    if (failed > 0) await this.alert('Back to Starter', failed, now);
  }

  @Cron('0 3 * * *', { name: 'stale-leads', timeZone: 'Asia/Manila' })
  async staleLeads(): Promise<void> {
    await this.jobs.runLocked('stale-leads', async () => {
      await this.db.tx.execute(sql`
        delete from public.signup_leads
        where tenant_id is null and created_at < now() - make_interval(days => ${LEAD_KEEP_DAYS})`);
    });
  }

  /** Retry keys live a day (T134, audit S6): long enough for any retry, short enough to stay small. */
  @Cron('15 3 * * *', { name: 'request-keys', timeZone: 'Asia/Manila' })
  async oldRequestKeys(): Promise<void> {
    await this.jobs.runLocked('request-keys', async () => {
      await this.db.tx.execute(
        sql`delete from public.request_keys where created_at < now() - interval '1 day'`,
      );
    });
  }

  /** Ended PIN logins (T216): they open nothing any more. */
  @Cron('25 3 * * *', { name: 'member-sessions', timeZone: 'Asia/Manila' })
  async oldMemberSessions(): Promise<void> {
    await this.jobs.runLocked('member-sessions', async () => {
      await this.db.tx.execute(sql`delete from public.member_sessions where expires_at < now()`);
    });
  }

  @Cron('0 8 * * *', { name: 'daily-summary', timeZone: 'Asia/Manila' })
  async dailySummary(now: Date = new Date()): Promise<boolean> {
    const to = this.adminEmail;
    if (!to) return false;
    const facts = await this.db.run(ADMIN, async () => {
      const result = await this.db.tx.execute(sql`
        select
          (select count(*) from public.tenants where stage = 'live' and not is_demo and not is_test) as live,
          (select count(*) from public.tenants where stage = 'asked' and not is_demo and not is_test) as asked,
          (select count(*) from public.tenants t
            join lateral (select "from" from public.billing_messages m where m.tenant_id = t.id
              order by m.created_at desc limit 1) last on last."from" = 'owner'
            where not t.is_demo and not t.is_test) as unread,
          (select count(*) from public.plan_payments where status = 'pending') as to_check,
          (select count(*) from public.track_events
            where status = 'sent' and sent_at > now() - interval '1 day') as sent,
          (select count(*) from public.track_events where status = 'failed') as failed,
          (select count(*) from public.track_events
            where problem = 'too_old' and created_at > now() - interval '8 days') as too_old,
          exists (select 1 from public.track_events where problem = 'token_expired' and status = 'failed')
            as token_problem`);
      return z
        .array(
          z.object({
            live: Num,
            asked: Num,
            unread: Num,
            to_check: Num,
            sent: Num,
            failed: Num,
            too_old: Num,
            token_problem: z.boolean(),
          }),
        )
        .parse(result.rows)[0];
    });
    if (!facts) return false;
    // T140: shops open only because a payment waits, and payments waiting over a day.
    const watch = await this.db.run(ADMIN, async () => {
      let held = 0;
      for (const r of await this.planRows()) {
        const plan = {
          trialEndsAt: iso(r.trial_ends_at),
          paidUntil: day(r.paid_until),
          pendingSentAt: iso(r.pending_sent_at),
        };
        if (planHeldByCheck(plan, now)) held += 1;
      }
      const old = await this.db.tx.execute(sql`
        select count(*) as n from public.plan_payments
        where status = 'pending' and created_at < ${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`);
      const oldChecks = z.array(z.object({ n: Num })).parse(old.rows)[0]?.n ?? 0;
      return { held, oldChecks };
    });
    const date = manilaDate(now);
    const w = planEmailWords.summary;
    const text = w.line({
      live: facts.live,
      asked: facts.asked,
      unread: facts.unread,
      toCheck: facts.to_check,
      sent: facts.sent,
      failed: facts.failed,
      tooOld: facts.too_old,
      tokenProblem: facts.token_problem,
      // 8 AM Manila is midnight UTC: Resend's day just ended (T139).
      emails: await this.emailCount.sentOn(new Date(now.getTime() - 60 * 60 * 1000)),
      emailLimit: EMAIL_DAILY_LIMIT,
      oldChecks: watch.oldChecks,
      held: watch.held,
    });
    const result = await this.sender.send(
      {
        to,
        subject: w.subject(date),
        text,
        html: text
          .split('\n')
          .map((line) => `<p>${line.replace(/[<>&]/g, '')}</p>`)
          .join(''),
      },
      `smartapp-summary-${date}`,
    );
    if (result !== 'sent') this.logger.warn(`Daily summary not sent: ${result}`);
    return result === 'sent';
  }
}
