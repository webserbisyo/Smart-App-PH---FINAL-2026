// Vouchers (T241): a code that takes something off one order. Their own file, so shop pages load them only at checkout.
import { z } from 'zod';
import { CentavosSchema, IdSchema, IsoDateTimeSchema, MediaRefSchema } from './common.js';

export const VOUCHER_KINDS = ['pesos', 'percent', 'item', 'delivery'] as const;
export const VoucherKindEnum = z.enum(VOUCHER_KINDS);
export type VoucherKind = z.infer<typeof VoucherKindEnum>;

/** Everyone, members only, or anyone on their first order at this shop. */
export const VOUCHER_WHO = ['all', 'members', 'first'] as const;
export const VoucherWhoEnum = z.enum(VOUCHER_WHO);
export type VoucherWho = z.infer<typeof VoucherWhoEnum>;

export const VOUCHER_CODE_MIN = 3;
export const VOUCHER_CODE_MAX = 12;
export const VOUCHER_MONEY_MAX = 10_000_000;
export const VOUCHER_TOTAL_MAX = 100_000;

/** A code the one way it is saved: "kanto 50" is KANTO50. */
export const voucherCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const VoucherCodeSchema = z
  .string()
  .max(40)
  .transform(voucherCode)
  .pipe(z.string().min(VOUCHER_CODE_MIN).max(VOUCHER_CODE_MAX));

const Money = CentavosSchema.min(100).max(VOUCHER_MONEY_MAX);
const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What it gives. A percent always says the most it takes off. */
export const VoucherGivesSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('pesos'), amount: Money }).strict(),
  z
    .object({ kind: z.literal('percent'), percent: z.number().int().min(1).max(100), most: Money })
    .strict(),
  z.object({ kind: z.literal('item'), itemId: IdSchema, variantId: IdSchema }).strict(),
  z.object({ kind: z.literal('delivery') }).strict(),
]);
export type VoucherGives = z.infer<typeof VoucherGivesSchema>;

const limits = {
  // What the items must cost, the delivery fee not counted.
  minOrder: CentavosSchema.max(VOUCHER_MONEY_MAX),
  who: VoucherWhoEnum,
  // How often one person, and everyone together; null has no end.
  eachMax: z.number().int().min(1).max(100).nullable(),
  totalMax: z.number().int().min(1).max(VOUCHER_TOTAL_MAX).nullable(),
  // The last day it works, in Manila.
  lastDay: DaySchema.nullable(),
};

/** What the owner sends to make or change one. */
export const VoucherInputSchema = z
  .object({ code: VoucherCodeSchema, gives: VoucherGivesSchema, ...limits })
  .strict();
export type VoucherInput = z.infer<typeof VoucherInputSchema>;

/** A voucher as the price check needs it. */
export const VoucherSchema = z.object({
  id: IdSchema,
  code: z.string().min(1),
  gives: VoucherGivesSchema,
  // "₱50 off", "Free Iced Latte".
  title: z.string().min(1).max(60),
  ...limits,
  on: z.boolean(),
});
export type Voucher = z.infer<typeof VoucherSchema>;

/** One on the owner's page: how it does so far. */
export const OwnerVoucherSchema = VoucherSchema.extend({
  photo: MediaRefSchema.nullable(),
  used: z.number().int().min(0),
  // What its orders came to, and what the shop gave.
  sales: CentavosSchema,
  gave: CentavosSchema,
  // The most it can still cost in all; null when it has no end.
  most: CentavosSchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type OwnerVoucher = z.infer<typeof OwnerVoucherSchema>;

export const VoucherUseSchema = z.object({
  orderId: IdSchema,
  orderNo: z.number().int().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  total: CentavosSchema,
  saved: CentavosSchema,
  at: IsoDateTimeSchema,
});
export type VoucherUse = z.infer<typeof VoucherUseSchema>;

export const OwnerVouchersSchema = z.object({
  vouchers: z.array(OwnerVoucherSchema),
  // The last orders with one, newest first.
  lately: z.array(VoucherUseSchema),
});
export type OwnerVouchers = z.infer<typeof OwnerVouchersSchema>;

/** One a member can pick at checkout without typing. */
export const MemberVoucherSchema = VoucherSchema.pick({
  id: true,
  code: true,
  gives: true,
  title: true,
  minOrder: true,
  lastDay: true,
}).extend({ photo: MediaRefSchema.nullable() });
export type MemberVoucher = z.infer<typeof MemberVoucherSchema>;
export const MemberVouchersSchema = z.array(MemberVoucherSchema);
