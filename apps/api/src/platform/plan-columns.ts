import { PlanTierEnum, planTierOn, type PlanBook, type PlanTier } from '@smartapp/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/db.service.js';

export function iso(value: string | Date): string;
export function iso(value: string | Date | null): string | null;
export function iso(value: string | Date | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

/** A Postgres date (`2026-12-20`) as it comes back, as the Manila day string. */
export function day(value: string | Date): string;
export function day(value: string | Date | null): string | null;
export function day(value: string | Date | null): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

const TimeSchema = z.union([z.string(), z.date()]);

/** The plan columns of a tenants row (T225), read the same way by the owner's plan and Super Admin's list. */
export const PLAN_COLUMNS = {
  plan_tier: PlanTierEnum,
  pro_price_monthly: z.number().nullable(),
  next_tier: PlanTierEnum.nullable(),
  next_tier_from: TimeSchema.nullable(),
};
type Time = z.infer<typeof TimeSchema> | null;

/** What the plan rules in packages/core work on. */
export function planBookOf(row: {
  plan_tier: PlanTier;
  price_monthly: number;
  pro_price_monthly: number | null;
  next_tier: PlanTier | null;
  next_tier_from: Time;
  trial_ends_at: Time;
  paid_until: Time;
}): PlanBook {
  return {
    tier: row.plan_tier,
    priceMonthly: row.price_monthly,
    proPriceMonthly: row.pro_price_monthly,
    nextTier: row.next_tier,
    nextTierFrom: day(row.next_tier_from),
    trialEndsAt: iso(row.trial_ends_at),
    paidUntil: day(row.paid_until),
  };
}

const TierRowSchema = z.object({
  plan_tier: PlanTierEnum,
  next_tier: PlanTierEnum.nullable(),
  next_tier_from: TimeSchema.nullable(),
});

/** The plan a shop is on now, for a switch that depends on it (order emails). Unknown shops are on Starter. */
export async function shopTier(db: Db, shopId: string, now = new Date()): Promise<PlanTier> {
  const result = await db.tx.execute(sql`
    select plan_tier, next_tier, next_tier_from from public.tenants where id = ${shopId}::uuid`);
  const row = TierRowSchema.array().parse(result.rows)[0];
  if (!row) return 'starter';
  return planTierOn(
    { tier: row.plan_tier, nextTier: row.next_tier, nextTierFrom: day(row.next_tier_from) },
    now,
  );
}
