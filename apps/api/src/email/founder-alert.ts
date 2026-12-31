import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { founderEmailWords, manilaDate } from '@smartapp/core';
import { Db } from '../db/db.service.js';
import { EmailSender } from './email-sender.js';
import { escapeHtml } from './escape-html.js';

/** A short email to the founder when a nightly job found something a person must look at, once a day for each. */
@Injectable()
export class FounderAlert {
  private readonly logger = new Logger('FounderAlert');
  private readonly to: string | null;
  private readonly dashboardUrl: string;

  constructor(
    @Inject(EmailSender) private readonly sender: EmailSender,
    @Inject(Db) private readonly db: Db,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.to = config.get<string>('ADMIN_EMAIL') ?? null;
    this.dashboardUrl = (config.get<string>('DASHBOARD_URL') ?? 'http://localhost:5173').replace(
      /\/+$/,
      '',
    );
  }

  async send(
    job: string,
    words: { subject: (job: string, date: string) => string; line: (count: number) => string },
    count: number,
    now: Date,
  ): Promise<void> {
    if (!this.to) return;
    const date = manilaDate(now);
    const text = words.line(count);
    const result = await this.sender.send(
      { to: this.to, subject: words.subject(job, date), text, html: `<p>${text}</p>` },
      `smartapp-job-${job.toLowerCase().replace(/\W+/g, '-')}-${date}`,
    );
    if (result !== 'sent') this.logger.warn(`Alert not sent: ${result}`);
  }

  /**
   * Something a shop is waiting for the founder to answer (T253): sent once the caller's transaction is saved,
   * and never in its way. `path` opens the right page of Super Admin.
   */
  tell(email: { subject: string; line: string; path: string }, key: string): void {
    const { to } = this;
    if (!to) return;
    const link = `${this.dashboardUrl}${email.path}`;
    this.db.afterCommit(async () => {
      const result = await this.sender.send(
        {
          to,
          subject: email.subject,
          text: `${email.line}\n\n${founderEmailWords.open}: ${link}`,
          html: `<p>${escapeHtml(email.line)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(founderEmailWords.open)}</a></p>`,
        },
        key,
      );
      if (result !== 'sent') this.logger.warn(`Founder email not sent: ${result}`);
    });
  }
}
