import type { Pool } from 'pg';
import { LATEST_MIGRATION } from './generated/latest-migration.js';

/**
 * Whether the database has the newest migration this build was written for: `ready`, `behind` (it answered
 * and the migration is not there), or `unknown` (it did not answer, or it keeps no list of migrations).
 */
export type MigrationState = 'ready' | 'behind' | 'unknown';

/** Supabase's CLI writes each applied migration's number in `supabase_migrations.schema_migrations`. */
export async function migrationState(
  pool: Pick<Pool, 'query'>,
  version: string = LATEST_MIGRATION,
): Promise<MigrationState> {
  try {
    const result = await pool.query(
      'select 1 from supabase_migrations.schema_migrations where version = $1',
      [version],
    );
    return result.rows.length > 0 ? 'ready' : 'behind';
  } catch {
    return 'unknown';
  }
}

/**
 * Waits for the migration (T224). On 2026-12-18 new code went live before its migration and every page that
 * needed the new tables broke. Now the new version does not take requests until its migration is there, and
 * Railway keeps the old version running meanwhile (it switches only once `/health` answers, within 5
 * minutes). `unknown` never holds the start: a database that is down for a moment is not a missing migration.
 */
export async function waitForMigration(
  read: () => Promise<MigrationState>,
  pause: () => Promise<void>,
  tries: number,
): Promise<MigrationState> {
  let state = await read();
  for (let i = 1; i < tries && state === 'behind'; i += 1) {
    await pause();
    state = await read();
  }
  return state;
}
