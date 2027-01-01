import { Inject, Injectable } from '@nestjs/common';
import {
  BillingMessageSchema,
  PlanMonthsSchema,
  planNext,
  PlanPaymentSchema,
  planRenewal,
  PlanTierEnum,
  planTierOn,
  PlatformSetupSchema,
  type BillingMessage,
  type PaidPart,
  type PlanBook,
  type PlanNext,
  type PlanPayment,
  type PlanTier,
  type PlatformSetup,
} from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { MediaStorage } from '../media/media-storage.js';
import { day, iso, PLAN_COLUMNS, planBookOf } from './plan-columns.js';

// A receipt photo's link lives 10 minutes: long enough to look, short enough not to travel.
const PHOTO_LINK_SECONDS = 600;

const TimeSchema = z.union([z.string(), z.date()]);

const BookRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  kind: z.string(),
  city: z.string(),
  stage: z.string(),
  is_demo: z.boolean(),
  is_test: z.boolean(),
  price_monthly: z.number(),
  storage_limit_bytes: z.coerce.number(),
  trial_ends_at: TimeSchema.nullable(),
  paid_until: TimeSchema.nullable(),
  closes_on: TimeSchema.nullable(),
  live_at: TimeSchema.nullable(),
  ...PLAN_COLUMNS,
});

export interface PlanBookRow {
  id: string;
  slug: string;
  name: string;
  kind: string;
  city: string;
  stage: string;
  isDemo: boolean;
  isTest: boolean;
  // The plan today, a planned move that is still ahead, and what the next payment pays for (T225).
  tier: PlanTier;
  next: PlanNext | null;
  payFor: PlanTier;
  // The price of `payFor`.
  priceMonthly: number;
  // As the database keeps it, for the rules that change it.
  plan: PlanBook;
  storageLimitBytes: number;
  trialEndsAt: string | null;
  paidUntil: string | null;
  // When the founder approved the shop: its free trial started then (T261).
  liveAt: string | null;
  // Closing at the end of the paid days (T88), else null.
  closesOn: string | null;
}

const PaymentRowSchema = z.object({
  id: z.string(),
  months: z.number(),
  amount: z.number(),
  method: z.string(),
  reference: z.string().nullable(),
  status: z.string(),
  reject_reason: z.string().nullable(),
  covers_until: TimeSchema,
  created_at: TimeSchema,
  decided_at: TimeSchema.nullable(),
  recorded_by: z.string().nullable(),
  receipt_no: z.string().nullable(),
  void_reason: z.string().nullable(),
  tier: PlanTierEnum,
  credit: z.number(),
  covers_from: TimeSchema.nullable(),
  bucket: z.string().nullable(),
  path: z.string().nullable(),
});

const PaidPartRowSchema = z.object({
  tier: PlanTierEnum,
  months: PlanMonthsSchema,
  amount: z.number(),
  covers_from: TimeSchema.nullable(),
  covers_until: TimeSchema,
});

const LineRowSchema = z.object({
  id: z.string(),
  from: z.string(),
  kind: z.string(),
  payment_id: z.string().nullable(),
  text: z.string().nullable(),
  reason: z.string().nullable(),
  days: z.number().nullable(),
  seen_at: TimeSchema.nullable(),
  created_at: TimeSchema,
  reference: z.string().nullable(),
  bucket: z.string().nullable(),
  path: z.string().nullable(),
  deleted: z.boolean().nullable(),
});

const SetupRowSchema = z.object({
  price_monthly: z.number(),
  trial_days: z.number(),
  six_month_bonus: z.boolean(),
  pay_to_name: z.string(),
  pay_to_gcash: z.string(),
  pay_to_maya: z.string(),
  pay_to_gcash_qr: z.string().nullable(),
  pay_to_maya_qr: z.string().nullable(),
  messenger_url: z.string().nullable(),
});

function linkOf(
  links: ReadonlyMap<string, string>,
  r: { bucket: string | null; path: string | null },
): string | null {
  return r.bucket === 'plan-proofs' && r.path ? (links.get(r.path) ?? null) : null;
}

export interface AdminPaymentFacts {
  reviewedAt: string | null;
  recorded: boolean;
}

/**
 * Reads a shop's plan (T67, T88, T107): its dates and price, its payments with the receipt photo, and the
 * Billing chat. Every query names the shop, so the owner's routes (RLS to their shop) and Super Admin's
 * (app_admin) share it. Photos get short signed links; the private bucket never serves them otherwise.
 */
@Injectable()
export class PlanReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(MediaStorage) private readonly storage: MediaStorage,
  ) {}

  /**
   * The shop's plan row. `lock` holds the row until the request ends, so two plan changes at once (Approve
   * and Record, two taps on Give extra days) run one after the other and each adds its own days (audit M4).
   * Every plan write locks the shop first, then a payment, so they never wait on each other in a circle.
   */
  async book(shopId: string, lock = false): Promise<PlanBookRow> {
    const result = await this.db.tx.execute(sql`
      select id, slug, name, kind, city, stage, is_demo, is_test, price_monthly, storage_limit_bytes,
        trial_ends_at, paid_until, closes_on, live_at, plan_tier, pro_price_monthly, next_tier, next_tier_from
      from public.tenants where id = ${shopId}::uuid ${lock ? sql`for update` : sql``}`);
    const row = BookRowSchema.array().parse(result.rows)[0];
    if (!row) throw notFound();
    const now = new Date();
    const plan = planBookOf(row);
    const renewal = planRenewal(plan, now);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      kind: row.kind,
      city: row.city,
      stage: row.stage,
      isDemo: row.is_demo,
      isTest: row.is_test,
      tier: planTierOn(plan, now),
      next: planNext(plan, now),
      payFor: renewal.tier,
      priceMonthly: renewal.priceMonthly,
      plan,
      storageLimitBytes: row.storage_limit_bytes,
      trialEndsAt: plan.trialEndsAt,
      paidUntil: plan.paidUntil,
      liveAt: iso(row.live_at),
      closesOn: day(row.closes_on),
    };
  }

  async setup(): Promise<PlatformSetup & { trialDays: number }> {
    const result = await this.db.tx.execute(sql`
      select price_monthly, trial_days, six_month_bonus, pay_to_name, pay_to_gcash, pay_to_maya,
        pay_to_gcash_qr, pay_to_maya_qr, messenger_url
      from public.platform_settings limit 1`);
    const row = SetupRowSchema.array().parse(result.rows)[0];
    if (!row) throw notFound();
    return PlatformSetupSchema.parse({
      priceMonthly: row.price_monthly,
      trialDays: row.trial_days,
      sixMonthBonus: row.six_month_bonus,
      payTo: {
        accountName: row.pay_to_name,
        gcash: row.pay_to_gcash,
        maya: row.pay_to_maya,
        // Stored as a path in the public qr bucket (T156); owners and Setup get its public address.
        gcashQr: row.pay_to_gcash_qr ? this.storage.publicUrl('qr', row.pay_to_gcash_qr) : null,
        mayaQr: row.pay_to_maya_qr ? this.storage.publicUrl('qr', row.pay_to_maya_qr) : null,
      },
      messengerUrl: row.messenger_url || 'https://m.me/',
    });
  }

  /** Newest first, with the facts Super Admin shows beside each. */
  async payments(shopId: string | null): Promise<(PlanPayment & AdminPaymentFacts)[]> {
    // null: the payments kept from shops deleted forever (T134, audit M2).
    const shop = shopId === null ? sql`p.tenant_id is null` : sql`p.tenant_id = ${shopId}::uuid`;
    const result = await this.db.tx.execute(sql`
      select p.id, p.months, p.amount, p.method, p.reference, p.status, p.reject_reason, p.covers_until,
        p.created_at, p.decided_at, p.recorded_by, p.receipt_no, p.void_reason, p.tier, p.credit,
        p.covers_from, m.bucket, m.path
      from public.plan_payments p
      left join public.media_files m on m.id = p.proof_media_id and m.deleted_at is null
      where ${shop}
      order by p.created_at desc`);
    const rows = PaymentRowSchema.array().parse(result.rows);
    const links = await this.photoUrls(rows);
    return rows.map((r) => ({
      ...PlanPaymentSchema.parse({
        id: r.id,
        months: r.months,
        amount: r.amount,
        method: r.method,
        reference: r.reference,
        status: r.status,
        submittedAt: iso(r.created_at),
        coversUntil: day(r.covers_until),
        rejectReason: r.reject_reason,
        proofUrl: linkOf(links, r),
        receiptNo: r.receipt_no,
        voidReason: r.void_reason,
        tier: r.tier,
        credit: r.credit,
        coversFrom: day(r.covers_from),
      }),
      reviewedAt: iso(r.decided_at),
      recorded: r.recorded_by !== null,
    }));
  }

  /** The approved payments' days and money, for the bill of a move to Pro (T225). No photo links. */
  async paidParts(shopId: string): Promise<PaidPart[]> {
    const result = await this.db.tx.execute(sql`
      select tier, months, amount, covers_from, covers_until from public.plan_payments
      where tenant_id = ${shopId}::uuid and status = 'approved'`);
    return PaidPartRowSchema.array()
      .parse(result.rows)
      .map((r) => ({
        status: 'approved',
        tier: r.tier,
        months: r.months,
        amount: r.amount,
        coversFrom: day(r.covers_from),
        coversUntil: day(r.covers_until),
      }));
  }

  /** True while a payment waits for the founder; the plan stays as it is until it is checked. */
  async waiting(shopId: string): Promise<boolean> {
    const result = await this.db.tx.execute(sql`
      select 1 from public.plan_payments
      where tenant_id = ${shopId}::uuid and status = 'pending' limit 1`);
    return result.rows.length > 0;
  }

  /** The Billing chat, oldest first. A deleted photo keeps its line without a link. */
  async thread(shopId: string): Promise<BillingMessage[]> {
    const result = await this.db.tx.execute(sql`
      select b.id, b."from", b.kind, b.payment_id, b.text, b.reason, b.days, b.seen_at, b.created_at,
        b.reference, m.bucket, m.path, (m.deleted_at is not null) as deleted
      from public.billing_messages b
      left join public.media_files m on m.id = b.photo_media_id
      where b.tenant_id = ${shopId}::uuid
      order by b.created_at, b.id`);
    const rows = LineRowSchema.array().parse(result.rows);
    const links = await this.photoUrls(rows.filter((r) => !r.deleted));
    return rows.map((r) =>
      BillingMessageSchema.parse({
        id: r.id,
        at: iso(r.created_at),
        from: r.from,
        kind: r.kind,
        paymentId: r.payment_id,
        text: r.text,
        reason: r.reason,
        days: r.days,
        photoPath: r.path,
        photoUrl: r.deleted ? null : linkOf(links, r),
        reference: r.reference,
        seenAt: iso(r.seen_at),
      }),
    );
  }

  /** Every receipt photo's link in one call to Storage, not one call per photo (T162, audit S7). */
  private async photoUrls(
    rows: readonly { bucket: string | null; path: string | null }[],
  ): Promise<Map<string, string>> {
    const paths = rows.flatMap((r) => (r.bucket === 'plan-proofs' && r.path ? [r.path] : []));
    return this.storage.signedReads('plan-proofs', paths, PHOTO_LINK_SECONDS);
  }
}
