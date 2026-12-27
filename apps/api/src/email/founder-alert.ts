import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { manilaDate } from '@smartapp/core';
import { EmailSender } from './email-sender.js';

/** A short email to the founder when a nightly job found something a person must look at, once a day for each. */
@Injectable()
export class FounderAlert {
  private readonly logger = new Logger('FounderAlert');
  private readonly to: string | null;

  constructor(
    @Inject(EmailSender) private readonly sender: EmailSender,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.to = config.get<string>('ADMIN_EMAIL') ?? null;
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
}
