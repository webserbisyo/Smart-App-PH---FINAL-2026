import { z } from 'zod';
import { words } from '../words.js';

export const ADMIN_STEPS = ['enroll', 'code', 'done'] as const;
export type AdminStep = (typeof ADMIN_STEPS)[number];

export const LoginSchema = z.object({
  // Trimmed first: phone keyboards add a space after a suggested email (T135).
  email: z
    .string(words.validation.emailRequired)
    .trim()
    .min(1, words.validation.emailRequired)
    .email(words.validation.emailInvalid),
  password: z.string(words.validation.passwordRequired).min(1, words.validation.passwordRequired),
});

export type LoginInput = z.infer<typeof LoginSchema>;

// Sign-up step 1 (T135): name and email only. The email code comes first; the password is chosen on the shop
// step, after the code, so a second try with the same email never keeps an old password.
export const SignUpSchema = z.object({
  // Not asked at sign up since T215; a page from before still sends it.
  fullName: z
    .string(words.validation.fullNameRequired)
    .trim()
    .min(1, words.validation.fullNameRequired)
    .max(80, words.validation.fullNameTooLong)
    .nullable()
    .default(null),
  email: z
    .string(words.validation.emailRequired)
    .trim()
    .toLowerCase()
    .min(1, words.validation.emailRequired)
    .email(words.validation.emailInvalid),
});

export type SignUpInput = z.input<typeof SignUpSchema>;
export type SignUpData = z.output<typeof SignUpSchema>;

// ---------- owner session through NestJS (decision T116: the browser never talks to Supabase) ----------

const AuthEmailSchema = z
  .string(words.validation.emailRequired)
  .trim()
  .toLowerCase()
  .min(1, words.validation.emailRequired)
  .pipe(z.email(words.validation.emailInvalid).max(254));

// The 6-digit code from the email (T89, T108); spaces typed between digits are dropped.
export const EmailCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/));

export const NewPasswordSchema = z
  .string(words.validation.passwordMinLength)
  .min(8, words.validation.passwordMinLength)
  .max(72);

export const EmailInputSchema = z.object({ email: AuthEmailSchema });
export type EmailInput = z.infer<typeof EmailInputSchema>;

export const VerifyCodeInputSchema = z.object({ email: AuthEmailSchema, code: EmailCodeSchema });
export type VerifyCodeInput = z.input<typeof VerifyCodeInputSchema>;

// Sign-up step 2 (T134, audit S1): the password typed on step 1 comes again with the code. A shop customer
// who already has a login (no password, no shop) signs up as an owner with the same email: the code proves
// the email is theirs, and the password is set then.
export const SignUpVerifyInputSchema = VerifyCodeInputSchema.extend({
  password: NewPasswordSchema.optional(),
});
export type SignUpVerifyInput = z.input<typeof SignUpVerifyInputSchema>;

export const ResetPasswordInputSchema = z.object({
  email: AuthEmailSchema,
  code: EmailCodeSchema,
  newPassword: NewPasswordSchema,
});
export type ResetPasswordInput = z.input<typeof ResetPasswordInputSchema>;

// Settings › Account: the signed-in owner's own email gets the code.
export const ChangePasswordInputSchema = z.object({
  code: EmailCodeSchema,
  newPassword: NewPasswordSchema,
});
export type ChangePasswordInput = z.input<typeof ChangePasswordInputSchema>;

// The first password, from the setup checklist (T215): no second code, and only while there is none.
export const FirstPasswordInputSchema = z.object({ newPassword: NewPasswordSchema });
export type FirstPasswordInput = z.input<typeof FirstPasswordInputSchema>;

export const OwnerSessionSchema = z.object({
  userId: z.string().min(1),
  email: z.string(),
  fullName: z.string().nullable(),
  // The founder's Super Admin (app_metadata.platform_admin on the account, never set by the user).
  isAdmin: z.boolean(),
  // A demo shop's owner login (app_metadata.demo_shop, set only by `seed:demo`): never sent to sign-up.
  demoOwner: z.boolean().default(false),
  // This login came from an email code, not a password (T135). Not "has no password": the checklist's
  // password step says that (T215).
  needsPassword: z.boolean().default(false),
  // Super Admin's second step (T118 Q16): null when it does not apply (an owner, or a laptop with it off),
  // `enroll` before the authenticator app is set up, `code` until this login's code is typed, `done` after.
  adminStep: z.enum(ADMIN_STEPS).nullable().default(null),
});
export type OwnerSession = z.infer<typeof OwnerSessionSchema>;

// Setting up the authenticator app: the otpauth link the QR carries, and the same secret as text for typing
// in by hand. Shown once, to the signed-in founder only.
export const SecondStepSetupSchema = z.object({
  factorId: z.string().min(1),
  uri: z.string().startsWith('otpauth://totp/'),
  secret: z.string().min(16).max(64),
});
export type SecondStepSetup = z.infer<typeof SecondStepSetupSchema>;

export const SecondStepCodeInputSchema = z.object({ code: EmailCodeSchema });
export type SecondStepCodeInput = z.input<typeof SecondStepCodeInputSchema>;

export const OkSchema = z.object({ ok: z.literal(true) });
export type Ok = z.infer<typeof OkSchema>;
