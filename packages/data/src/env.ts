import { z } from 'zod';

// DATA_SOURCE per app, checked with Zod at start. Each area moves to 'api' when its backend lands (phase 4).
export const DATA_SOURCES = ['mock', 'api'] as const;
export const DataSourceSchema = z.enum(DATA_SOURCES).default('mock');
export type DataSource = z.infer<typeof DataSourceSchema>;

// The commit a build came from (Vercel sets VERCEL_GIT_COMMIT_SHA); optional everywhere else.
export const CommitShaSchema = z
  .string()
  .regex(/^[0-9a-f]{7,40}$/)
  .optional();

// Shared with the landing page (T214).
export {
  APP_ENVS,
  AppEnvSchema,
  DASHBOARD_URL_LIVE,
  DashboardUrlSchema,
  SAMPLES_URL_LIVE,
  SITE_URL_LIVE,
  SamplesUrlSchema,
  SiteUrlSchema,
  SwitchSchema,
  type AppEnv,
} from '@smartapp/core/site-env.js';
