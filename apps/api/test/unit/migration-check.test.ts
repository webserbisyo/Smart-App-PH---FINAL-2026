import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LATEST_MIGRATION } from '../../src/db/generated/latest-migration.js';
import {
  migrationState,
  waitForMigration,
  type MigrationState,
} from '../../src/db/migration-check.js';

const states = (...list: MigrationState[]) => {
  let i = 0;
  return vi.fn(() => Promise.resolve(list[Math.min(i++, list.length - 1)] ?? 'unknown'));
};
const pause = () => vi.fn(() => Promise.resolve());

describe('The API waits for its migration (T224)', () => {
  it('names the newest file in supabase/migrations', () => {
    const files = readdirSync(join(import.meta.dirname, '../../../../supabase/migrations'));
    const newest = files
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .at(-1);
    // Fails when a migration was added without `pnpm --filter @smartapp/api db:pull`.
    expect(newest?.startsWith(`${LATEST_MIGRATION}_`)).toBe(true);
  });

  it('starts at once when the migration is there', async () => {
    const read = states('ready');
    const wait = pause();
    expect(await waitForMigration(read, wait, 5)).toBe('ready');
    expect(wait).not.toHaveBeenCalled();
  });

  it('waits while it is missing and starts when it arrives', async () => {
    const wait = pause();
    expect(await waitForMigration(states('behind', 'behind', 'ready'), wait, 5)).toBe('ready');
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('gives up after its tries', async () => {
    const read = states('behind');
    expect(await waitForMigration(read, pause(), 3)).toBe('behind');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('a database that does not answer is not a missing migration', async () => {
    const query = vi.fn().mockRejectedValue(new Error('no answer'));
    expect(await migrationState({ query })).toBe('unknown');
    expect(await waitForMigration(states('unknown'), pause(), 5)).toBe('unknown');
  });
});
