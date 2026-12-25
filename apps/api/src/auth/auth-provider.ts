import type { ErrorCode } from '@smartapp/core';
import type { SessionTokens } from './session-cookies.js';

/** A login session from the auth engine (Supabase Auth behind NestJS, decision T34). */
export interface AuthSession extends SessionTokens {
  user: AuthUser;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string | null;
  isAdmin: boolean;
  // A demo shop's owner login (app_metadata.demo_shop, set only by `seed:demo`).
  demoOwner?: boolean | undefined;
  // This login came from an email code rather than a password (T135): it may set a first password (T215).
  viaCode?: boolean | undefined;
}

/** What went wrong, already in our closed list (the engine's own text never reaches a screen). */
export type AuthFailureCode = Extract<
  ErrorCode,
  | 'invalid_login'
  | 'email_taken'
  | 'weak_password'
  | 'invalid_code'
  | 'code_expired'
  | 'rate_limited'
  | 'not_signed_in'
  | 'not_allowed'
  | 'unknown'
>;

/** The caller's address, passed on so the engine's own rate limits count each phone, not our server. */
export interface ClientInfo {
  ip: string | null;
}

/**
 * The one door to the auth engine (smartapp-oop: a vendor behind an interface). Every method throws
 * ApiFailure with an AuthFailureCode. Swapping Supabase Auth for another engine touches one file.
 */
export interface AuthProvider {
  signInWithPassword(email: string, password: string, client: ClientInfo): Promise<AuthSession>;
  /**
   * Sign-up step 1 (T135): emails the 6-digit code, making the account the first time (no password yet).
   * The same answer whether or not the email has an account; nothing is signed in until the code is typed.
   */
  signUp(input: { email: string; fullName: string | null }, client: ClientInfo): Promise<void>;
  verifySignupCode(email: string, code: string, client: ClientInfo): Promise<AuthSession>;
  /**
   * A member's 6-digit sign-in code (launch phase 6, D2): makes the account the first time. The code is
   * checked with verifySignupCode (Supabase's `email` type covers both).
   */
  sendEmailCode(email: string, client: ClientInfo): Promise<void>;
  resendSignupCode(email: string, client: ClientInfo): Promise<void>;
  /** Answers the same whether or not the email has an account (rule 12). */
  sendRecoveryCode(email: string, client: ClientInfo): Promise<void>;
  verifyRecoveryCode(email: string, code: string, client: ClientInfo): Promise<AuthSession>;
  setPassword(userId: string, password: string): Promise<void>;
  /**
   * An owner account the founder makes for a client (T88): confirmed, no password yet. The owner sets one
   * with a 6-digit code (sendRecoveryCode). Answers the new user's id; email_taken when it exists.
   */
  createOwnerAccount(email: string, fullName: string): Promise<string>;
  /** Deletes an account the founder just made when its shop could not be made (S10). */
  deleteAccount(userId: string): Promise<void>;
  /** The account's email, for the owner's alerts (launch phase 5); null when the account is gone. */
  getUserEmail(userId: string): Promise<string | null>;
  refresh(refreshToken: string, client: ClientInfo): Promise<AuthSession>;
  /** `local` ends this session, `others` every other one, `global` all of them. */
  signOut(accessToken: string, scope: 'local' | 'others' | 'global'): Promise<void>;
  /** For tokens our own check cannot verify (a project still on a shared JWT secret). */
  getUser(accessToken: string): Promise<AuthUser | null>;
  /** Whether the account has a set-up authenticator app (Super Admin's second step, T118 Q16). */
  hasTotp(userId: string): Promise<boolean>;
  /**
   * Starts setting up an authenticator app for this login. Any half-done setup is dropped first; refused
   * (not_allowed) once a set-up app exists, so a stolen password can never add its own.
   */
  enrollTotp(userId: string, accessToken: string): Promise<TotpSetup>;
  /** Checks the app's 6-digit code; answers the same login raised to the second step (aal2). */
  verifyTotp(userId: string, accessToken: string, code: string): Promise<AuthSession>;
}

export interface TotpSetup {
  factorId: string;
  // The otpauth:// link the authenticator app's QR carries.
  uri: string;
  secret: string;
}

export const AUTH_PROVIDER = Symbol('AUTH_PROVIDER');

export type { ErrorCode };
