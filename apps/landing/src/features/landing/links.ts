import { PLATFORM_CONTACT_EMAIL } from '@smartapp/core/legal-words.js';
import { dashboardOrigin, legalOrigin, samplesOrigin } from '@/env';

/** Every address the page links to (T214). Start and Log in open the owner dashboard. */
export const links = {
  start: `${dashboardOrigin}/signup`,
  login: `${dashboardOrigin}/login`,
  terms: `${legalOrigin}/terms`,
  privacy: `${legalOrigin}/privacy`,
  email: `mailto:${PLATFORM_CONTACT_EMAIL}`,
  shop: (slug: string) => `${samplesOrigin}/${slug}`,
} as const;
