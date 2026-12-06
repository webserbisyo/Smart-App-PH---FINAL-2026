import type { NewsMode } from '@smartapp/core';

/**
 * Which News rules this server runs (decision T146). Only the staging API (APP_ENV=staging) runs `testing`:
 * News sends at any hour with no daily or weekly limit, so the founder can test push at any time. Live, a
 * laptop, the tests and a server that lost APP_ENV all keep the live hours (7 AM to 10 PM) and limits.
 */
export function newsModeFor(appEnv: string | undefined): NewsMode {
  return appEnv === 'staging' ? 'testing' : 'live';
}
