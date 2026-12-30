import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  DeviceLinkSchema,
  FirstPinSchema,
  LinkEmailedSchema,
  type PersonInput,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Db } from '../../src/db/db.service.js';
import { EmailSender, RecordingEmailSender } from '../../src/email/email-sender.js';
import { integrationApp, liveShop, putOnPro } from './support.js';

const JEN: PersonInput = {
  name: 'Jen Flores',
  role: 'cashier',
  avatar: { kind: 'initials', theme: 'sky' },
};

describe('team login links by email (T244)', () => {
  let app: NestExpressApplication;
  let db: Db;
  let mail: RecordingEmailSender;

  beforeAll(async () => {
    app = await integrationApp();
    db = app.get(Db);
    const sender = app.get(EmailSender);
    if (!(sender instanceof RecordingEmailSender)) throw new Error('Tests never send real email.');
    mail = sender;
  });
  const sentByAll = (sent: number) =>
    change(sql`
      insert into public.email_sends (day, sent) values ((now() at time zone 'UTC')::date, ${sent})
      on conflict (day) do update set sent = excluded.sent`);
  // Other tests count their emails on the same day.
  beforeEach(() => sentByAll(0));
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await app.close();
  });

  const change = (query: ReturnType<typeof sql>) =>
    db.run({ userId: null, shopId: null, role: 'admin' }, () => db.tx.execute(query));
  const setup = async (name: string) => {
    const shop = await liveShop(app, name);
    await putOnPro(app, shop.shopId);
    const jen = FirstPinSchema.parse(
      (await shop.agent.post('/owner/team').send(JEN).expect(201)).body,
    );
    const link = DeviceLinkSchema.parse(
      (
        await shop.agent
          .post('/owner/team/devices/link')
          .send({ kind: 'own', staffId: jen.person.id })
          .expect(201)
      ).body,
    );
    const send = (email: string, code = link.code) =>
      shop.agent.post(`/owner/team/devices/${link.device.id}/email`).send({ code, email });
    const later = () =>
      change(sql`
        with old as (delete from public.team_link_emails where tenant_id = ${shop.shopId}::uuid returning *)
        insert into public.team_link_emails (tenant_id, staff_id, sent_at)
        select tenant_id, staff_id, sent_at - interval '2 minutes' from old`);
    return { shop, jen, link, send, later };
  };

  it('sends the link and never the PIN, and keeps neither the address nor the link', async () => {
    const { shop, jen, link, send } = await setup('mail-one');
    const before = mail.sent.length;
    const answer = LinkEmailedSchema.parse(
      (await send(' Jen.Flores@Example.com ').expect(200)).body,
    );
    expect(answer.nextAt).not.toBeNull();
    const [email] = mail.sent.slice(before);
    expect(email?.to).toBe('jen.flores@example.com');
    expect(email?.text).toContain(`/join#${link.code}`);
    expect(email?.text).toContain('Hi Jen!');
    expect(`${email?.text}${email?.html}`).not.toContain(jen.pin);
    const kept = await change(sql`
      select to_jsonb(e)::text as row from public.team_link_emails e where tenant_id = ${shop.shopId}::uuid`);
    expect(kept.rows).toHaveLength(1);
    expect(JSON.stringify(kept.rows)).not.toMatch(/example\.com|jen/i);
  });

  it('one a minute, three a day, and says when it was the last', async () => {
    const { send, later } = await setup('mail-day');
    await send('jen@example.com').expect(200);
    expect((await send('jen@example.com').expect(429)).body.code).toBe('email_wait');
    await later();
    await send('jen@example.com').expect(200);
    await later();
    const third = LinkEmailedSchema.parse((await send('jen@example.com').expect(200)).body);
    expect(third.nextAt).toBeNull();
    await later();
    expect((await send('jen@example.com').expect(429)).body.code).toBe('email_limit');
  });

  it('the last thirty of the day stay for login codes', async () => {
    const { send } = await setup('mail-codes');
    await sentByAll(70);
    expect((await send('jen@example.com').expect(429)).body.code).toBe('email_limit');
  });

  it('two taps at once send one', async () => {
    const { send } = await setup('mail-twice');
    const answers = await Promise.all([send('jen@example.com'), send('jen@example.com')]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 429]);
  });

  it('an email that did not go is not counted, and the owner hears it', async () => {
    const { send } = await setup('mail-fails');
    vi.spyOn(mail, 'send').mockResolvedValueOnce('retry');
    expect((await send('jen@example.com').expect(502)).body.code).toBe('email_not_sent');
    await send('jen@example.com').expect(200);
  });

  it('only a link that still works, of this phone, and a real address', async () => {
    const { shop, jen, link, send } = await setup('mail-link');
    await send('jen@').expect(400);
    const wrong = `${link.code.slice(0, -4)}AAAA`;
    expect((await send('jen@example.com', wrong).expect(410)).body.code).toBe('link_ended');
    await shop.agent.post(`/owner/team/${jen.person.id}/off`).expect(200);
    await send('jen@example.com').expect(410);
  });
});
