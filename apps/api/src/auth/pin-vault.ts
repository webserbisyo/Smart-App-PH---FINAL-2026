import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEasyPin, type PinLength } from '@smartapp/core';
import type { ApiEnv } from '../env.js';

// A fixed key for laptops and tests only (APP_ENV=development). Staging and live need MEMBER_PIN_SECRET.
const DEVELOPMENT_KEY = 'development-only-member-pin-key-not-secret';
const COST = { N: 16_384, r: 8, p: 1 };
const HASH_BYTES = 32;

/**
 * Hashes PINs: members' (T216) and the team's (T227). 4 or 6 digits are few enough to try them all, so a slow hash alone is not
 * enough: the PIN is first keyed (HMAC) with a secret only the API holds, bound to its shop and person. A
 * copy of the database without that secret opens nothing.
 */
@Injectable()
export class PinVault {
  private readonly key: string | null;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const env = config.getOrThrow<ApiEnv>('APP_ENV');
    this.key =
      config.get<string>('MEMBER_PIN_SECRET') ?? (env === 'development' ? DEVELOPMENT_KEY : null);
  }

  /** Whether PINs can be used on this server at all. */
  get ready(): boolean {
    return this.key !== null;
  }

  /** A random PIN that is not an easy one. */
  random(length: PinLength): string {
    for (;;) {
      const pin = String(randomInt(0, 10 ** length)).padStart(length, '0');
      if (!isEasyPin(pin)) return pin;
    }
  }

  async hash(shopId: string, personId: string, pin: string): Promise<string> {
    const salt = randomBytes(16);
    const hash = await this.derive(shopId, personId, pin, salt);
    return `v1.${salt.toString('base64url')}.${hash.toString('base64url')}`;
  }

  async matches(shopId: string, personId: string, pin: string, stored: string): Promise<boolean> {
    const [version, salt, hash] = stored.split('.');
    if (version !== 'v1' || !salt || !hash) return false;
    const got = await this.derive(shopId, personId, pin, Buffer.from(salt, 'base64url'));
    const want = Buffer.from(hash, 'base64url');
    return got.length === want.length && timingSafeEqual(got, want);
  }

  /** As much work as a real check, so a number nobody uses does not answer faster. */
  async pretend(): Promise<void> {
    await this.derive('', '', '0000', Buffer.alloc(16));
  }

  private derive(shopId: string, personId: string, pin: string, salt: Buffer): Promise<Buffer> {
    if (!this.key) throw new Error('MEMBER_PIN_SECRET is not set');
    const keyed = createHmac('sha256', this.key).update(`${shopId}|${personId}|${pin}`).digest();
    return new Promise((resolve, reject) => {
      scrypt(keyed, salt, HASH_BYTES, COST, (error, out) => (error ? reject(error) : resolve(out)));
    });
  }
}
