import { z } from 'zod';

/**
 * A sign-up left on the email code step (T135). On phones the owner leaves the app to read the email, and an
 * installed app can reload while they are away; this keeps step 1 (never a password) so the code step comes
 * back, on /signup and as a Continue card on Log in. Only this phone keeps it, and only for two hours.
 */
const KEY = 'sa-signup-draft';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

const DraftSchema = z.object({
  fullName: z.string().max(80),
  email: z.string().max(254),
  phone: z.string().max(20),
  leadId: z.string().nullable(),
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
