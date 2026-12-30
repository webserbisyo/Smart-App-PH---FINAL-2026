// Which pages a job may open (T227). A page that is not in the list is the owner's alone, so a new page is never
// open to the team by accident. The API checks each call again.
import { roleAllows, type Permission, type StaffRole } from '@smartapp/core';

// The first match counts, so a page under another one comes before it. `*` is one part of the address.
const PAGES: readonly (readonly [path: string, needs: Permission])[] = [
  ['/', 'sales:view'],
  ['/orders/new', 'orders:sell'],
  ['/orders/*/edit', 'orders:sell'],
  // An old link to one order, from an alert.
  ['/orders/*', 'orders:view'],
  ['/orders', 'orders:view'],
  ['/messages', 'orders:view'],
  ['/messages/*', 'orders:view'],
  ['/members', 'members:serve'],
  ['/members/claims', 'members:serve'],
  ['/m/*', 'members:serve'],
  ['/sales', 'sales:view'],
  ['/sales/items', 'sales:view'],
  ['/sales/team', 'sales:view'],
  ['/sales/money', 'sales:view'],
  ['/team/activity', 'sales:view'],
  ['/team/drawers', 'sales:view'],
  ['/drawer', 'drawer:work'],
  ['/kitchen', 'board:work'],
  ['/catalog/stock', 'stock:manage'],
];

const parts = (path: string) => path.split('/').filter(Boolean);

function matches(path: string, pathname: string): boolean {
  const want = parts(path);
  const have = parts(pathname);
  return want.length === have.length && want.every((part, i) => part === '*' || part === have[i]);
}

export function mayOpen(job: StaffRole, pathname: string): boolean {
  if (job === 'owner') return true;
  const page = PAGES.find(([path]) => matches(path, pathname));
  return page !== undefined && roleAllows(job, page[1]);
}

/** The first page after a PIN, and where a page that is not theirs sends them. */
export const JOB_HOME = {
  owner: '/',
  manager: '/',
  cashier: '/orders/new',
  kitchen: '/kitchen',
} as const satisfies Record<StaffRole, string>;
