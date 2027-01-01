import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import { Db } from '../../src/db/db.service.js';
import { integrationApp, phone } from './support.js';

// T261: sign-up, the landing page, Plans and Terms read the free trial days from Super Admin › Setup.
describe('the free trial days (T261)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await integrationApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers anyone with the days set in Setup', async () => {
    const db = app.get(Db);
    const admin = <T>(run: () => Promise<T>) =>
      db.run({ userId: null, shopId: null, role: 'admin' }, run);
    const read = await admin(() =>
      db.tx.execute<{ trial_days: number }>(
        sql`select trial_days from public.platform_settings limit 1`,
      ),
    );
    const before = read.rows[0]?.trial_days ?? 14;
    try {
      await admin(() => db.tx.execute(sql`update public.platform_settings set trial_days = 7`));
      const res = await phone(app).get('/signup/offer').set('x-smartapp', '1').expect(200);
      expect(res.body).toEqual({ trialDays: 7 });
    } finally {
      await admin(() =>
        db.tx.execute(sql`update public.platform_settings set trial_days = ${before}`),
      );
    }
  });
});
