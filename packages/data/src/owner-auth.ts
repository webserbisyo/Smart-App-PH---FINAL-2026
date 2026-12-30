// The owner's login (decision T116): every call goes to NestJS, which talks to Supabase Auth and keeps the
// session in httpOnly cookies. The browser never holds a token or a Supabase key (T34). On sample data
// (development and preview builds) a small mock stands in, so the demo links keep working.
import type {
  AdminStep,
  LoginInput,
  ResetPasswordInput,
  SecondStepCodeInput,
  SecondStepSetup,
  SendCodeResult,
  SignUpInput,
  SignUpVerifyInput,
} from '@smartapp/core';

export interface UserClaims {
  userId: string;
  email: string;
  fullName?: string | undefined;
  // A sample shop's owner (preview sign-in and sample data only).
  demoShop?: string | undefined;
  // The platform admin (Super Admin, T88): set on the account by Smart App PH, never by the user.
  isAdmin?: boolean | undefined;
  // A demo shop's owner login with the real API: never sent to sign-up (no shop means it is not loaded yet).
  demoOwner?: boolean | undefined;
  // This login came from an email code (T135): the shop step asks the owner to choose a password.
  needsPassword?: boolean | undefined;
  // Super Admin's second step (T118 Q16); absent where it does not apply.
  adminStep?: AdminStep | null | undefined;
}

export interface OwnerLogin {
  claims: UserClaims | null;
  // This browser is the team's tablet or a work phone (T227): with no owner logged in, ask the staff door.
  teamDevice: boolean;
}

export interface OwnerAuth {
  /**
   * The signed-in owner, or null when the API answers with no session. With no connection it throws the
   * `offline` ApiRequestError (T158), so a dropped signal never counts as signed out.
   */
  getSession(): Promise<UserClaims | null>;
  /** The same answer, and whether the team logs in on this browser. */
  getLogin(): Promise<OwnerLogin>;
  signIn(input: LoginInput): Promise<UserClaims>;
  signOut(): Promise<void>;
  /** Makes the account and emails the 6-digit code (T89). */
  signUp(input: SignUpInput): Promise<SendCodeResult>;
  // The password from step 2 rides along (T134, audit S1): a shop customer's account gets it here.
  verifySignupCode(input: SignUpVerifyInput): Promise<UserClaims>;
  resendSignupCode(input: { email: string }): Promise<SendCodeResult>;
  /** Forgot password (T108): the same answer for every email; only rate_limited shows. */
  sendResetCode(input: { email: string }): Promise<SendCodeResult>;
  resetPassword(input: ResetPasswordInput): Promise<UserClaims>;
  /** Super Admin's authenticator app setup: the QR, the first time only (T118 Q16). */
  startSecondStep(): Promise<SecondStepSetup>;
  /** The app's 6-digit code; answers the claims with adminStep `done`. */
  verifySecondStep(input: SecondStepCodeInput): Promise<UserClaims>;
}
