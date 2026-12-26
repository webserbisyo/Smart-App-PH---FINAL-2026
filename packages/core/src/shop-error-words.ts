// Error words on a shop's pages. A code only the dashboard can meet gets the general words here.
import type { ErrorCode } from './errors.js';
import { words } from './words.js';

const E = words.errors;
const SHOP_ERRORS = {
  invalid_login: E.invalidLogin,
  email_taken: E.emailTaken,
  weak_password: E.weakPassword,
  invalid_code: E.invalidCode,
  code_expired: E.codeExpired,
  rate_limited: E.rateLimited,
  not_signed_in: E.notSignedIn,
  invalid_input: E.invalidInput,
  unknown: E.unknown,
  ...E.codes,
} as const;

export type ShopErrorCode = keyof typeof SHOP_ERRORS;

const isShopCode = (code: ErrorCode): code is ShopErrorCode => code in SHOP_ERRORS;

/** The words for an error on a shop page. */
export function shopErrorWords(code: ErrorCode): string {
  return isShopCode(code) ? SHOP_ERRORS[code] : E.unknown;
}
