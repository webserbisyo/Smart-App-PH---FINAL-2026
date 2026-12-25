import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSignupDraft,
  readSignupDraft,
  saveSignupDraft,
  signupDraftFor,
} from '../src/features/auth/signup-draft';

const KEY = 'sa-signup-draft';
const DRAFT = {
  shopName: 'Aling Nena',
  kind: 'retail' as const,
  at: 'code' as const,
  email: 'nena@example.com',
  phone: '09175550142',
  leadId: 'lead-1',
  leadSent: true,
  resendAt: null,
};

describe('the saved sign-up (T215)', () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => void kept.set(key, value),
        removeItem: (key: string) => void kept.delete(key),
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps the shop with the rest, until it is cleared', () => {
    saveSignupDraft(DRAFT);
    expect(readSignupDraft()).toMatchObject(DRAFT);
    clearSignupDraft();
    expect(readSignupDraft()).toBeNull();
  });

  it('reads a draft kept by the page before T215: on the code step, with no shop yet', () => {
    kept.set(
      KEY,
      JSON.stringify({
        fullName: 'Nena Cruz',
        email: DRAFT.email,
        phone: DRAFT.phone,
        leadId: 'lead-1',
        resendAt: null,
        savedAt: Date.now(),
      }),
    );
    expect(readSignupDraft()).toMatchObject({ at: 'code', shopName: '', kind: 'food' });
    expect(readSignupDraft()).not.toHaveProperty('fullName');
  });

  it('is gone after two hours, or when it cannot be read', () => {
    vi.useFakeTimers();
    saveSignupDraft(DRAFT);
    vi.advanceTimersByTime(2 * 60 * 60 * 1000 + 1);
    expect(readSignupDraft()).toBeNull();
    expect(kept.has(KEY)).toBe(false);
    kept.set(KEY, 'not json');
    expect(readSignupDraft()).toBeNull();
  });

  it('never fills in another person who is signed in on this phone', () => {
    saveSignupDraft(DRAFT);
    expect(signupDraftFor(null)).toMatchObject(DRAFT);
    expect(signupDraftFor('Nena@Example.com')).toMatchObject(DRAFT);
    expect(signupDraftFor('someone@example.com')).toBeNull();
  });
});
