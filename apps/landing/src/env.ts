import {
  DashboardUrlSchema,
  SAMPLES_URL_LIVE,
  SamplesUrlSchema,
  SITE_URL_LIVE,
  SiteUrlSchema,
  SwitchSchema,
} from '@smartapp/core/site-env.js';

// Checked with Zod at build time: the page is static, so nothing here is read again later.

/** The owner dashboard: Start opens /signup there, Log in opens /login. */
export const dashboardOrigin = new URL(
  DashboardUrlSchema.parse(process.env.NEXT_PUBLIC_DASHBOARD_URL || undefined),
).origin;

/** The site where the sample shops live (T184). */
export const samplesOrigin = new URL(
  SamplesUrlSchema.parse(process.env.NEXT_PUBLIC_SAMPLES_URL || undefined) ?? SAMPLES_URL_LIVE,
).origin;

/** This page's own address; the final one is picked at the launch switch. */
const LANDING_URL_LIVE = 'https://webserbisyo.com';
export const landingUrl = new URL(
  SiteUrlSchema.parse(process.env.NEXT_PUBLIC_LANDING_URL || LANDING_URL_LIVE),
).origin;

/** Our terms and privacy pages stay on the storefront. */
export const legalOrigin = SITE_URL_LIVE;

/** NestJS, where the page reads the free trial days from Super Admin › Setup (T261). */
export const apiUrl = SiteUrlSchema.parse(
  process.env.NEXT_PUBLIC_API_URL || 'https://api.webserbisyo.com',
);

/** Search engines may index the page: off until launch. */
export const isLive = SwitchSchema.parse(process.env.NEXT_PUBLIC_LANDING_LIVE || undefined) === '1';
