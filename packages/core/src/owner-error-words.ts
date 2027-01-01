// Error words only an owner or Super Admin can meet, and errorWords() for every code. Shop pages use
// shopErrorWords() instead: these are half of all error text, and their JavaScript has a budget (T31, T216).
import type { ErrorCode } from './errors.js';
import { shopErrorWords, type ShopErrorCode } from './shop-error-words.js';

const OWNER_ERRORS: Record<Exclude<ErrorCode, ShopErrorCode>, string> = {
  not_paid: 'This order is not paid yet. Record or approve the payment first.',
  payment_not_pending: 'This payment was already checked. Refresh to see it.',
  plan_payment_waiting: 'We are still checking your payment. You can change your plan right after.',
  plan_changed: 'Your plan changed. Refresh, then check the amount again.',
  plan_void_newer: 'A later move to Pro used these days. Void that payment first, then this one.',
  stamp_cap_reached: 'You already changed this member’s stamps 3 times today. Try again tomorrow.',
  stamp_recent:
    'This member got a stamp less than 2 minutes ago. Give another only if they bought again.',
  stamp_card_off: 'New stamps are stopped. Turn the stamp card on in Stamp card first.',
  undo_expired: 'Too late to undo. Use Adjust to fix the stamps.',
  claim_not_pending: 'This claim was already handled. Refresh to see it.',
  recall_expired: 'The recall window passed. You can still update or cancel the order if needed.',
  reschedule_not_allowed:
    'This order cannot be rescheduled. Only placed or preparing pickup and delivery orders can be moved.',
  order_locked: 'This order can no longer be changed. Cancel it and make a new one if you need to.',
  proof_waiting: 'A payment photo is waiting. Check it first, then change the items.',
  order_changed:
    'This order changed on another phone. Load the newest, then make your change again.',
  device_revoked: 'This phone is off for offline sales. Turn it on in Settings.',
  category_not_empty: 'Move its items to another category first.',
  item_has_orders: 'This item has past orders. Hide it instead of removing.',
  variant_is_reward:
    'Customers get that option free, as a prize or with a voucher. Change that first, in Members.',
  item_is_reward:
    'Customers get this free, as a prize or with a voucher. Change that first, in Members.',
  slug_taken: 'That shop link is taken. Try another one.',
  link_wait:
    'You changed your link less than 30 days ago. Message us if you need it changed sooner.',
  link_full: 'You have used all your link changes. Message us to change it again.',
  slug_reserved: 'That shop link is kept for Smart App PH. Try another one.',
  slug_invalid: 'Use 3 to 40 small letters, numbers or dashes for the shop link.',
  already_has_shop: 'This account already has a shop. Log in to open it.',
  not_allowed: 'Your account can’t do this. Ask the shop owner.',
  ai_not_set: 'The AI reader has no key yet. Add GEMINI_API_KEY in Railway, or use a CSV sheet.',
  ai_busy: 'The free AI reader is full for now. Try again later, or use a CSV sheet.',
  ai_unreadable: 'Nothing could be read. Try a clearer photo, or type the menu as text.',
  plan_needed: 'This is part of Pro. See Settings, Starter and Pro.',
  staff_limit: 'Pro has 5 people. Turn one off first.',
  person_name_taken: 'Someone on your team has this name. Add a last name.',
  person_changed: 'This login changed on another device. Look at it again.',
  staff_pin_wrong: 'That PIN is not right.',
  staff_waiting: 'Too many tries. Wait 15 minutes, or ask the owner for a new PIN.',
  staff_pin_blocked: 'This PIN is off. Ask the owner for a new one.',
  device_unlinked: 'The owner logged this device out.',
  link_ended: 'This link was used or is too old. Ask the owner for a new one.',
  over_limit: 'This is more than you can give alone. Ask for a yes.',
  ask_waiting: 'Someone already asked about this order. Wait for that answer.',
  ask_ended: 'That question is over. Ask again.',
  drawer_open: 'Somebody opened the drawer already. Look at it again.',
  drawer_closed: 'Somebody closed this drawer already. Look at it again.',
  // A code typed at the counter shows voucherNo() with the details; these are for a race.
  voucher_unknown: 'There is no voucher with that code. Check the letters.',
  voucher_ended: 'This voucher is over. Take it off to go on.',
  voucher_all_used: 'This voucher is all used. Take it off to go on.',
  voucher_members: 'This voucher is for members. Pick the member first.',
  voucher_first: 'This voucher is for a first order.',
  voucher_who: 'This voucher needs a member or a mobile number.',
  voucher_once: 'This customer already used this voucher.',
  voucher_min: 'The order is too small for this voucher.',
  voucher_item: 'Add the free item to use this voucher.',
  voucher_delivery: 'This voucher is for delivery orders.',
  voucher_alone: 'One prize, voucher or discount for each order. Take the other one off.',
  voucher_code_taken: 'You already have a voucher with this code. Use another one.',
  voucher_locked: 'People used this voucher already, so only its last day and how many can change.',
  count_changed: 'One was sold while you counted. Look at the numbers again.',
  email_wait: 'One email a minute. Wait a little, then send it again.',
  email_limit: 'No more emails for today. Send the message, or let them scan.',
  email_not_sent: 'The email did not go out. Try again, or send the message.',
  email_login_needed: 'Only the owner can do this, with their email login.',
  export_not_ready: 'Your export is still being made. Try the download again in a minute.',
  cleanup_changed: 'The list changed since you looked. Check the new numbers and try again.',
  file_locked:
    'Some of these files are in use or on an open order, so they stay. Untick them and try again.',
  last_order_type: 'Keep at least one way to order on.',
  last_payment_method: 'Keep at least one way to pay on.',
  hours_overlap: 'Two opening times on the same day overlap. Fix the one marked in red.',
  draft_conflict:
    'Your draft was changed on another device. Load the newer one, or keep yours to save it again.',
  setup_incomplete: 'Finish every step under Go live on Home first, then ask again.',
  support_locked:
    'This is locked while you help as the owner. The owner can do it from their own login.',
  support_moved:
    'Help mode moved to another shop in another tab. Open Super Admin and start help for this shop again.',
  name_mismatch: "The name doesn't match. Type the shop's name exactly as shown.",
  approval_undo_expired:
    'Too late to undo: the 10 minutes passed. Write to the owner in the chat if something is wrong.',
  second_step_needed: 'Type the 6-digit code from your authenticator app to open Super Admin.',
  news_week_limit: '5 news a week is the most. Pick a later day.',
  news_day_limit: 'One news a day. Pick another day.',
  news_quiet_hours: 'News waits for 7 AM. Pick a time from 7 AM to 10 PM.',
  news_no_audience: 'No phones in that group get news. Pick another.',
  news_link_gone: 'That item is gone. Pick another link.',
  news_already_sent: 'It already went out. Copy it to send again.',
  member_phone_shared: 'Another member already uses this number.',
  member_email_linked: 'They log in with this email, so only they can change it.',
};

const isOwnerCode = (code: ErrorCode): code is keyof typeof OWNER_ERRORS => code in OWNER_ERRORS;

/** The words for any error code. Dashboard, API and sample data; shop pages use shopErrorWords. */
export function errorWords(code: ErrorCode): string {
  return isOwnerCode(code) ? OWNER_ERRORS[code] : shopErrorWords(code);
}
