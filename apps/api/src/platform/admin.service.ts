import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IMAGE_MIME_TYPES,
  PlatformSetupSchema,
  SETUP_QR_PATH,
  SUPPORT_MINUTES,
  SupportSessionSchema,
  UNDO_APPROVAL_MS,
  addDays,
  extendPlan,
  founderEmailWords,
  manilaDate,
  metaEventId,
  planApprovalCovers,
  planManualReminderStage,
  planMove,
  planNextFromAfter,
  planPrice,
  planReminderText,
  PlanTierEnum,
  planWithoutPayment,
  trialEndsFrom,
  type AdminLead,
  type AdminShopDetail,
  type BillingNoteInput,
  type CloseShopInput,
  type ExtendDaysInput,
  type NotYetInput,
  type PlanReminderStage,
  type PlanTier,
  type ConfirmUploadResult,
  type PlatformSetup,
  type PlanPayMethod,
  type RecordPlanPaymentInput,
  type SetupQrConfirmInput,
  type SetupQrUploadInput,
  type UploadResult,
  type ReviewPlanPaymentInput,
  type SetTrackingInput,
  type StartSupportInput,
  type SupportSession,
  type TrackEventName,
  type TrackingSummary,
  type SupportEnd,
  type SupportChangeArea,
  type VoidPlanPaymentInput,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { escapeHtml } from '../email/escape-html.js';
import { EmailOutbox } from '../email/email-outbox.service.js';
import { EmailSender } from '../email/email-sender.js';
import { MediaStorage, type StorageBucket } from '../media/media-storage.js';
import { MAX_UPLOAD_BYTES } from '../media/media.service.js';
import { StorefrontCache } from '../public/pages-cache.service.js';
import { ShopLinkService } from '../shop/shop-link.service.js';
import { AdminReader } from './admin-reader.js';
import { MetaSender } from './meta-sender.js';
import { day, iso } from './plan-columns.js';
import { PlanReader, type PlanBookRow } from './plan-reader.js';
import { TrackWriter, hashedUserData, type TrackPerson } from './track-writer.js';

// The made-up person on Tracking's test event: a reserved test address that never gets mail.
const TEST_EVENT_EMAIL = 'meta-test@example.com';
const TimeSchema = z.union([z.string(), z.date()]);
// The events wait a minute past Undo's 10, so a late Undo never races the sender.
const HOLD_MS = UNDO_APPROVAL_MS + 60_000;

const PaymentRowSchema = z.object({
  id: z.string(),
  status: z.string(),
  months: z.number(),
  amount: z.number(),
  created_at: TimeSchema,
  receipt_no: z.string().nullable(),
  paid_until_before: TimeSchema.nullable(),
  trial_ends_before: TimeSchema.nullable(),
  paid_until_after: TimeSchema.nullable(),
  tier: PlanTierEnum,
  covers_from: TimeSchema.nullable(),
  tier_before: PlanTierEnum.nullable(),
});

// Our receipt number, given when money is approved or recorded (T134, audit S5): SA-2026-0001.
const RECEIPT_NO = sql`'SA-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-'
  || lpad(nextval('public.plan_receipt_no')::text, 4, '0')`;

const FileRowSchema = z.object({ bucket: z.string(), path: z.string() });
const BUCKETS: readonly StorageBucket[] = [
  'menu',
  'look',
  'qr',
  'profile',
  'proofs',
  'plan-proofs',
];

const UndoDetailsSchema = z.object({
  paidUntil: z.string().nullable(),
  trialEndsAt: z.string().nullable(),
  amount: z.number(),
});

/**
 * Super Admin's actions (api.md "Super Admin", T88 to T92, T118). Every write runs as app_admin, leaves an
 * audit_log row, and the plan's Meta events follow the payment: approve queues the owner's waiting Purchase
 * for 10 minutes (Undo approval puts it back), not approved skips it, and money recorded by hand goes as
 * `other`. Demo and test shops never fire.
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger('Admin');
  private readonly founder: string | undefined;
  private readonly dashboardUrl: string;

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(AdminReader) private readonly reader: AdminReader,
    @Inject(PlanReader) private readonly plans: PlanReader,
    @Inject(ShopLinkService) private readonly links: ShopLinkService,
    @Inject(TrackWriter) private readonly track: TrackWriter,
    @Inject(EmailOutbox) private readonly email: EmailOutbox,
    @Inject(MetaSender) private readonly meta: MetaSender,
    @Inject(StorefrontCache) private readonly cache: StorefrontCache,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
    @Inject(EmailSender) private readonly sender: EmailSender,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.founder = config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase() || undefined;
    const url = config.get<string>('DASHBOARD_URL') ?? 'http://localhost:5173';
    this.dashboardUrl = url.endsWith('/') ? url.slice(0, -1) : url;
  }

  // ---------- leads ----------

  async markLeadContacted(leadId: string): Promise<AdminLead> {
    const result = await this.db.tx.execute(sql`
      update public.signup_leads set contacted_at = now() where id = ${leadId}::uuid and tenant_id is null
      returning id`);
    if (result.rows.length === 0) throw notFound();
    await this.audit(null, 'lead.contacted', leadId);
    const lead = (await this.reader.leads()).find((l) => l.id === leadId);
    if (!lead) throw notFound();
    return lead;
  }

  // ---------- going live ----------

  async approveGoLive(shopId: string): Promise<AdminShopDetail> {
    // Locked: a second tap waits, then finds the shop live and is refused (audit F8).
    const book = await this.plans.book(shopId, true);
    if (book.stage !== 'asked' && book.stage !== 'setting_up')
      throw new ApiFailure('invalid_transition', 409);
    const setup = await this.plans.setup();
    const now = new Date();
    // The trial starts now, not at sign-up (T89). An owner who already paid while setting up keeps the free
    // trial like any web app: their paid days start the day after the trial ends (T132, audit S3).
    const trialEnds = trialEndsFrom(now, setup.trialDays);
    const today = manilaDate(now);
    const paidDaysLeft =
      book.paidUntil && book.paidUntil > today
        ? Math.round((Date.parse(book.paidUntil) - Date.parse(today)) / 86_400_000)
        : 0;
    const paidUntil =
      paidDaysLeft > 0 ? addDays(manilaDate(trialEnds), paidDaysLeft) : book.paidUntil;
    // With paid days the shop shows its paid-until day (the trial is inside it), as after any payment.
    const trialEndsAt = paidDaysLeft > 0 ? null : trialEnds;
    await this.db.tx.execute(sql`
      update public.tenants set stage = 'live', live_at = now(), asked_at = coalesce(asked_at, now()),
        trial_ends_at = ${trialEndsAt}::timestamptz, paid_until = ${paidUntil}::date, updated_at = now()
      where id = ${shopId}::uuid`);
    await this.line(shopId, 'system', 'live');
    // StartTrial (T118 Q3): the founder's approval, system_generated, no IP address or browser.
    await this.track.write({
      name: 'StartTrial',
      eventId: metaEventId('StartTrial', shopId),
      via: 'server',
      status: 'queued',
      tenantId: shopId,
      person: await this.ownerPerson(shopId, book.city),
      actionSource: 'system_generated',
      causedBy: 'admin',
      block: { isDemo: book.isDemo, isTest: book.isTest },
    });
    await this.activity(shopId, 'approved', { events: ['StartTrial'] });
    await this.audit(shopId, 'shop.approve', shopId);
    this.email.platformAlert(
      shopId,
      'shop_live',
      { shop: book.name, until: trialEndsAt ? manilaDate(trialEndsAt) : paidUntil },
      `shop_live:${shopId}`,
      'owners',
    );
    await this.db.useShop(shopId);
    await this.cache.shopChanged();
    return this.reader.detail(shopId);
  }

  /**
   * "Not yet" (T134, audit S14): the shop goes back to setting up, and the owner reads what to fix in the
   * Billing chat and by email. They ask to go live again when it is done.
   */
  async notYet(input: NotYetInput): Promise<AdminShopDetail> {
    const book = await this.plans.book(input.shopId, true);
    if (book.stage !== 'asked') throw new ApiFailure('invalid_transition', 409);
    await this.db.tx.execute(sql`
      update public.tenants set stage = 'setting_up', updated_at = now() where id = ${input.shopId}::uuid`);
    await this.line(input.shopId, 'admin', 'not_yet', { text: input.text });
    await this.activity(input.shopId, 'not_yet', { note: input.text });
    await this.audit(input.shopId, 'shop.not_yet', input.shopId);
    this.email.platformAlert(
      input.shopId,
      'go_live_not_yet',
      { shop: book.name, text: input.text },
      `go_live_not_yet:${input.shopId}:${Date.now()}`,
      'owners',
    );
    return this.reader.detail(input.shopId);
  }

  // ---------- plan payments ----------

  async reviewPayment(input: ReviewPlanPaymentInput): Promise<AdminShopDetail> {
    const shopId = input.shopId;
    // The shop first, then the payment: every plan write takes them in this order (audit M4).
    const book = await this.plans.book(shopId, true);
    const payment = await this.payment(shopId, input.paymentId);
    if (payment.status !== 'pending') throw new ApiFailure('payment_not_pending', 409);

    if (input.verdict === 'reject') {
      await this.db.tx.execute(sql`
        update public.plan_payments set status = 'rejected', reject_reason = ${input.reason},
          decided_at = now(), decided_by = ${this.db.userId}::uuid
        where id = ${payment.id}::uuid`);
      await this.line(shopId, 'admin', 'rejected', { paymentId: payment.id, reason: input.reason });
      // Not approved: the waiting Purchase never goes (T118 section 4.2).
      await this.db.tx.execute(sql`
        update public.track_events set status = 'skipped', problem = 'not_approved',
          client_ip = null, client_ua = null
        where plan_payment_id = ${payment.id}::uuid and status = 'waiting'`);
      await this.activity(shopId, 'payment_rejected', {
        amount: payment.amount,
        reason: input.reason,
      });
      await this.audit(shopId, 'payment.reject', payment.id, { reason: input.reason });
      // A payment that held the shop open is gone: its page may pause now (T162, audit M2).
      await this.storefrontChanged(shopId);
      this.email.platformAlert(
        shopId,
        'plan_answer',
        { shop: book.name, verdict: 'rejected', reason: input.reason, amount: payment.amount },
        `plan_answer:${payment.id}`,
        'plan',
      );
      return this.reader.detail(shopId);
    }

    const changed = input.amount !== null && input.amount !== payment.amount;
    if (changed && !input.amountReason)
      throw new ApiFailure('invalid_input', 400, { amountReason: ['required'] });
    const amount = changed && input.amount !== null ? input.amount : payment.amount;
    const note = changed ? input.amountReason : null;
    // Paying for Pro while on Starter is what moves the shop up (T225).
    const moves = payment.tier !== 'starter' && book.tier === 'starter';
    // As of when the owner sent it, so a slow check never adds days (T162, audit M1).
    const { from: coversFrom, until: coversUntil } = planApprovalCovers(
      book,
      moves ? await this.plans.paidParts(shopId) : [],
      {
        months: payment.months,
        sentAt: iso(payment.created_at),
        coversFrom: day(payment.covers_from),
        moves,
      },
      new Date(),
    );
    const receipt = await this.db.tx.execute(sql`
      update public.plan_payments set status = 'approved', amount = ${amount},
        covers_from = ${coversFrom}::date, covers_until = ${coversUntil}::date,
        tier_before = ${moves ? book.tier : null}, decided_at = now(),
        decided_by = ${this.db.userId}::uuid,
        paid_until_before = ${book.paidUntil}::date, trial_ends_before = ${book.trialEndsAt}::timestamptz,
        paid_until_after = ${coversUntil}::date, receipt_no = ${RECEIPT_NO}
      where id = ${payment.id}::uuid
      returning receipt_no`);
    const receiptNo = z
      .array(z.object({ receipt_no: z.string() }))
      .parse(receipt.rows)[0]?.receipt_no;
    await this.paidUntil(book, coversUntil);
    if (moves) await this.setTier(book, payment.tier);
    await this.line(shopId, 'admin', 'approved', { paymentId: payment.id, text: note });
    // The owner's waiting events go after the 10 minutes, with the true amount (T118 Q1, Q4).
    const sendAfter = new Date(Date.now() + HOLD_MS).toISOString();
    const moved = await this.db.tx.execute(sql`
      update public.track_events set status = 'queued', value = ${amount},
        send_after = ${sendAfter}::timestamptz
      where plan_payment_id = ${payment.id}::uuid and status = 'waiting'
      returning name`);
    const events = z
      .array(z.object({ name: z.string() }))
      .parse(moved.rows)
      .map((r) => r.name);
    await this.activity(shopId, 'payment_approved', { amount, note, events });
    if (moves) await this.activity(shopId, 'moved_to_pro', {});
    await this.audit(shopId, 'payment.approve', payment.id, {
      paidUntil: book.paidUntil,
      trialEndsAt: book.trialEndsAt,
      amount: payment.amount,
    });
    this.email.platformAlert(
      shopId,
      'plan_answer',
      { shop: book.name, verdict: 'approved', amount, until: coversUntil, receiptNo },
      `plan_answer:${payment.id}`,
      'plan',
      HOLD_MS,
    );
    await this.storefrontChanged(shopId);
    return this.reader.detail(shopId);
  }

  /**
   * Takes the newest approval back within its 10 minutes (T118 Q4): nothing has reached Meta or the owner.
   * Only this payment's days come off: extra days or another payment given since stay (T134, audit M4).
   */
  async undoApproval(shopId: string, paymentId: string): Promise<AdminShopDetail> {
    const book = await this.plans.book(shopId, true);
    const payment = await this.payment(shopId, paymentId);
    const open = await this.reader.undoOf(shopId);
    if (!open || open.paymentId !== payment.id || payment.status !== 'approved')
      throw new ApiFailure('approval_undo_expired', 409);
    const before = await this.db.tx.execute(sql`
      select details from public.audit_log
      where action = 'payment.approve' and target = ${payment.id} order by at desc limit 1`);
    const parsed = z.array(z.object({ details: UndoDetailsSchema })).parse(before.rows)[0];
    if (!parsed) throw new ApiFailure('approval_undo_expired', 409);
    const prev = parsed.details;
    const next = this.withoutPayment(book, payment) ?? {
      paidUntil: prev.paidUntil,
      trialEndsAt: prev.trialEndsAt,
    };
    const moved = payment.tier_before !== null;
    const days = planApprovalCovers(
      next,
      moved ? (await this.plans.paidParts(shopId)).filter((p) => p.tier !== payment.tier) : [],
      {
        months: payment.months,
        sentAt: iso(payment.created_at),
        coversFrom: day(payment.covers_from),
        moves: moved,
      },
      new Date(),
    );
    await this.db.tx.execute(sql`
      update public.plan_payments set status = 'pending', amount = ${prev.amount},
        covers_until = ${days.until}::date, covers_from = ${days.from}::date, tier_before = null,
        decided_at = null, decided_by = null, receipt_no = null, paid_until_before = null,
        trial_ends_before = null, paid_until_after = null
      where id = ${payment.id}::uuid`);
    await this.takeBack(book, next, payment, payment.tier_before);
    await this.db.tx.execute(sql`
      delete from public.billing_messages
      where tenant_id = ${shopId}::uuid and payment_id = ${payment.id}::uuid and kind = 'approved'`);
    await this.db.tx.execute(sql`
      update public.track_events set status = 'waiting', value = ${prev.amount}
      where plan_payment_id = ${payment.id}::uuid and status = 'queued'`);
    // The held "Payment received" email never goes.
    await this.db.tx.execute(sql`
      delete from public.notification_outbox
      where tenant_id = ${shopId}::uuid and kind = 'plan_answer' and status = 'queued'
        and dedupe_key like ${`plan_answer:${payment.id}:%`}`);
    await this.activity(shopId, 'payment_undone', { amount: prev.amount });
    await this.audit(shopId, 'payment.undo', payment.id);
    await this.storefrontChanged(shopId);
    return this.reader.detail(shopId);
  }

  /**
   * Void (T134, audit S16): an approved payment that should not count, at any time (a mistake, money sent
   * back). Its days come off the plan, events not sent yet never go, and the owner is told why. Events Meta
   * already has stay there (Meta has no take-back for a Purchase).
   */
  async voidPayment(input: VoidPlanPaymentInput): Promise<AdminShopDetail> {
    const shopId = input.shopId;
    const book = await this.plans.book(shopId, true);
    const payment = await this.payment(shopId, input.paymentId);
    if (payment.status !== 'approved') throw new ApiFailure('invalid_transition', 409);
    const next = this.withoutPayment(book, payment);
    // Approved before T134 without its dates: nothing safe to take back automatically.
    if (!next) throw new ApiFailure('invalid_transition', 409);
    // Its unused days already came off a later move to Pro: that payment is voided first (T225).
    const later = await this.db.tx.execute(sql`
      select 1 from public.plan_payments
      where tenant_id = ${shopId}::uuid and status = 'approved' and credit > 0
        and id <> ${payment.id}::uuid
        and created_at > ${iso(payment.created_at)}::timestamptz limit 1`);
    if (later.rows.length > 0) throw new ApiFailure('plan_void_newer', 409);
    await this.db.tx.execute(sql`
      update public.plan_payments set status = 'voided', void_reason = ${input.reason}, voided_at = now(),
        voided_by = ${this.db.userId}::uuid
      where id = ${payment.id}::uuid`);
    // The move goes back too, unless the shop paid for Pro again since.
    const proAgain = await this.db.tx.execute(sql`
      select 1 from public.plan_payments
      where tenant_id = ${shopId}::uuid and status = 'approved' and tier <> 'starter' limit 1`);
    const back = proAgain.rows.length > 0 ? null : payment.tier_before;
    await this.takeBack(book, next, payment, back);
    if (back && book.tier !== back)
      await this.activity(shopId, 'back_to_starter', { reason: 'payment_voided' });
    await this.db.tx.execute(sql`
      update public.track_events set status = 'skipped', problem = 'voided', client_ip = null, client_ua = null
      where plan_payment_id = ${payment.id}::uuid and status in ('waiting', 'queued', 'failed')`);
    // A held "Payment received" email (inside the 10 minutes) never goes.
    await this.db.tx.execute(sql`
      delete from public.notification_outbox
      where tenant_id = ${shopId}::uuid and kind = 'plan_answer' and status = 'queued'
        and dedupe_key like ${`plan_answer:${payment.id}:%`}`);
    await this.line(shopId, 'admin', 'voided', { paymentId: payment.id, text: input.reason });
    await this.activity(shopId, 'payment_voided', { amount: payment.amount, note: input.reason });
    await this.audit(shopId, 'payment.void', payment.id, {
      reason: input.reason,
      paidUntil: book.paidUntil,
      trialEndsAt: book.trialEndsAt,
    });
    const until = next.paidUntil ?? (next.trialEndsAt ? manilaDate(next.trialEndsAt) : null);
    this.email.platformAlert(
      shopId,
      'plan_voided',
      {
        shop: book.name,
        amount: payment.amount,
        until,
        text: input.reason,
        receiptNo: payment.receipt_no,
      },
      `plan_voided:${payment.id}`,
      'plan',
    );
    await this.storefrontChanged(shopId);
    return this.reader.detail(shopId);
  }

  async setTestShop(shopId: string, isTest: boolean): Promise<AdminShopDetail> {
    await this.plans.book(shopId, true);
    const result = await this.db.tx.execute(sql`
      update public.tenants set is_test = ${isTest},
        -- Offline selling is for test and sample shops only (T177): a shop that stops being a test shop
        -- loses it too (the database refuses the switch on a real shop).
        offline_sales = offline_sales and (${isTest} or is_demo),
        updated_at = now()
      where id = ${shopId}::uuid
      returning id`);
    if (result.rows.length === 0) throw notFound();
    // Its events not sent yet never go to Meta (T132, audit S12).
    if (isTest)
      await this.db.tx.execute(sql`
        update public.track_events set status = 'skipped', problem = 'test_shop',
          client_ip = null, client_ua = null
        where tenant_id = ${shopId}::uuid and status in ('waiting', 'queued', 'failed')`);
    await this.audit(shopId, 'shop.test', shopId, { isTest });
    return this.reader.detail(shopId);
  }

  /**
   * The shop's offline selling switch (decision 14A, T177): Super Admin turns it on for the pilot, and only
   * for a test or sample shop (the founder's rule until the live pilot; the database checks it too).
   */
  async setOfflineSales(shopId: string, on: boolean): Promise<AdminShopDetail> {
    const result = await this.db.tx.execute<{ ok: boolean }>(sql`
      update public.tenants set offline_sales = ${on}, updated_at = now()
      where id = ${shopId}::uuid and (not ${on} or is_test or is_demo)
      returning true as ok`);
    if (result.rows.length === 0) {
      const exists = await this.db.tx.execute(
        sql`select 1 from public.tenants where id = ${shopId}::uuid`,
      );
      if (exists.rows.length === 0) throw notFound();
      throw new ApiFailure('not_allowed', 409);
    }
    if (!on)
      // Turning it off turns every phone off too; their sales stay on the phones (Save a copy).
      await this.db.tx.execute(sql`
        update public.offline_devices set revoked_at = now()
        where tenant_id = ${shopId}::uuid and revoked_at is null`);
    await this.audit(shopId, 'shop.offline', shopId, { on });
    return this.reader.detail(shopId);
  }

  /** The shop's link (T263). The database keeps the old one for this shop, so printed QR codes still work. */
  async setLink(shopId: string, slug: string): Promise<AdminShopDetail> {
    await this.plans.book(shopId, true);
    await this.db.useShop(shopId);
    const before = await this.links.changeAsAdmin(slug);
    if (before !== slug) await this.audit(shopId, 'shop.link', shopId, { from: before, to: slug });
    return this.reader.detail(shopId);
  }

  /** Money taken outside the app (T90): approved at once, sent to Meta as `other`, never with an IP address. */
  async recordPayment(input: RecordPlanPaymentInput): Promise<AdminShopDetail> {
    const shopId = input.shopId;
    const book = await this.plans.book(shopId, true);
    // One count, no photo links (T162, audit S7).
    const approved = await this.db.tx.execute(sql`
      select exists (select 1 from public.plan_payments
        where tenant_id = ${shopId}::uuid and status = 'approved') as any`);
    const first = !z.array(z.object({ any: z.boolean() })).parse(approved.rows)[0]?.any;
    const now = new Date();
    const moves = input.move === true;
    if (moves && book.tier !== 'starter') throw new ApiFailure('plan_changed', 409);
    // A move waits for no other money, and other money waits for a move: both count the same unused days (T225).
    if (await this.waitingFor(shopId, moves ? 'any' : 'move', book))
      throw new ApiFailure('plan_payment_waiting', 409);
    const parts = moves ? await this.plans.paidParts(shopId) : [];
    const setup = moves ? await this.plans.setup() : null;
    const move = setup ? planMove(book.plan, parts, setup.sixMonthBonus, now) : null;
    const { from: coversFrom, until: coversUntil } = planApprovalCovers(
      book,
      parts,
      { months: input.months, sentAt: now, coversFrom: null, moves },
      now,
    );
    const tier: PlanTier = move?.tier ?? book.payFor;
    const paymentId = randomUUID();
    const receipt = await this.db.tx.execute(sql`
      insert into public.plan_payments (id, tenant_id, months, amount, method, reference, status,
        covers_from, covers_until, tier, credit, tier_before, recorded_by, decided_at, decided_by,
        paid_until_before, trial_ends_before, paid_until_after, receipt_no)
      values (${paymentId}::uuid, ${shopId}::uuid, ${input.months}, ${input.amount}, ${input.method},
        ${input.reference}, 'approved', ${coversFrom}::date, ${coversUntil}::date, ${tier},
        ${move?.credit ?? 0}, ${moves ? book.tier : null}, ${this.db.userId}::uuid, now(),
        ${this.db.userId}::uuid, ${book.paidUntil}::date, ${book.trialEndsAt}::timestamptz,
        ${coversUntil}::date, ${RECEIPT_NO})
      returning receipt_no`);
    const receiptNo = z
      .array(z.object({ receipt_no: z.string() }))
      .parse(receipt.rows)[0]?.receipt_no;
    await this.paidUntil(book, coversUntil);
    if (moves) await this.setTier(book, tier);
    await this.line(shopId, 'admin', 'approved', { paymentId, text: input.note });
    const person = await this.ownerPerson(shopId, book.city);
    const events: TrackEventName[] = first ? ['Subscribe', 'Purchase'] : ['Purchase'];
    for (const name of events) {
      await this.track.write({
        name,
        eventId: metaEventId(name, paymentId),
        via: 'server',
        status: 'queued',
        tenantId: shopId,
        planPaymentId: paymentId,
        value: input.amount,
        person,
        actionSource: 'other',
        causedBy: 'admin',
        block: { isDemo: book.isDemo, isTest: book.isTest },
      });
    }
    await this.activity(shopId, 'payment_recorded', {
      amount: input.amount,
      note: input.note,
      events,
    });
    if (moves) await this.activity(shopId, 'moved_to_pro', {});
    await this.audit(shopId, 'payment.record', paymentId, { amount: input.amount });
    this.email.platformAlert(
      shopId,
      'plan_answer',
      {
        shop: book.name,
        verdict: 'approved',
        amount: input.amount,
        until: coversUntil,
        receiptNo,
      },
      `plan_answer:${paymentId}`,
      'plan',
    );
    await this.storefrontChanged(shopId);
    return this.reader.detail(shopId);
  }

  async extend(input: ExtendDaysInput): Promise<AdminShopDetail> {
    // Locked: two taps at once each add their days, one after the other (audit F7b).
    const book = await this.plans.book(input.shopId, true);
    if (book.stage !== 'live') throw new ApiFailure('invalid_transition', 409);
    const now = new Date();
    const next = extendPlan(book, input.days, now);
    // A shop closing at the end of its paid days keeps the extra days, then closes (audit S4).
    await this.db.tx.execute(sql`
      update public.tenants set trial_ends_at = ${next.trialEndsAt}::timestamptz,
        paid_until = ${next.paidUntil}::date,
        closes_on = case when closes_on is null then null
          else coalesce(${next.paidUntil}::date, (${next.trialEndsAt}::timestamptz at time zone 'Asia/Manila')::date)
        end,
        next_tier_from = ${planNextFromAfter(book.plan, next, 'extra', now)}::date,
        updated_at = now()
      where id = ${input.shopId}::uuid`);
    await this.line(input.shopId, 'admin', 'extra_days', { days: input.days });
    await this.activity(input.shopId, 'extra_days', { days: input.days, note: input.reason });
    await this.audit(input.shopId, 'plan.extra_days', input.shopId, {
      days: input.days,
      reason: input.reason,
    });
    await this.storefrontChanged(input.shopId);
    return this.reader.detail(input.shopId);
  }

  /**
   * Moves a shop to Pro or back to Starter now, without a payment (T225): for a pilot shop, or a shop that paid
   * further ahead than a move can use. Its paid days stay as they are.
   */
  async setPlan(shopId: string, tier: 'starter' | 'pro'): Promise<AdminShopDetail> {
    const book = await this.plans.book(shopId, true);
    if (book.stage === 'closed') throw new ApiFailure('invalid_transition', 409);
    if (await this.plans.waiting(shopId)) throw new ApiFailure('plan_payment_waiting', 409);
    // Pro for a shop that planned to leave calls the plan off.
    if (book.tier !== tier || (tier === 'pro' && book.next)) {
      await this.setTier(book, tier);
      await this.activity(
        shopId,
        tier === 'starter' ? 'back_to_starter' : book.next ? 'kept_pro' : 'moved_to_pro',
        {},
      );
      await this.audit(shopId, 'shop.plan', shopId, { from: book.tier, to: tier });
    }
    return this.reader.detail(shopId);
  }

  /** The nightly tidy-up of one planned move whose day came (T225). The plan already counted from that day. */
  async applyNext(shopId: string, now: Date): Promise<void> {
    const moved = await this.db.tx.execute(sql`
      update public.tenants set plan_tier = next_tier, next_tier = null, next_tier_from = null,
        updated_at = now()
      where id = ${shopId}::uuid and next_tier_from <= ${manilaDate(now)}::date
      returning id`);
    if (moved.rows.length === 0) return;
    await this.activity(shopId, 'back_to_starter', {}, 'system');
    await this.audit(shopId, 'shop.plan_auto', shopId, { to: 'starter' });
  }

  /** A reminder by hand: the same email the daily job sends, for where the plan stands today. */
  async remind(shopId: string): Promise<AdminShopDetail> {
    const book = await this.plans.book(shopId, true);
    if (book.stage !== 'live') throw new ApiFailure('invalid_transition', 409);
    await this.sendReminder(
      shopId,
      planManualReminderStage(book, new Date()),
      'admin',
      `reminder:manual:${Date.now()}`,
    );
    await this.audit(shopId, 'plan.reminder', shopId);
    return this.reader.detail(shopId);
  }

  /** Shared with the daily job: the email, a Billing line, an Activity line and reminded_at. */
  async sendReminder(
    shopId: string,
    stage: PlanReminderStage,
    by: 'admin' | 'system',
    key: string,
  ): Promise<void> {
    const book = await this.plans.book(shopId);
    const end = book.paidUntil ?? (book.trialEndsAt ? manilaDate(book.trialEndsAt) : null);
    await this.db.tx.execute(
      sql`update public.tenants set reminded_at = now() where id = ${shopId}::uuid`,
    );
    // The stage rides in the line's text, so the chat says what the email said (T162, audit M3).
    await this.line(shopId, by === 'admin' ? 'admin' : 'system', 'reminder', {
      text: planReminderText(stage, end),
    });
    await this.activity(shopId, 'reminder', { reason: planReminderText(stage, end) }, by);
    this.email.platformAlert(
      shopId,
      'plan_reminder',
      { shop: book.name, stage, until: end, amount: book.priceMonthly },
      key,
      'owners',
    );
  }

  async note(input: BillingNoteInput): Promise<AdminShopDetail> {
    await this.plans.book(input.shopId);
    await this.line(input.shopId, 'admin', 'note', { text: input.text });
    await this.audit(input.shopId, 'billing.note', input.shopId);
    return this.reader.detail(input.shopId);
  }

  // ---------- closing ----------

  async close(input: CloseShopInput): Promise<AdminShopDetail> {
    const book = await this.plans.book(input.shopId, true);
    if (book.stage === 'closed') throw new ApiFailure('invalid_transition', 409);
    const today = manilaDate(new Date());
    if (input.when === 'period_end' && book.paidUntil && book.paidUntil >= today) {
      await this.db.tx.execute(sql`
        update public.tenants set closes_on = ${book.paidUntil}::date, close_reason = ${input.reason},
          updated_at = now()
        where id = ${input.shopId}::uuid`);
    } else {
      await this.db.tx.execute(sql`
        update public.tenants set stage = 'closed', closed_at = now(), closes_on = null,
          close_reason = ${input.reason}, updated_at = now()
        where id = ${input.shopId}::uuid`);
    }
    await this.activity(input.shopId, 'closed', { reason: input.reason, note: input.note });
    await this.audit(input.shopId, 'shop.close', input.shopId, {
      reason: input.reason,
      when: input.when,
    });
    await this.db.useShop(input.shopId);
    await this.cache.shopChanged();
    return this.reader.detail(input.shopId);
  }

  /**
   * Reopen a closed shop, or call off a planned close ("Cancel closing", audit S4). Any other shop is
   * refused, so an asked shop keeps its request (audit S8).
   */
  async reopen(shopId: string): Promise<AdminShopDetail> {
    const book = await this.plans.book(shopId, true);
    if (book.stage !== 'closed') {
      if (book.closesOn === null) throw new ApiFailure('invalid_transition', 409);
      await this.db.tx.execute(sql`
        update public.tenants set closes_on = null, close_reason = null, updated_at = now()
        where id = ${shopId}::uuid`);
      await this.activity(shopId, 'close_cancelled', {});
      await this.audit(shopId, 'shop.close_cancel', shopId);
      return this.reader.detail(shopId);
    }
    await this.db.tx.execute(sql`
      update public.tenants set stage = case when live_at is not null then 'live' else 'setting_up' end,
        closed_at = null, closes_on = null, close_reason = null, updated_at = now()
      where id = ${shopId}::uuid`);
    await this.activity(shopId, 'reopened', {});
    await this.audit(shopId, 'shop.reopen', shopId);
    await this.db.useShop(shopId);
    await this.cache.shopChanged();
    return this.reader.detail(shopId);
  }

  /**
   * Delete forever (T88; option A of the final audit, T134 M2): only a closed real shop, and only when the
   * founder types its name. The money it paid stays in Payments and the totals with the shop's name; its
   * other payments, leads, files and everything in the shop go. Its link and the ones before it are kept so nobody else takes them,
   * and the owner's login goes when it has no other shop and no customer card anywhere.
   * A test shop leaves nothing behind (its payments were never real money) and frees its link.
   */
  async remove(shopId: string, confirmName: string): Promise<{ ok: true }> {
    const book = await this.plans.book(shopId, true);
    if (book.stage !== 'closed' || book.isDemo) throw new ApiFailure('invalid_transition', 409);
    if (confirmName.trim().toLowerCase() !== book.name.toLowerCase())
      throw new ApiFailure('name_mismatch', 400, { confirmName: ['mismatch'] });
    const keep = book.isTest ? sql`false` : sql`p.status in ('approved', 'voided')`;
    // The payments that go take their Meta rows with them (none of them was ever sent as money).
    await this.db.tx.execute(sql`
      delete from public.track_events e using public.plan_payments p
      where e.plan_payment_id = p.id and p.tenant_id = ${shopId}::uuid and not (${keep})`);
    await this.db.tx.execute(sql`
      delete from public.plan_payments p where p.tenant_id = ${shopId}::uuid and not (${keep})`);
    await this.db.tx.execute(sql`
      update public.plan_payments set shop_name = ${book.name}, proof_media_id = null
      where tenant_id = ${shopId}::uuid`);
    // Its lead would turn back into an open lead (on delete set null).
    await this.db.tx.execute(
      sql`delete from public.signup_leads where tenant_id = ${shopId}::uuid`,
    );
    if (!book.isTest)
      await this.db.tx.execute(sql`
        insert into public.reserved_slugs (slug)
        select ${book.slug}::text
        union select slug from public.tenant_old_slugs where tenant_id = ${shopId}::uuid
        on conflict (slug) do nothing`);
    const files = FileRowSchema.array().parse(
      (
        await this.db.tx.execute(sql`
          select bucket, path from public.media_files where tenant_id = ${shopId}::uuid`)
      ).rows,
    );
    // Owners with no other shop and no customer card anywhere; never the founder's own login.
    const owners = z
      .array(z.object({ user_id: z.string() }))
      .parse(
        (
          await this.db.tx.execute(sql`
            select tm.user_id from public.tenant_members tm
            where tm.tenant_id = ${shopId}::uuid and tm.user_id <> ${this.db.userId}::uuid
              and not exists (select 1 from public.tenant_members o
                where o.user_id = tm.user_id and o.tenant_id <> ${shopId}::uuid)
              and not exists (select 1 from public.members m where m.user_id = tm.user_id)`)
        ).rows,
      )
      .map((r) => r.user_id);
    await this.audit(null, 'shop.delete', shopId, {
      slug: book.slug,
      name: book.name,
      files: files.length,
      logins: owners.length,
    });
    await this.db.tx.execute(sql`delete from public.tenants where id = ${shopId}::uuid`);
    this.db.afterCommit(async () => {
      for (const bucket of BUCKETS) {
        const paths = files.filter((f) => f.bucket === bucket).map((f) => f.path);
        for (let i = 0; i < paths.length; i += 100)
          await this.storage
            .remove(bucket, paths.slice(i, i + 100))
            .catch((err: unknown) => this.logger.warn(`Files not removed: ${String(err)}`));
      }
      for (const id of owners)
        await this.auth
          .deleteAccount(id)
          .catch((err: unknown) => this.logger.warn(`Owner login not removed: ${String(err)}`));
    });
    return { ok: true };
  }

  /** The new shop's Activity line and audit row (the shop itself is made through sign-up's own steps). */
  async markCreatedByAdmin(shopId: string): Promise<AdminShopDetail> {
    await this.activity(shopId, 'created_by_admin', {});
    await this.audit(shopId, 'shop.create', shopId);
    return this.reader.detail(shopId);
  }

  // ---------- help mode (T91, D8) ----------

  async startSupport(input: StartSupportInput): Promise<SupportSession> {
    const book = await this.plans.book(input.shopId);
    if (book.stage === 'closed') throw notFound();
    // One open session per founder: a new one ends the old, with its own end row in the log.
    const ended = await this.db.tx.execute(sql`
      update public.support_sessions set ended_at = now()
      where admin_user_id = ${this.db.userId}::uuid and ended_at is null
      returning id, tenant_id`);
    for (const row of z
      .array(z.object({ id: z.string(), tenant_id: z.string() }))
      .parse(ended.rows))
      await this.audit(row.tenant_id, 'support.end', row.id, { movedTo: input.shopId }, row.id);
    const id = randomUUID();
    const result = await this.db.tx.execute(sql`
      insert into public.support_sessions (id, tenant_id, admin_user_id, reason, ends_at)
      values (${id}::uuid, ${input.shopId}::uuid, ${this.db.userId}::uuid, ${input.reason},
        now() + make_interval(mins => ${SUPPORT_MINUTES}))
      returning started_at, ends_at`);
    const row = z
      .array(z.object({ started_at: TimeSchema, ends_at: TimeSchema }))
      .parse(result.rows)[0];
    if (!row) throw new ApiFailure('unknown', 500);
    await this.line(input.shopId, 'system', 'support');
    await this.activity(input.shopId, 'support', {
      minutes: SUPPORT_MINUTES,
      reason: input.reason,
    });
    await this.audit(input.shopId, 'support.start', id, { reason: input.reason }, id);
    this.email.platformAlert(
      input.shopId,
      'help_started',
      { shop: book.name, minutes: SUPPORT_MINUTES },
      `help_started:${id}`,
      'owners',
    );
    return SupportSessionSchema.parse({
      id,
      shopId: input.shopId,
      slug: book.slug,
      shopName: book.name,
      reason: input.reason,
      startedAt: iso(row.started_at),
      endsAt: iso(row.ends_at),
    });
  }

  async endSupport(): Promise<SupportEnd> {
    const result = await this.db.tx.execute(sql`
      update public.support_sessions set ended_at = now()
      where admin_user_id = ${this.db.userId}::uuid and ended_at is null
      returning id, tenant_id, reason, started_at, ended_at`);
    let changes = 0;
    for (const row of z
      .array(
        z.object({
          id: z.string(),
          tenant_id: z.string(),
          reason: z.string(),
          started_at: TimeSchema,
          ended_at: TimeSchema,
        }),
      )
      .parse(result.rows)) {
      // The exit summary (Help mode A): every write while helping left an audit row with this session.
      const written = await this.db.tx.execute(sql`
        select target from public.audit_log
        where support_session_id = ${row.id}::uuid and action not like 'support.%'`);
      const targets = z
        .array(z.object({ target: z.string().nullable() }))
        .parse(written.rows)
        .map((w) => w.target ?? '')
        .filter((t) => !NOT_A_CHANGE.test(t));
      changes += targets.length;
      // The Activity tab's end line (Part E): how long, and which parts of the shop changed.
      const areas = [...new Set(targets.map(supportArea).filter((a) => a !== null))];
      const minutes = Math.max(
        1,
        Math.ceil((new Date(row.ended_at).getTime() - new Date(row.started_at).getTime()) / 60_000),
      );
      await this.activity(row.tenant_id, 'support', {
        minutes,
        reason: row.reason,
        note: areas.join(','),
      });
      await this.audit(row.tenant_id, 'support.end', row.id, { changes }, row.id);
    }
    return { ok: true, changes };
  }

  // ---------- tracking ----------

  async setTracking(input: SetTrackingInput): Promise<TrackingSummary> {
    await this.db.tx.execute(sql`
      update public.platform_settings set tracking_sending = ${input.sending},
        tracking_test_mode = ${input.testMode}, updated_at = now()`);
    await this.audit(null, 'tracking.set', null, input);
    return this.reader.tracking();
  }

  /** Failed events still inside Meta's window go back in the queue (after the token is replaced). */
  async retryTracking(): Promise<TrackingSummary> {
    await this.db.tx.execute(sql`
      update public.track_events set status = 'queued', problem = null, attempts = 0, send_after = now()
      where status = 'failed'`);
    await this.audit(null, 'tracking.retry', null);
    this.db.afterCommit(async () => {
      await this.meta.sendDue();
    });
    return this.reader.tracking();
  }

  /**
   * One PageView marked as a test, for Events Manager's Test events tab. Meta refuses an event with no
   * customer details, so it carries a made-up test person (review 12-14 #3), hashed like any other.
   */
  async sendTestEvent(): Promise<TrackingSummary> {
    const id = randomUUID();
    const person = JSON.stringify(
      hashedUserData({ email: TEST_EVENT_EMAIL, externalId: `test-${id}` }),
    );
    await this.db.tx.execute(sql`
      insert into public.track_events (event_id, name, via, status, test, action_source, caused_by,
        user_data)
      values (${metaEventId('PageView', `test-${id}`)}, 'PageView', 'server', 'queued', true,
        'system_generated', 'admin', ${person}::jsonb)`);
    await this.audit(null, 'tracking.test', null);
    this.db.afterCommit(async () => {
      await this.meta.sendDue();
    });
    return this.reader.tracking();
  }

  // ---------- setup ----------

  /**
   * Setup (T92). The log keeps the values before and after (audit S10); a change to where owners send money
   * also emails the founder, so a stolen login cannot quietly send shops' money elsewhere.
   */
  // ---------- Setup QR (T156) ----------

  /** Step 1: a place for the founder's GCash or Maya QR in the public qr bucket (works for 2 hours). */
  async createSetupQrUpload(input: SetupQrUploadInput): Promise<UploadResult> {
    if (input.bytes !== undefined && input.bytes > MAX_UPLOAD_BYTES) {
      throw new ApiFailure('file_too_large', 400);
    }
    const path = `platform/qr/${input.method}-${randomUUID()}`;
    const uploadUrl = await this.storage.signedUpload('qr', path);
    return { id: path, uploadUrl, path };
  }

  /** Step 2: checks the file that arrived (a picture, at most 5 MB) and gives its public address. */
  async confirmSetupQr(input: SetupQrConfirmInput): Promise<ConfirmUploadResult> {
    const stored = await this.storage.stat('qr', input.path);
    if (!stored) throw notFound();
    if (!IMAGE_MIME_TYPES.some((type) => type === stored.mime)) {
      await this.storage.remove('qr', [input.path]);
      throw new ApiFailure('file_not_image', 400);
    }
    if (stored.bytes > MAX_UPLOAD_BYTES) {
      await this.storage.remove('qr', [input.path]);
      throw new ApiFailure('file_too_large', 400);
    }
    return { ref: this.storage.publicUrl('qr', input.path), bytes: stored.bytes };
  }

  /**
   * The stored path of a Setup QR from what the browser sends back: the public address Setup showed, or
   * null. Anything else (another bucket, another wallet's QR, a made-up address) is a field error.
   */
  private setupQrPath(ref: string | null, method: PlanPayMethod): string | null {
    if (ref === null) return null;
    const prefix = this.storage.publicPrefix('qr');
    const path = ref.startsWith(prefix) ? ref.slice(prefix.length) : null;
    if (!path || !SETUP_QR_PATH.test(path) || !path.startsWith(`platform/qr/${method}-`)) {
      throw new ApiFailure('invalid_input', 400, { [`${method}Qr`]: ['invalid'] });
    }
    return path;
  }

  async saveSetup(input: PlatformSetup): Promise<PlatformSetup> {
    const before = await this.plans.setup();
    const gcashQr = this.setupQrPath(input.payTo.gcashQr, 'gcash');
    const mayaQr = this.setupQrPath(input.payTo.mayaQr, 'maya');
    await this.db.tx.execute(sql`
      update public.platform_settings set price_monthly = ${input.priceMonthly},
        trial_days = ${input.trialDays}, six_month_bonus = ${input.sixMonthBonus},
        pay_to_name = ${input.payTo.accountName}, pay_to_gcash = ${input.payTo.gcash},
        pay_to_maya = ${input.payTo.maya}, pay_to_gcash_qr = ${gcashQr}, pay_to_maya_qr = ${mayaQr},
        messenger_url = ${input.messengerUrl}, updated_at = now()`);
    // A replaced or removed QR file goes once the save is kept.
    const oldQrs = [
      [before.payTo.gcashQr, input.payTo.gcashQr, 'gcash'],
      [before.payTo.mayaQr, input.payTo.mayaQr, 'maya'],
    ] as const;
    const gone = oldQrs
      .filter(([was, now]) => was !== null && was !== now)
      .map(([was, , method]) => {
        try {
          return this.setupQrPath(was, method);
        } catch {
          return null;
        }
      })
      .filter((p): p is string => p !== null);
    if (gone.length > 0) {
      this.db.afterCommit(async () => {
        await this.storage
          .remove('qr', gone)
          .catch((err: unknown) => this.logger.warn(`Old Setup QR not removed: ${String(err)}`));
      });
    }
    const changed = Object.fromEntries(
      (
        [
          ['priceMonthly', before.priceMonthly, input.priceMonthly],
          ['trialDays', before.trialDays, input.trialDays],
          ['sixMonthBonus', before.sixMonthBonus, input.sixMonthBonus],
          ['payToName', before.payTo.accountName, input.payTo.accountName],
          ['payToGcash', before.payTo.gcash, input.payTo.gcash],
          ['payToMaya', before.payTo.maya, input.payTo.maya],
          ['payToGcashQr', before.payTo.gcashQr, input.payTo.gcashQr],
          ['payToMayaQr', before.payTo.mayaQr, input.payTo.mayaQr],
          ['messengerUrl', before.messengerUrl, input.messengerUrl],
        ] as const
      )
        .filter(([, a, b]) => a !== b)
        .map(([key, a, b]) => [key, { before: a, after: b }]),
    );
    await this.audit(null, 'setup.save', null, changed);
    // A new QR counts as a change too (T156): a swapped QR sends owners' money elsewhere, like a number.
    const qrNote = (qr: string | null, was: string | null) =>
      qr === null
        ? ''
        : qr === was
          ? ` (${founderEmailWords.withQr})`
          : ` (${founderEmailWords.newQr})`;
    const payTo = (p: PlatformSetup['payTo'], was: PlatformSetup['payTo']) =>
      `${p.accountName}, GCash ${p.gcash || '-'}${qrNote(p.gcashQr, was.gcashQr)}, Maya ${p.maya || '-'}${qrNote(p.mayaQr, was.mayaQr)}`;
    if (payTo(before.payTo, before.payTo) !== payTo(input.payTo, before.payTo) && this.founder) {
      const to = this.founder;
      const w = founderEmailWords;
      const line = w.payToLine(payTo(before.payTo, before.payTo), payTo(input.payTo, before.payTo));
      const link = `${this.dashboardUrl}/admin/setup`;
      this.db.afterCommit(async () => {
        const result = await this.sender.send(
          {
            to,
            subject: w.payToSubject,
            text: `${line}\n\n${w.openSetup}: ${link}`,
            html: `<p>${escapeHtml(line)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(w.openSetup)}</a></p>`,
          },
          `smartapp-payto-${Date.now()}`,
        );
        if (result !== 'sent') this.logger.warn(`Pay-to alert not sent: ${result}`);
      });
    }
    return PlatformSetupSchema.parse(await this.plans.setup());
  }

  // ---------- helpers ----------

  /**
   * A plan change can pause or unpause the shop's page (T118 Q11), so the storefront's cached page is read
   * again (audit F-34).
   */
  private async storefrontChanged(shopId: string): Promise<void> {
    await this.db.useShop(shopId);
    await this.cache.shopChanged();
  }

  /** Reads one payment and locks its row until this request ends, so two taps on Approve or Reject at once
   * run one after the other: the second sees the first's answer (T132, audit S1). */
  private async payment(shopId: string, paymentId: string) {
    const result = await this.db.tx.execute(sql`
      select id, status, months, amount, created_at, receipt_no, paid_until_before, trial_ends_before,
        paid_until_after, tier, covers_from, tier_before
      from public.plan_payments
      where id = ${paymentId}::uuid and tenant_id = ${shopId}::uuid
      for update`);
    const row = PaymentRowSchema.array().parse(result.rows)[0];
    if (!row) throw notFound();
    return row;
  }

  /**
   * A payment moves the paid-until day. It also calls off a planned close: the owner paid to keep the shop
   * (audit S4); the Activity tab says so.
   */
  private async paidUntil(book: PlanBookRow, coversUntil: string): Promise<void> {
    await this.db.tx.execute(sql`
      update public.tenants set paid_until = ${coversUntil}::date, trial_ends_at = null, closes_on = null,
        close_reason = case when stage = 'closed' then close_reason else null end, updated_at = now()
      where id = ${book.id}::uuid`);
    if (book.closesOn !== null && book.stage !== 'closed')
      await this.activity(book.id, 'close_cancelled', {}, 'system');
  }

  /** Puts a shop on a plan now. Its first Pro day fixes the Pro price it keeps; a planned move is over. */
  private async setTier(book: PlanBookRow, tier: PlanTier): Promise<void> {
    const proPrice = tier === 'pro' ? planPrice(book.plan, 'pro') : book.plan.proPriceMonthly;
    await this.db.tx.execute(sql`
      update public.tenants set plan_tier = ${tier}, pro_price_monthly = ${proPrice}, next_tier = null,
        next_tier_from = null, updated_at = now()
      where id = ${book.id}::uuid`);
  }

  /** Undo and Void: the dates without the payment, the plan before it (null keeps the plan), and a planned move. */
  private async takeBack(
    book: PlanBookRow,
    dates: { paidUntil: string | null; trialEndsAt: string | null },
    payment: { tier: PlanTier },
    tier: PlanTier | null,
  ): Promise<void> {
    await this.db.tx.execute(sql`
      update public.tenants set paid_until = ${dates.paidUntil}::date,
        trial_ends_at = ${dates.trialEndsAt}::timestamptz,
        next_tier_from = ${planNextFromAfter(book.plan, dates, payment.tier === 'starter' ? 'starter' : 'pro', new Date())}::date,
        updated_at = now()
      where id = ${book.id}::uuid`);
    if (tier) await this.setTier(book, tier);
  }

  /** True when a payment is waiting: any, or one that moves the plan. */
  private async waitingFor(
    shopId: string,
    what: 'any' | 'move',
    book: PlanBookRow,
  ): Promise<boolean> {
    const result = await this.db.tx.execute(sql`
      select tier from public.plan_payments
      where tenant_id = ${shopId}::uuid and status = 'pending' limit 1`);
    const row = z.array(z.object({ tier: PlanTierEnum })).parse(result.rows)[0];
    if (!row) return false;
    return what === 'any' || (row.tier !== 'starter' && book.tier === 'starter');
  }

  /** The plan without this payment's days, or null for an approval made before T134 (no dates kept). */
  private withoutPayment(
    book: PlanBookRow,
    payment: z.infer<typeof PaymentRowSchema>,
  ): { paidUntil: string | null; trialEndsAt: string | null } | null {
    const after = day(payment.paid_until_after);
    if (!after) return null;
    return planWithoutPayment(book, {
      paidUntilBefore: day(payment.paid_until_before),
      trialEndsBefore: iso(payment.trial_ends_before),
      paidUntilAfter: after,
    });
  }

  private async line(
    shopId: string,
    from: 'admin' | 'system',
    kind: string,
    extra: {
      paymentId?: string;
      text?: string | null;
      reason?: string;
      days?: number;
    } = {},
  ): Promise<void> {
    await this.db.tx.execute(sql`
      insert into public.billing_messages (tenant_id, "from", kind, payment_id, text, reason, days)
      values (${shopId}::uuid, ${from}, ${kind}, ${extra.paymentId ?? null}::uuid, ${extra.text ?? null},
        ${extra.reason ?? null}, ${extra.days ?? null})`);
  }

  private async activity(
    shopId: string,
    kind: string,
    extra: {
      amount?: number;
      days?: number;
      minutes?: number;
      reason?: string;
      note?: string | null;
      events?: readonly string[];
    },
    by: 'admin' | 'system' = 'admin',
  ): Promise<void> {
    await this.db.tx.execute(sql`
      insert into public.shop_activity (tenant_id, kind, by, amount, days, minutes, reason, note, events)
      values (${shopId}::uuid, ${kind}, ${by}, ${extra.amount ?? null}, ${extra.days ?? null},
        ${extra.minutes ?? null}, ${extra.reason ?? null}, ${extra.note ?? null},
        ${`{${(extra.events ?? []).join(',')}}`}::text[])`);
  }

  async audit(
    shopId: string | null,
    action: string,
    target: string | null,
    details: Record<string, unknown> = {},
    supportSessionId: string | null = null,
  ): Promise<void> {
    await this.db.tx.execute(sql`
      insert into public.audit_log (actor_user_id, tenant_id, support_session_id, action, target, details)
      values (${this.db.scope.userId}::uuid, ${shopId}::uuid, ${supportSessionId}::uuid, ${action}, ${target},
        ${JSON.stringify(details)}::jsonb)`);
  }

  /** Who Meta matches for the shop's owner (their email, mobile, name, city and our id for them). */
  private async ownerPerson(shopId: string, city: string): Promise<TrackPerson> {
    const result = await this.db.tx.execute(sql`
      select tm.user_id, p.full_name, coalesce(p.phone, l.phone) as phone, l.id as lead_id, l.fbp, l.fbc,
        l.email
      from public.tenant_members tm
      left join public.profiles p on p.id = tm.user_id
      left join lateral (select sl.id, sl.phone, sl.fbp, sl.fbc, sl.email from public.signup_leads sl
        where sl.tenant_id = tm.tenant_id order by sl.created_at desc limit 1) l on true
      where tm.tenant_id = ${shopId}::uuid and tm.role = 'owner' order by tm.created_at limit 1`);
    const row = z
      .array(
        z.object({
          user_id: z.string(),
          full_name: z.string().nullable(),
          phone: z.string().nullable(),
          lead_id: z.string().nullable(),
          fbp: z.string().nullable(),
          fbc: z.string().nullable(),
          email: z.string().nullable(),
        }),
      )
      .parse(result.rows)[0];
    if (!row) return { city };
    const email = row.email ?? (await this.auth.getUserEmail(row.user_id));
    return {
      email,
      phone: row.phone,
      fullName: row.full_name,
      city,
      // The lead's id when there is one, as on Lead (review 12-14 #4).
      externalId: row.lead_id ?? row.user_id,
      fbp: row.fbp,
      fbc: row.fbc,
    };
  }
}

// Help-mode writes that change nothing the owner keeps: a preview link, a price check, a read mark.
const NOT_A_CHANGE =
  /(preview-token|orders\/quote|orders\/schedule|\/seen$|stamp-card\/preview|news\/test|push\/news\/check|files\/download|news\/opened|uploads)/;

/** The part of the shop a help-mode write touched, from its route (`/owner/items/:id` is the menu). */
function supportArea(target: string): SupportChangeArea | null {
  const path = target.replace(/^\/?(owner\/|s\/:slug\/)?/, '');
  const first = path.split('/')[0] ?? '';
  switch (first) {
    case 'categories':
    case 'items':
    case 'option-groups':
    case 'variants':
    case 'variant-templates':
    case 'sort':
      return 'menu';
    case 'storefront':
      return 'page';
    case 'orders':
    case 'payments':
    case 'chats':
    case 'booking-rules':
    case 'pause':
      return 'orders';
    case 'stamp-card':
    case 'members':
    case 'claims':
      return 'members';
    case 'news':
    case 'push':
    case 'push-settings':
      return 'news';
    case 'settings':
    case 'hours':
    case 'profile':
    case 'notifications':
    case 'account':
      return 'settings';
    case 'plan':
      return 'plan';
    case 'exports':
    case 'storage':
      return 'files';
    default:
      return null;
  }
}
