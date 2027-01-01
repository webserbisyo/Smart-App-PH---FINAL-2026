import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  founderEmailWords,
  metaEventId,
  planAmount,
  planBackFrom,
  planCoversFrom,
  planCoversUntil,
  planGraceUntil,
  planMove,
  planPrices,
  planProOpen,
  planStatus,
  PlanSchema,
  manilaDate,
  type Plan,
  type PlanTier,
  type SendBillingNoteInput,
  type SendBillingPhotoInput,
  type SetPlanNextInput,
  type SubmitPlanPaymentInput,
  type TrackEventName,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { CallerUser } from '../auth/caller.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { EmailOutbox } from '../email/email-outbox.service.js';
import { FounderAlert } from '../email/founder-alert.js';
import { MediaService } from '../media/media.service.js';
import { PlanReader, type PlanBookRow } from './plan-reader.js';
import { TrackWriter } from './track-writer.js';

/** The owner's request that sends a payment: Meta's client_ip_address and client_user_agent (T118 Q2). */
export interface OwnerClient {
  ip: string | null;
  ua: string | null;
}

const PersonSchema = z.object({
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
});
const LeadSchema = z.object({
  id: z.string(),
  fbp: z.string().nullable(),
  fbc: z.string().nullable(),
});
const CountSchema = z.object({ n: z.coerce.number() });
const DAY_MS = 86_400_000;

interface PaymentFacts {
  tier: PlanTier;
  amount: number;
  credit: number;
  from: string;
  until: string;
}

/**
 * The owner's Plan (api.md "Settings › Plan", T67, T88, T107, T118). Sending a payment writes, in one
 * transaction, the payment, its chat line, the Activity line and its Meta events: AddPaymentInfo now, and
 * the Purchase (with Subscribe on the first payment) waiting for the founder, carrying the owner's own time,
 * IP address and browser. In help mode nothing about money can be sent (support_locked).
 */
@Injectable()
export class OwnerPlanService {
  private readonly adminEmail: string | null;
  private readonly dashboardUrl: string;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(PlanReader) private readonly reader: PlanReader,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(FounderAlert) private readonly founder: FounderAlert,
    @Inject(TrackWriter) private readonly track: TrackWriter,
    @Inject(EmailOutbox) private readonly email: EmailOutbox,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.adminEmail = config.get<string>('ADMIN_EMAIL') ?? null;
    const url = config.get<string>('DASHBOARD_URL') ?? 'http://localhost:5173';
    this.dashboardUrl = url.endsWith('/') ? url.slice(0, -1) : url;
  }

  async getPlan(): Promise<Plan> {
    return this.planOf(this.db.shopId);
  }

  async submitPayment(
    user: CallerUser,
    client: OwnerClient,
    input: SubmitPlanPaymentInput,
  ): Promise<Plan> {
    if (this.db.helping) throw new ApiFailure('support_locked', 403);
    const shopId = this.db.shopId;
    // Locked: a payment and a change of plan in another tab run one after the other (T225).
    const book = await this.reader.book(shopId, true);
    const setup = await this.reader.setup();
    const proof = await this.media.fileOf(input.proofPath, ['plan_proof']);
    if (!proof) throw new ApiFailure('invalid_input', 400, { proofPath: ['invalid'] });
    const pendingNow = await this.count(sql`status = 'pending'`);
    if (pendingNow > 0) throw new ApiFailure('payment_not_pending', 409);
    const first = (await this.count(sql`status = 'approved'`)) === 0;

    const now = new Date();
    const months = input.months;
    const facts = input.moveAsOf
      ? await this.moveFacts(book, months, setup.sixMonthBonus, input.moveAsOf, now)
      : {
          tier: book.payFor,
          amount: planAmount(months, book.priceMonthly, setup.sixMonthBonus),
          credit: 0,
          from: planCoversFrom(book, now),
          until: planCoversUntil(book.paidUntil, months, now, book.trialEndsAt),
        };
    const amount = facts.amount;
    const paymentId = randomUUID();
    // The id is made here: the API's role may add a payment but the unique keys answer duplicates.
    await this.db.tx.execute(sql`
      insert into public.plan_payments (id, tenant_id, months, amount, method, reference, proof_media_id,
        tier, credit, covers_from, covers_until, created_at)
      values (${paymentId}::uuid, ${shopId}::uuid, ${months}, ${amount}, ${input.method},
        ${input.reference ?? null}, ${proof.id}::uuid, ${facts.tier}, ${facts.credit}, ${facts.from}::date,
        ${facts.until}::date, ${now.toISOString()}::timestamptz)`);
    await this.db.tx.execute(sql`
      insert into public.billing_messages (tenant_id, "from", kind, payment_id)
      values (${shopId}::uuid, 'owner', 'payment', ${paymentId}::uuid)`);

    // Meta (T118 Q1, Q2): the owner's own send is the event's time and place.
    const person = await this.personOf(user, book.city);
    const block = { isDemo: book.isDemo, isTest: book.isTest };
    const at = now.toISOString();
    const pageUrl = `${this.dashboardUrl}/settings/plan`;
    const events: TrackEventName[] = ['AddPaymentInfo', 'Purchase'];
    if (first) events.push('Subscribe');
    for (const name of events) {
      await this.track.write({
        name,
        eventId: metaEventId(name, paymentId),
        via: 'server',
        status: name === 'AddPaymentInfo' ? 'queued' : 'waiting',
        tenantId: shopId,
        planPaymentId: paymentId,
        value: amount,
        person,
        pageUrl,
        eventTime: at,
        actionSource: 'website',
        causedBy: 'owner',
        client,
        block,
      });
    }
    await this.db.tx.execute(sql`
      insert into public.shop_activity (tenant_id, kind, by, amount, events)
      values (${shopId}::uuid, 'payment_sent', 'owner', ${amount}, ${`{${events.join(',')}}`}::text[])`);

    if (this.adminEmail)
      this.email.platformAlert(
        shopId,
        'plan_payment',
        { shop: book.name, amount },
        `plan_payment:${paymentId}`,
        this.adminEmail,
      );
    return this.planOf(shopId);
  }

  /**
   * The bill of a move to Pro, worked out here again from the shop's own payments (T225). The owner's bill may be
   * from yesterday: they opened it before midnight and sent the money it said.
   */
  private async moveFacts(
    book: PlanBookRow,
    months: number,
    bonus: boolean,
    asOf: string,
    now: Date,
  ): Promise<PaymentFacts> {
    if (!this.mayMove(book)) throw new ApiFailure('plan_changed', 409);
    const today = manilaDate(now);
    const at = asOf === today ? now : new Date(now.getTime() - DAY_MS);
    if (manilaDate(at) !== asOf) throw new ApiFailure('plan_changed', 409);
    const bill = planMove(book.plan, await this.reader.paidParts(book.id), bonus, at);
    const choice = bill.choices.find((c) => c.months === months);
    if (!choice) throw new ApiFailure('plan_changed', 409);
    const running = book.paidUntil !== null && book.paidUntil >= asOf;
    return {
      tier: bill.tier,
      amount: choice.amount,
      credit: bill.credit,
      from: running ? asOf : planCoversFrom(book, at),
      until: choice.coversUntil,
    };
  }

  /** Whether the owner may pay for Pro now: a live shop on Starter that Pro is open for. */
  private mayMove(book: PlanBookRow): boolean {
    return book.stage === 'live' && book.tier === 'starter' && planProOpen(book);
  }

  /**
   * After the paid days: back to Starter, or keep Pro (T225). Nothing changes today and nothing is refunded; the
   * owner can change their mind until Starter is paid.
   */
  async setNext(input: SetPlanNextInput): Promise<Plan> {
    const shopId = this.db.shopId;
    const book = await this.reader.book(shopId, true);
    if (book.stage !== 'live' || book.tier !== 'pro') throw new ApiFailure('plan_changed', 409);
    if (await this.reader.waiting(shopId)) throw new ApiFailure('plan_payment_waiting', 409);
    if (input.tier === 'starter' && !book.next) {
      await this.writeNext(shopId, planBackFrom(book, new Date()), 'starter_planned');
    } else if (input.tier === 'pro' && book.next) {
      // Starter is already paid for after that day.
      if (book.paidUntil && book.paidUntil >= book.next.from)
        throw new ApiFailure('plan_changed', 409);
      await this.writeNext(shopId, null, 'kept_pro');
    }
    return this.planOf(shopId);
  }

  private async writeNext(
    shopId: string,
    from: string | null,
    kind: 'starter_planned' | 'kept_pro',
  ): Promise<void> {
    await this.db.tx.execute(sql`
      update public.tenants set next_tier = ${from ? 'starter' : null}, next_tier_from = ${from}::date,
        updated_at = now()
      where id = ${shopId}::uuid`);
    // The note keeps the day, so Super Admin's activity can say when.
    await this.db.tx.execute(sql`
      insert into public.shop_activity (tenant_id, kind, by, note)
      values (${shopId}::uuid, ${kind}, 'owner', ${from})`);
  }

  async sendNote(input: SendBillingNoteInput): Promise<Plan> {
    const shopId = this.db.shopId;
    await this.db.tx.execute(sql`
      insert into public.billing_messages (tenant_id, "from", kind, text)
      values (${shopId}::uuid, 'owner', 'note', ${input.text})`);
    await this.tellFounder(shopId, input.text);
    return this.planOf(shopId);
  }

  async sendPhoto(input: SendBillingPhotoInput): Promise<Plan> {
    const shopId = this.db.shopId;
    const file = await this.media.fileOf(input.photoPath, ['plan_proof']);
    if (!file) throw new ApiFailure('invalid_input', 400, { photoPath: ['invalid'] });
    await this.db.tx.execute(sql`
      insert into public.billing_messages (tenant_id, "from", kind, photo_media_id, reference)
      values (${shopId}::uuid, 'owner', 'photo', ${file.id}::uuid, ${input.reference ?? null})`);
    await this.tellFounder(shopId, null);
    return this.planOf(shopId);
  }

  /**
   * The founder hears about an owner's message at once (T253), one email for a few in a row: none while another
   * one from the last hour still waits for a reply. A sample shop sends none.
   */
  private async tellFounder(shopId: string, text: string | null): Promise<void> {
    const result = await this.db.tx.execute(sql`
      select t.name, t.is_demo,
        (select count(*) from public.billing_messages m
          where m.tenant_id = t.id and m."from" = 'owner' and m.created_at > now() - interval '1 hour'
            and m.created_at > coalesce((select max(f.created_at) from public.billing_messages f
              where f.tenant_id = t.id and f."from" <> 'owner'), '-infinity')) as waiting
      from public.tenants t where t.id = ${shopId}::uuid`);
    const [shop] = z
      .array(z.object({ name: z.string(), is_demo: z.boolean(), waiting: z.coerce.number() }))
      .parse(result.rows);
    // The one just saved counts itself.
    if (!shop || shop.is_demo || shop.waiting > 1 || this.db.helping !== null) return;
    const w = founderEmailWords;
    this.founder.tell(
      {
        subject: w.noteSubject(shop.name),
        line: text === null ? w.photoLine(shop.name) : w.noteLine(shop.name, text),
        path: `/admin/messages/${shopId}`,
      },
      `smartapp-note-${shopId}-${Date.now()}`,
    );
  }

  /** The owner read our lines. Help mode never marks them: the founder is not the owner. */
  async markSeen(): Promise<Plan> {
    const shopId = this.db.shopId;
    if (!this.db.helping) {
      await this.db.tx.execute(sql`
        update public.billing_messages set seen_at = now()
        where tenant_id = ${shopId}::uuid and "from" <> 'owner' and seen_at is null`);
    }
    return this.planOf(shopId);
  }

  async planOf(shopId: string): Promise<Plan> {
    const now = new Date();
    const book = await this.reader.book(shopId);
    const setup = await this.reader.setup();
    const payments = await this.reader.payments(shopId);
    const thread = await this.reader.thread(shopId);
    const pending = payments.find((p) => p.status === 'pending') ?? null;
    // A payment waiting for the founder holds the pause (T140).
    const plan = {
      trialEndsAt: book.trialEndsAt,
      paidUntil: book.paidUntil,
      pendingSentAt: pending?.submittedAt ?? null,
    };
    const end = book.paidUntil ?? (book.trialEndsAt ? manilaDate(book.trialEndsAt) : null);
    return PlanSchema.parse({
      name: book.tier,
      payFor: book.payFor,
      priceMonthly: book.priceMonthly,
      prices: planPrices(book.plan),
      next: book.next,
      proOpen: book.tier !== 'starter' || planProOpen(book),
      move:
        !pending && this.mayMove(book)
          ? planMove(book.plan, payments, setup.sixMonthBonus, now)
          : null,
      sixMonthBonus: setup.sixMonthBonus,
      storageLimitBytes: book.storageLimitBytes,
      // Before go-live the free days have not started, so nothing is due yet: never "paused, unpaid".
      status:
        book.stage === 'setting_up' || book.stage === 'asked' ? 'trial' : planStatus(plan, now),
      trialEndsAt: book.trialEndsAt,
      trialStartedAt: book.liveAt,
      paidUntil: book.paidUntil,
      graceUntil: planGraceUntil(end, plan.pendingSentAt),
      payTo: setup.payTo,
      // The schema keeps the owner's fields only (Super Admin's facts drop off).
      pending,
      history: payments,
      thread,
    });
  }

  private async count(where: ReturnType<typeof sql>): Promise<number> {
    const result = await this.db.tx.execute(sql`
      select count(*) as n from public.plan_payments where tenant_id = ${this.db.shopId}::uuid and ${where}`);
    return CountSchema.array().parse(result.rows)[0]?.n ?? 0;
  }

  /** Who Meta matches: the owner's email, mobile, name and city, our id for them, and their sign-up cookies. */
  private async personOf(user: CallerUser, city: string) {
    const profile = await this.db.tx.execute(
      sql`select full_name, phone from public.profiles where id = ${user.id}::uuid`,
    );
    const p = PersonSchema.array().parse(profile.rows)[0];
    const lead = await this.db.tx.execute(sql`
      select id, fbp, fbc from public.signup_leads where tenant_id = ${this.db.shopId}::uuid
      order by created_at desc limit 1`);
    const l = LeadSchema.array().parse(lead.rows)[0];
    return {
      email: user.email,
      phone: p?.phone ?? null,
      fullName: p?.full_name ?? user.fullName,
      city,
      // The lead's id when there is one, as on Lead (review 12-14 #4).
      externalId: l?.id ?? user.id,
      fbp: l?.fbp ?? null,
      fbc: l?.fbc ?? null,
    };
  }
}
