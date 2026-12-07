import { describe, expect, it } from 'vitest';
import { memberCodeFromLink, memberQrUrl, parseFindInput } from '../src/index.js';

// Scanned or pasted QR links in the dashboard's search boxes (T150).
describe('member QR links (T150)', () => {
  it("points at the app's own dashboard, the live one by default", () => {
    expect(memberQrUrl('KS-4100')).toBe('https://app.webserbisyo.com/m/KS-4100');
    expect(memberQrUrl('KS-4100', 'https://staging-app.webserbisyo.com')).toBe(
      'https://staging-app.webserbisyo.com/m/KS-4100',
    );
  });

  it('reads the code back from any dashboard address', () => {
    expect(memberCodeFromLink('https://app.webserbisyo.com/m/KS-4100')).toBe('KS-4100');
    expect(memberCodeFromLink(' https://staging-app.webserbisyo.com/m/KS-7QK2PD/ ')).toBe(
      'KS-7QK2PD',
    );
    expect(memberCodeFromLink('http://localhost:5173/m/KS-4100')).toBe('KS-4100');
  });

  it('leaves typed searches alone', () => {
    for (const text of [
      'KS-4100',
      'Ana',
      '0917 123 4567',
      'https://app.webserbisyo.com/m/',
      'https://x.com/m/a b',
    ]) {
      expect(memberCodeFromLink(text), text).toBeNull();
    }
  });
});

describe('receipt QR links (T150)', () => {
  it('reads the token on the backup address and on the shop subdomain', () => {
    expect(parseFindInput('https://shop.webserbisyo.com/kanto-smash/o/AbC123xyz_-9')).toEqual({
      kind: 'receipt',
      slug: 'kanto-smash',
      token: 'AbC123xyz_-9',
    });
    expect(parseFindInput('https://kanto-smash.webserbisyo.com/o/AbC123xyz_-9')).toEqual({
      kind: 'receipt',
      slug: null,
      token: 'AbC123xyz_-9',
    });
  });

  it('still reads typed numbers and pickup codes', () => {
    expect(parseFindInput('#012')).toEqual({ kind: 'typed', orderNo: 12, code: null });
    expect(parseFindInput('k7 qp')).toEqual({ kind: 'typed', orderNo: null, code: 'K7QP' });
  });
});
