import { PLAN_TRIAL_DAYS, PlanOfferSchema } from '@smartapp/core';
import { apiUrl } from '@/env';

/**
 * T261: the free trial days from Super Admin › Setup, the one platform setting this page shows. A plain public
 * read, not shop data, so the page stays outside @smartapp/data (its import wall). The page's own cache keeps
 * it up to an hour; PLAN_TRIAL_DAYS when NestJS does not answer, so a build never fails on it.
 */
export async function readTrialDays(): Promise<number> {
  try {
    const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/signup/offer`, {
      headers: { 'x-smartapp': '1' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return PLAN_TRIAL_DAYS;
    return PlanOfferSchema.parse(await res.json()).trialDays;
  } catch {
    return PLAN_TRIAL_DAYS;
  }
}
