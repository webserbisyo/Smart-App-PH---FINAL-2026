import { z } from 'zod';

/** What the QR at the bottom of a printed receipt opens. Mirrored by the receipt_settings_qr_known CHECK. */
export const RECEIPT_QRS = ['app', 'review', 'facebook', 'none'] as const;
export const ReceiptQrEnum = z.enum(RECEIPT_QRS);
export type ReceiptQr = z.infer<typeof ReceiptQrEnum>;

/** Two to three lines on the small paper. */
export const RECEIPT_LINE_MAX = 80;

/** What the shop's printed receipt shows (T234). An empty last line prints nothing. */
export const ReceiptLookSchema = z.object({
  logo: z.boolean(),
  address: z.boolean(),
  served: z.boolean(),
  stamps: z.boolean(),
  qr: ReceiptQrEnum,
  lastLine: z.string().trim().max(RECEIPT_LINE_MAX),
});
export type ReceiptLook = z.infer<typeof ReceiptLookSchema>;

/**
 * The look and the shop's own facts it prints, so a cashier's tablet needs one read. A fact the shop did not fill in, or
 * hides from customers, is empty here, and the receipt leaves it out whatever the look says.
 */
export const ReceiptSettingsSchema = z.object({
  look: ReceiptLookSchema,
  address: z.string().nullable(),
  reviewUrl: z.string().nullable(),
  facebookUrl: z.string().nullable(),
});
export type ReceiptSettings = z.infer<typeof ReceiptSettingsSchema>;

export const SaveReceiptInputSchema = ReceiptLookSchema.strict();
export type SaveReceiptInput = z.infer<typeof SaveReceiptInputSchema>;
