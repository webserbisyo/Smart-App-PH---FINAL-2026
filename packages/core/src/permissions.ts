// What a route needs (decision T116). Every NestJS route carries @Public() or @Can(one of these); the API
// checks it after it finds the caller's shop in tenant_members, or in the staff login's own row (T227), never in
// the URL or body (rule 12). The dashboard hides what a job can't do with the same list; the API always decides.
import { z } from 'zod';
import type { StaffRole } from './schemas/enums.js';

export const PERMISSIONS = [
  // Signed in with an email; no shop needed (my session, sign-up's last step, my shop or null).
  'account',
  // Read the owner's own pages (Settings, Plan, Storage, Set up your shop).
  'shop:view',
  // Change Settings (shop facts, hours, ordering, delivery, payments, storage) and the plan.
  'settings:manage',
  // The storefront's look: My App.
  'editor:manage',
  // Upload, list and delete the shop's files.
  'files:manage',
  // Read the menu, for New order.
  'menu:view',
  // Change the menu: categories, items, add-ons, variants, samples (launch phase 4, T117).
  'menu:manage',
  // Read orders, the calendar, payment photos and chats.
  'orders:view',
  // New order, Edit order, steps, payments, give backs and cancels.
  'orders:sell',
  // The kitchen or packing screen: what to make, ticks and Ready. No money and no phone numbers (T228).
  'board:work',
  // "What ran out?": mark an item or a size sold out for today, and bring it back (T228).
  'menu:sold_out',
  // Busy for a while, pause and open again: whoever runs the day has to stop orders in a rush (T227).
  'orders:pause',
  // Booking rules.
  'orders:rules',
  // Say yes or no to a payment photo.
  'payments:check',
  // Say yes or no when a cashier asks to give back more than they may alone (T230).
  'asks:answer',
  // My drawer: count the cash at the start and the end, take cash out or put it in (T232).
  'drawer:work',
  // Stock: count what is there, and add what came in (T235).
  'stock:manage',
  // Find or add a member, stamps and prizes at the counter.
  'members:serve',
  // The card's settings, News, a member's details and PIN, removing a member (phase 6, T117).
  'members:manage',
  // Home's totals and Activity: who did what, and the money that went out (T226).
  'sales:view',
  // People, their PINs, the shop's devices and the cashier's limit (T227).
  'team:manage',
  // New order with no internet, on the owner's own phone (T177).
  'offline:sell',
  // The founder's Super Admin (an app_metadata flag on the account, never a shop role).
  'platform:admin',
] as const;

export const PermissionEnum = z.enum(PERMISSIONS);
export type Permission = z.infer<typeof PermissionEnum>;

const CASHIER = [
  'menu:view',
  'orders:view',
  'orders:sell',
  'menu:sold_out',
  'drawer:work',
  'members:serve',
] as const satisfies readonly Permission[];

// Nothing but the board (T228): a kitchen login never gets a price, a mobile number or an address.
const KITCHEN = ['board:work', 'menu:sold_out'] as const satisfies readonly Permission[];

const MANAGER = [
  ...CASHIER,
  'board:work',
  'orders:pause',
  'payments:check',
  'asks:answer',
  'stock:manage',
  'sales:view',
] as const satisfies readonly Permission[];

const JOB_PERMISSIONS: Readonly<Record<StaffRole, readonly Permission[]>> = {
  cashier: CASHIER,
  kitchen: KITCHEN,
  manager: MANAGER,
  owner: [
    ...MANAGER,
    'account',
    'shop:view',
    'settings:manage',
    'editor:manage',
    'files:manage',
    'menu:manage',
    'orders:rules',
    'members:manage',
    'team:manage',
    'offline:sell',
  ],
};

/** True when this job may do this. `platform:admin` never comes from a job. */
export function roleAllows(role: StaffRole, permission: Permission): boolean {
  return JOB_PERMISSIONS[role].includes(permission);
}

/**
 * The job a PIN login works as. An owner who taps their face on the team's tablet gets what a manager gets: four
 * numbers typed at a counter are easy to see, so Settings, My App, prices, Team and the plan need their email.
 */
export function pinRole(role: StaffRole): StaffRole {
  return role === 'owner' ? 'manager' : role;
}

/** Permissions that need the caller's shop (everything except `account` and `platform:admin`). */
export function needsShop(permission: Permission): boolean {
  return permission !== 'account' && permission !== 'platform:admin';
}
