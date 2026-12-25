import { z } from 'zod';
import { ShopKindEnum } from '@smartapp/core';

/**
 * A sign-up left half way (T135, T215). On phones the owner leaves the app to read the email, and an installed
 * app can reload while they are away; this keeps what they typed (never a password) until the shop is made, so
 * /signup opens where they left it and Log in offers Continue once a code is out. Only this phone keeps it, and
 * only for two hours.
 */
const KEY = 'sa-signup-draft';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

// The defaults read a draft kept by the page before T215, which had no shop in it and was always on the code.
const DraftSchema = z.object({
  shopName: z.string().max(60).default(''),
  kind: ShopKindEnum.default('food'),
  // Where they were: typing how to reach them, or waiting for the code.
  at: z.enum(['reach', 'code']).default('code'),
  email: z.string().max(254),
  phone: z.string().max(20),
  leadId: z.string().nullable(),
  // Meta already has this sign-up's one Lead (T215).
  leadSent: z.boolean().default(false),
  resendAt: z.string().nullable(),
  savedAt: z.number(),
});

export type SignupDraft = z.infer<typeof DraftSchema>;

export function readSignupDraft(): SignupDraft | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = DraftSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || Date.now() - parsed.data.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

/** The draft for this page: when someone is signed in, only their own (a phone can be shared). */
export function signupDraftFor(signedInAs: string | null): SignupDraft | null {
  const draft = readSignupDraft();
  return signedInAs !== null && draft?.email !== signedInAs.toLowerCase() ? null : draft;
}

export function saveSignupDraft(draft: Omit<SignupDraft, 'savedAt'>): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // Private mode or full storage: sign-up still works, it just won't come back after a reload.
  }
}

export function clearSignupDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing kept, nothing to clear.
  }
}
