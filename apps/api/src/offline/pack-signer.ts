import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '../env.js';

// A fixed key for laptops and tests only (APP_ENV=development). Staging and live need OFFLINE_PACK_KEY, or
// no phone can be turned on for offline sales.
const DEVELOPMENT_KEY = 'development-only-offline-pack-key-not-secret';

export interface PackWindow {
  keyId: string;
  issuedAt: Date;
  expiresAt: Date;
}

/**
 * Signs the prices in a phone's menu copy (blueprint 10.1 S1, decision 4A): each price carries
 * base64url(HMAC-SHA256(key, shopId|packId|ref|price)) cut to 128 bits. The pack id holds the key id and the
 * pack's time window, so the server checks a tag without storing anything.
 */
@Injectable()
export class PackSigner {
  private readonly key: string | null;
  readonly keyId: string;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const env = config.getOrThrow<ApiEnv>('APP_ENV');
    const key = config.get<string>('OFFLINE_PACK_KEY');
    this.key = key ?? (env === 'development' ? DEVELOPMENT_KEY : null);
    this.keyId = config.get<string>('OFFLINE_PACK_KEY_ID') ?? 'k1';
  }

  /** Whether offline packs can be made on this server at all. */
  get ready(): boolean {
    return this.key !== null;
  }

  packId(issuedAt: Date, expiresAt: Date): string {
    const sec = (d: Date) => Math.floor(d.getTime() / 1000);
    return `${this.keyId}.${sec(issuedAt)}.${sec(expiresAt)}`;
  }

  /** The key id and time window inside a pack id, or null for one we never made. */
  parsePackId(packId: string): PackWindow | null {
    const m = /^([a-z0-9]{1,8})\.(\d{9,11})\.(\d{9,11})$/.exec(packId);
    if (!m?.[1] || !m[2] || !m[3]) return null;
    const issuedAt = new Date(Number(m[2]) * 1000);
    const expiresAt = new Date(Number(m[3]) * 1000);
    if (expiresAt <= issuedAt) return null;
    return { keyId: m[1], issuedAt, expiresAt };
  }

  tag(shopId: string, packId: string, ref: string, price: number): string {
    if (!this.key) throw new Error('OFFLINE_PACK_KEY is not set');
    return createHmac('sha256', this.key)
      .update(`${shopId}|${packId}|${ref}|${price}`)
      .digest('base64url')
      .slice(0, 22);
  }

  /** True when the tag is ours for this shop, pack, price line and amount (constant-time compare). */
  verify(shopId: string, packId: string, ref: string, price: number, tag: string): boolean {
    if (!this.key) return false;
    const window = this.parsePackId(packId);
    if (!window || window.keyId !== this.keyId) return false;
    const want = Buffer.from(this.tag(shopId, packId, ref, price));
    const got = Buffer.from(tag);
    return want.length === got.length && timingSafeEqual(want, got);
  }
}
