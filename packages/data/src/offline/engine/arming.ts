// The arming checks (6.8): each line the owner sees before a phone may sell offline, with its own words
// (U13). A 'fail' line blocks arming; a 'warn' line is shown but doesn't block.
import { offlineWords } from '@smartapp/core';

export interface ArmingFacts {
  installed: boolean;
  /** iPhone or iPad: a browser tab may lose its storage after 7 days, so the installed app is required. */
  iosLike: boolean;
  storageWorks: boolean;
  /** navigator.storage.persist() answer, or null when the phone can't say. */
  persisted: boolean | null;
  /** Free bytes from navigator.storage.estimate(), or null when unknown. */
  freeBytes: number | null;
  packSaved: boolean;
  planPaused: boolean;
  shopFlagOn: boolean;
}

export type ArmingCheckKey = keyof typeof offlineWords.arming;
export type ArmingCheck = { key: ArmingCheckKey; state: 'ok' | 'warn' | 'fail'; words: string };

export const MIN_FREE_BYTES = 50 * 1024 * 1024;

export function armingChecks(f: ArmingFacts): ArmingCheck[] {
  const w = offlineWords.arming;
  const checks: ArmingCheck[] = [];
  checks.push(
    f.shopFlagOn
      ? { key: 'flag', state: 'ok', words: w.flag.ok }
      : { key: 'flag', state: 'fail', words: w.flag.fail },
  );
  checks.push(
    f.planPaused
      ? { key: 'plan', state: 'fail', words: w.plan.fail }
      : { key: 'plan', state: 'ok', words: w.plan.ok },
  );
  checks.push(
    f.installed
      ? { key: 'installed', state: 'ok', words: w.installed.ok }
      : f.iosLike
        ? { key: 'installed', state: 'fail', words: w.installed.fail }
        : { key: 'installed', state: 'warn', words: w.installed.warn },
  );
  checks.push(
    f.storageWorks
      ? { key: 'storage', state: 'ok', words: w.storage.ok }
      : { key: 'storage', state: 'fail', words: w.storage.fail },
  );
  checks.push(
    f.persisted
      ? { key: 'persisted', state: 'ok', words: w.persisted.ok }
      : { key: 'persisted', state: 'warn', words: w.persisted.warn },
  );
  checks.push(
    f.freeBytes === null
      ? { key: 'space', state: 'warn', words: w.space.unknown }
      : f.freeBytes >= MIN_FREE_BYTES
        ? { key: 'space', state: 'ok', words: w.space.ok }
        : { key: 'space', state: 'fail', words: w.space.fail },
  );
  checks.push(
    f.packSaved
      ? { key: 'pack', state: 'ok', words: w.pack.ok }
      : { key: 'pack', state: 'fail', words: w.pack.fail },
  );
  return checks;
}

export const canArm = (checks: readonly ArmingCheck[]) => checks.every((c) => c.state !== 'fail');
