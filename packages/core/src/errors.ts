import { z } from 'zod';
import { VOUCHER_PROBLEMS } from './schemas/voucher-enums.js';

export const ErrorCode = [
  'invalid_login',
  'email_taken',
  'weak_password',
  'invalid_code',
  'code_expired',
  'rate_limited',
  'not_signed_in',
  'invalid_input',
  'unknown',
  // No connection (the request never reached the server).
  'offline',
  // Storefront
  'shop_not_found',
  'shop_closed',
  'shop_busy',
  'fulfillment_unavailable',
  'payment_unavailable',
  'cod_not_allowed',
  'cod_limit',
  'pickup_time_invalid',
  'zone_required',
  'out_of_range',
  'item_unavailable',
  'out_of_stock',
  'invalid_options',
  'reward_unavailable',
  'reward_all_claimed',
  'reward_paused',
  'order_not_payable',
  'duplicate_reference',
  'too_many_proofs',
  'phone_in_use',
  'slot_unavailable',
  'stamps_insufficient',
  'preview_expired',
  'thread_rate_limited',
  // Orders and members (owner)
  'not_found',
  'invalid_transition',
  'not_paid',
  'payment_not_pending',
  'already_paid',
  'stamp_cap_reached',
  'stamp_recent',
  'stamp_card_off',
  'undo_expired',
  'claim_not_pending',
  'recall_expired',
  'reschedule_not_allowed',
  'slot_full',
  'notice_too_short',
  'daily_limit_reached',
  // New order and Edit order (T111)
  'order_locked',
  'proof_waiting',
  'order_changed',
  // An unpaid plan paused the shop, so New order waits for Pay (T174).
  'plan_paused',
  // Offline New order (T176): this phone was turned off for offline sales in Settings › Devices.
  'device_revoked',
  // Catalog (owner)
  'category_not_empty',
  'item_has_orders',
  'variant_is_reward',
  'item_is_reward',
  // Shop link and access (owner, T116)
  'slug_taken',
  'slug_reserved',
  'slug_invalid',
  // Changing the shop link (T263): a live shop waits 30 days between two changes, and keeps at most 10 old links.
  'link_wait',
  'link_full',
  'already_has_shop',
  'not_allowed',
  // Starter and Pro (T225): a payment is still being checked, the bill or plan moved on, and (Super Admin) a
  // payment whose days a later move to Pro already used.
  'plan_needed',
  'plan_payment_waiting',
  'plan_changed',
  'plan_void_newer',
  // Settings, storage and plan (owner)
  'storage_full',
  'file_not_image',
  'file_too_large',
  'export_not_ready',
  'cleanup_changed',
  'file_locked',
  'last_order_type',
  'last_payment_method',
  'hours_overlap',
  // Editor (owner)
  'draft_conflict',
  // Sign-up, going live and Super Admin (T88 to T91)
  'setup_incomplete',
  // Set up with AI (T254): no key on the server yet, today's free reads are used up, or nothing could be read.
  'ai_not_set',
  'ai_busy',
  'ai_unreadable',
  'support_locked',
  // Help mode moved to another shop in another tab (T134, audit M3).
  'support_moved',
  'name_mismatch',
  // Undo approval after its 10 minutes (T118 Q4)
  'approval_undo_expired',
  // Super Admin's second sign-in step (T118 Q16)
  'second_step_needed',
  // Push News (T106)
  'news_week_limit',
  'news_day_limit',
  'news_quiet_hours',
  'news_no_audience',
  'news_link_gone',
  'news_already_sent',
  // Welcome stamp after notifications (T141)
  'push_blocked',
  'push_not_reached',
  // The browser itself can't make a push address (private windows, some in-app browsers; 12-08).
  'push_unsupported',
  'welcome_phone_used',
  // The welcome stamp needs shop news ticked (T145)
  'welcome_needs_news',
  // Members added by the shop and PIN login (T216)
  'pin_login_failed',
  'pin_needs_code',
  'pin_too_easy',
  'pin_unavailable',
  'member_email_taken',
  'member_phone_shared',
  'member_email_linked',
  // A member changing their own mobile or PIN (T217)
  'pin_wrong',
  'confirm_needed',
  // Staff logins (T227)
  'staff_limit',
  'person_name_taken',
  'person_changed',
  'staff_pin_wrong',
  'staff_waiting',
  'staff_pin_blocked',
  'device_unlinked',
  'link_ended',
  'over_limit',
  'email_login_needed',
  // A team login link by email (T244)
  'email_wait',
  'email_limit',
  'email_not_sent',
  // A yes for big money (T230)
  'ask_waiting',
  'ask_ended',
  // The cash drawer (T232)
  'drawer_open',
  'drawer_closed',
  // Stock counts (T235)
  'few_left',
  'count_changed',
  // Vouchers (T241)
  ...VOUCHER_PROBLEMS,
  'voucher_code_taken',
  'voucher_locked',
] as const;

export const ErrorCodeEnum = z.enum(ErrorCode);
export type ErrorCode = z.infer<typeof ErrorCodeEnum>;

export const ApiErrorSchema = z.object({
  status: z.number(),
  code: ErrorCodeEnum,
  message: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
