import { Inject, Injectable } from '@nestjs/common';
import {
  countPinTry,
  FIRST_PIN_HOURS,
  pinProblem,
  STAFF_PIN_LENGTH,
  takeBackPinTry,
  type PinTries,
  type StaffPinState,
} from '@smartapp/core';
import { and, eq } from 'drizzle-orm';
import { PinVault } from '../auth/pin-vault.js';
import { StaffSessions } from '../auth/staff-sessions.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { staffPins } from '../db/generated/schema.js';

const HOUR = 3_600_000;

export type StaffPinRow = typeof staffPins.$inferSelect;

const triesOf = (pin: StaffPinRow): PinTries => ({
  fails: pin.fails,
  lockedUntil: pin.lockedUntil,
  dayFails: pin.dayFails,
  failsOn: pin.failsOn,
  offAt: pin.offAt,
});

const isoOf = (at: string) => new Date(at).toISOString();

/** What a PIN is now, for Team and for the faces on the tablet. */
export function pinStateOf(
  pin: Pick<StaffPinRow, 'kind' | 'expiresAt' | 'lockedUntil' | 'offAt'> | null,
  now: Date,
): { state: StaffPinState; until: string | null } {
  if (!pin) return { state: 'none', until: null };
  if (pin.offAt) return { state: 'blocked', until: null };
  if (pin.lockedUntil && new Date(pin.lockedUntil) > now) {
    return { state: 'waiting', until: isoOf(pin.lockedUntil) };
  }
  if (pin.kind === 'own') return { state: 'own', until: null };
  const until = pin.expiresAt ? isoOf(pin.expiresAt) : null;
  return until && new Date(until) > now ? { state: 'starter', until } : { state: 'ended', until };
}

/**
 * The team's PINs (T227), kept the way members' PINs are (T216): a slow hash keyed with a secret only the API has,
 * five wrong tries and the person waits 15 minutes, ten in a day and the PIN is off until the owner makes a new one.
 */
@Injectable()
export class StaffPins {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(PinVault) private readonly vault: PinVault,
    @Inject(StaffSessions) private readonly sessions: StaffSessions,
  ) {}

  get ready(): boolean {
    return this.vault.ready;
  }

  /** Throws when this server has no PIN secret yet. */
  needVault(): void {
    if (!this.vault.ready) throw new ApiFailure('pin_unavailable', 503);
  }

  async of(staffId: string, lock = false): Promise<StaffPinRow | null> {
    const query = this.db.tx.select().from(staffPins).where(this.isPin(staffId));
    const [pin] = lock ? await query.for('update') : await query;
    return pin ?? null;
  }

  /** The first PIN: random, for a day, and it only opens "pick your own PIN". */
  async giveFirst(staffId: string): Promise<{ pin: string; until: string }> {
    this.needVault();
    const pin = this.vault.random(STAFF_PIN_LENGTH);
    const until = new Date(Date.now() + FIRST_PIN_HOURS * HOUR).toISOString();
    await this.save(staffId, 'starter', pin, until);
    return { pin, until };
  }

  /** A PIN the person picked. Never an easy one, and never the one it replaces. */
  async setOwn(staffId: string, pin: string): Promise<void> {
    this.needVault();
    const problem = pinProblem(pin, STAFF_PIN_LENGTH);
    if (problem === 'length') throw new ApiFailure('invalid_input', 422);
    const before = await this.of(staffId, true);
    const same =
      before !== null && (await this.vault.matches(this.db.shopId, staffId, pin, before.pinHash));
    if (problem === 'easy' || same) throw new ApiFailure('pin_too_easy', 422);
    await this.save(staffId, 'own', pin, null);
  }

  /**
   * Checks a typed PIN. Runs its own transactions: the try is counted and saved before the PIN is checked, so many
   * tries at once never get past the limit, and no connection waits on the slow hash. Null when it did not match.
   */
  async check(shopId: string, staffId: string, typed: string): Promise<StaffPinRow | null> {
    this.needVault();
    const scope = { userId: null, shopId, role: 'api' } as const;
    const pin = await this.db.run(scope, async () => {
      const now = new Date();
      const row = await this.of(staffId, true);
      if (!row || pinStateOf(row, now).state === 'ended') return null;
      const next = countPinTry(triesOf(row), now);
      if (!next) throw new ApiFailure(row.offAt ? 'staff_pin_blocked' : 'staff_waiting', 429);
      await this.db.tx.update(staffPins).set(next).where(this.isPin(staffId));
      return row;
    });
    if (!pin) {
      await this.vault.pretend();
      return null;
    }
    if (!(await this.vault.matches(shopId, staffId, typed, pin.pinHash))) return null;
    return pin;
  }

  /** After the right PIN, inside the login's own transaction. False when the PIN changed in the meantime. */
  async settle(staffId: string, checked: StaffPinRow): Promise<boolean> {
    const now = await this.of(staffId, true);
    if (now?.pinHash !== checked.pinHash) return false;
    await this.db.tx
      .update(staffPins)
      .set(takeBackPinTry(triesOf(now), true))
      .where(this.isPin(staffId));
    return true;
  }

  async forget(staffId: string): Promise<void> {
    await this.db.tx.delete(staffPins).where(this.isPin(staffId));
  }

  private isPin(staffId: string) {
    return and(eq(staffPins.tenantId, this.db.shopId), eq(staffPins.staffId, staffId));
  }

  /** Puts the PIN in place and logs the person out wherever the old one was used. */
  private async save(
    staffId: string,
    kind: 'starter' | 'own',
    pin: string,
    expiresAt: string | null,
  ): Promise<void> {
    const values = {
      kind,
      pinHash: await this.vault.hash(this.db.shopId, staffId, pin),
      setAt: new Date().toISOString(),
      expiresAt,
      fails: 0,
      lockedUntil: null,
      dayFails: 0,
      failsOn: null,
      offAt: null,
    };
    await this.db.tx
      .insert(staffPins)
      .values({ staffId, tenantId: this.db.shopId, ...values })
      .onConflictDoUpdate({ target: staffPins.staffId, set: values });
    await this.sessions.endAllOf(staffId);
  }
}
