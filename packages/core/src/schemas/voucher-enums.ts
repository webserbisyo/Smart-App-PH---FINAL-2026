// The closed lists of vouchers (T241), apart from their schemas: an order names them, and every shop page loads orders.
import { z } from 'zod';

export const VOUCHER_KINDS = ['pesos', 'percent', 'item', 'delivery'] as const;
export const VoucherKindEnum = z.enum(VOUCHER_KINDS);
export type VoucherKind = z.infer<typeof VoucherKindEnum>;

/** Why a code does not work on an order; the same words are error codes. */
export const VOUCHER_PROBLEMS = [
  'voucher_unknown',
  'voucher_ended',
  'voucher_all_used',
  'voucher_members',
  'voucher_first',
  'voucher_who',
  'voucher_once',
  'voucher_min',
  'voucher_item',
  'voucher_delivery',
  'voucher_alone',
] as const;
export type VoucherProblem = (typeof VOUCHER_PROBLEMS)[number];

export const isVoucherProblem = (code: string): code is VoucherProblem =>
  VOUCHER_PROBLEMS.some((c) => c === code);

/** The voucher's problem out of everything a price check found. */
export function voucherProblemOf<P extends { code: string; amount: number | null }>(
  problems: readonly P[],
): (P & { code: VoucherProblem }) | null {
  for (const problem of problems) {
    const { code } = problem;
    if (isVoucherProblem(code)) return { ...problem, code };
  }
  return null;
}
