import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  callName,
  emailDay,
  formatManila,
  nextTeamEmailAt,
  teamEmailProblem,
  teamEmailWords,
  type EmailLinkInput,
  type LinkEmailed,
} from '@smartapp/core';
import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { parseStaffCard } from '../auth/session-cookies.js';
import { hashOfToken } from '../auth/staff-sessions.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopDevices, staff, teamLinkEmails, tenants } from '../db/generated/schema.js';
import { EmailSender, type EmailMessage } from '../email/email-sender.js';
import { escapeHtml } from '../email/escape-html.js';

const SentByAllSchema = z.array(z.object({ sent: z.number() })).length(1);

/**
 * Sends someone's login link to their email (T244). It goes out while the owner waits, so the screen can say what
 * really happened; when it does not go, nothing is counted. The address and the link are never kept or logged.
 */
@Injectable()
export class TeamLinkEmails {
  private readonly dashboardUrl: string;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(EmailSender) private readonly sender: EmailSender,
    @Inject(ConfigService) config: ConfigService,
  ) {
    const url = config.get<string>('DASHBOARD_URL') ?? 'http://localhost:5173';
    this.dashboardUrl = url.endsWith('/') ? url.slice(0, -1) : url;
  }

  async send(deviceId: string, { code, email }: EmailLinkInput): Promise<LinkEmailed> {
    const shopId = this.db.shopId;
    // One at a time for a shop, so two taps can't pass the day's limit.
    await this.db.tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`team-email:${shopId}`}, 0))`,
    );
    const link = await this.waitingLink(deviceId, code);
    const now = new Date();
    const sent = await this.sentLately();
    const problem = teamEmailProblem(
      link.staffId,
      { sent, sentByAll: await this.sentByAll(now) },
      now,
    );
    if (problem) throw new ApiFailure(problem, 429);

    const [row] = await this.db.tx
      .insert(teamLinkEmails)
      .values({ tenantId: shopId, staffId: link.staffId })
      .returning({ id: teamLinkEmails.id });
    if (!row) throw new Error('The email was not counted.');
    const result = await this.sender.send(
      this.write(email, { ...link, url: `${this.dashboardUrl}/join#${code}` }),
      `smartapp-team-${row.id}`,
    );
    if (result !== 'sent') throw new ApiFailure('email_not_sent', 502);
    return { nextAt: nextTeamEmailAt(link.staffId, sent, now) };
  }

  /** The link this code opens: of this device, someone's own phone, not over and nobody logged in with it yet. */
  private async waitingLink(deviceId: string, code: string) {
    const card = parseStaffCard(code);
    if (card?.shopId !== this.db.shopId) throw notFound();
    const [row] = await this.db.tx
      .select({
        staffId: staff.id,
        name: staff.name,
        shop: tenants.name,
        until: shopDevices.linkExpiresAt,
      })
      .from(shopDevices)
      .innerJoin(
        staff,
        and(eq(staff.tenantId, shopDevices.tenantId), eq(staff.id, shopDevices.staffId)),
      )
      .innerJoin(tenants, eq(tenants.id, shopDevices.tenantId))
      .where(
        and(
          eq(shopDevices.tenantId, this.db.shopId),
          eq(shopDevices.id, deviceId),
          eq(shopDevices.linkHash, hashOfToken(card.token)),
          eq(shopDevices.kind, 'own'),
          isNull(shopDevices.revokedAt),
          isNull(staff.offAt),
          isNotNull(shopDevices.linkExpiresAt),
          gt(shopDevices.linkExpiresAt, sql`now()`),
        ),
      );
    if (!row?.until) throw new ApiFailure('link_ended', 410);
    return { staffId: row.staffId, name: row.name ?? '', shop: row.shop, until: row.until };
  }

  private async sentLately(): Promise<{ staffId: string; at: string }[]> {
    const rows = await this.db.tx
      .select({ staffId: teamLinkEmails.staffId, at: teamLinkEmails.sentAt })
      .from(teamLinkEmails)
      .where(
        and(
          eq(teamLinkEmails.tenantId, this.db.shopId),
          gt(teamLinkEmails.sentAt, sql`now() - interval '1 day'`),
        ),
      );
    return rows.map((r) => ({ staffId: r.staffId, at: new Date(r.at).toISOString() }));
  }

  private async sentByAll(now: Date): Promise<number> {
    const result = await this.db.tx.execute(
      sql`select private.emails_sent(${emailDay(now)}::date) as sent`,
    );
    return SentByAllSchema.parse(result.rows)[0]?.sent ?? 0;
  }

  private write(
    to: string,
    m: { name: string; shop: string; until: string; url: string },
  ): EmailMessage {
    const w = teamEmailWords;
    const hello = w.hello(callName(m.name, []));
    const line = w.line(m.shop);
    const pin = w.pin(m.shop);
    const small = [w.until(formatManila(m.until, 'datetime')), w.why(m.shop)];
    return {
      to,
      subject: w.subject(m.shop),
      text: [hello, line, `${w.open}: ${m.url}`, pin, ...small].join('\n\n'),
      html: [
        `<p>${escapeHtml(hello)}</p>`,
        `<p>${escapeHtml(line)}</p>`,
        `<p><a href="${escapeHtml(m.url)}">${escapeHtml(w.open)}</a></p>`,
        `<p>${escapeHtml(pin)}</p>`,
        ...small.map((s) => `<p><small>${escapeHtml(s)}</small></p>`),
      ].join(''),
    };
  }
}
