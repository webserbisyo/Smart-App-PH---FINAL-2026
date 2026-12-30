// Every page of both apps in one list (decision T98): /kit/routes shows it, and the UI scan in CI
// (tooling/e2e/ui-scan.e2e.ts) opens each page marked `scan`. Plain data, no React, so tooling can read it.
// Add a line here when a page is added; the scan then covers it.

export interface CatalogRoute {
  /** The route as the router writes it ($param for a value). */
  readonly path: string;
  /** A real address to open, with sample values for any $param. Missing when it needs a value we don't have. */
  readonly open?: string;
  readonly label: string;
  /** Opened by the UI scan in CI. Redirects and pages that need a one-off value are left out. */
  readonly scan: boolean;
  readonly note?: string;
}

/** Dashboard pages for a shop owner (signed in as a demo shop owner). */
export const DASHBOARD_ROUTES: readonly CatalogRoute[] = [
  { path: '/', open: '/', label: 'Home', scan: true },
  { path: '/orders', open: '/orders', label: 'Orders', scan: true },
  { path: '/orders/$orderId', label: 'Order (opens on Orders)', scan: false, note: 'Redirect' },
  { path: '/orders/new', open: '/orders/new', label: 'New order', scan: true },
  {
    path: '/orders/$orderId/edit',
    label: 'Edit order',
    scan: false,
    note: 'Needs an open order id; opened from the order panel',
  },
  { path: '/messages', open: '/messages', label: 'Messages', scan: true },
  {
    path: '/messages/$orderId',
    label: 'One message',
    scan: false,
    note: 'Needs an open order id; a laptop opens the first one by itself',
  },
  {
    path: '/sales',
    open: '/sales?mock=pro',
    label: 'Sales (T233)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/sales/items', open: '/sales/items?mock=pro', label: 'Sales: items (T233)', scan: true },
  { path: '/sales/team', open: '/sales/team?mock=pro', label: 'Sales: team (T233)', scan: true },
  { path: '/sales/money', open: '/sales/money?mock=pro', label: 'Sales: money (T233)', scan: true },
  {
    path: '/team',
    open: '/team?mock=pro',
    label: 'Team: people and devices (T227)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/team/jobs', open: '/team/jobs?mock=pro', label: 'Team: jobs (T227)', scan: true },
  {
    path: '/team/drawers',
    open: '/team/drawers?mock=pro',
    label: 'Team: cash drawers (T232)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  {
    path: '/drawer',
    open: '/drawer?mock=pro',
    label: 'My drawer (T232)',
    scan: true,
    note: 'What the owner sees while a cashier’s drawer is open; a cashier has it in the menu',
  },
  {
    path: '/team/activity',
    open: '/team/activity?mock=pro',
    label: 'Team activity',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  {
    path: '/',
    open: '/?mock=pro-ask',
    label: 'Home while a cashier waits for a yes (T230)',
    scan: true,
    note: 'The question opens by itself; Home keeps it, and the money to send, under it',
  },
  {
    path: '/orders',
    open: '/orders?mock=pro&order=kanto-smash-o-11',
    label: 'An order with a senior discount (T231)',
    scan: true,
    note: 'Only a shop on Pro gives one: opens Starter and Pro without ?mock=pro',
  },
  {
    path: '/kitchen',
    open: '/kitchen?mock=pro',
    label: 'Kitchen or packing screen (T228)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/more', open: '/more', label: 'Your shop (phones)', scan: true },
  { path: '/catalog', open: '/catalog', label: 'Menu', scan: true },
  { path: '/catalog/categories', open: '/catalog/categories', label: 'Categories', scan: true },
  { path: '/catalog/add-ons', open: '/catalog/add-ons', label: 'Add-ons', scan: true },
  { path: '/catalog/variants', open: '/catalog/variants', label: 'Variants', scan: true },
  {
    path: '/catalog/stock',
    open: '/catalog/stock?mock=pro',
    label: 'Stock counts (T235)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/catalog/new', open: '/catalog/new', label: 'New item', scan: true },
  {
    path: '/catalog/$itemId',
    open: '/catalog/ks-classic-smash',
    label: 'Edit item',
    scan: true,
    note: 'Kanto Smash item',
  },
  { path: '/members', open: '/members', label: 'Members', scan: true },
  { path: '/members/insights', open: '/members/insights', label: 'Members insights', scan: true },
  { path: '/members/stamp-card', open: '/members/stamp-card', label: 'Stamp card', scan: true },
  {
    path: '/members/vouchers',
    open: '/members/vouchers?mock=pro',
    label: 'Vouchers (T241)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/members/news', open: '/members/news', label: 'News', scan: true },
  { path: '/members/news/new', open: '/members/news/new', label: 'Write news', scan: true },
  { path: '/members/news/$newsId', label: 'One news', scan: false, note: 'Needs a news id' },
  { path: '/members/claims', open: '/members/claims', label: 'Claims', scan: true },
  {
    path: '/members/$customerId',
    label: 'Member (opens on Members)',
    scan: false,
    note: 'Redirect',
  },
  { path: '/m/$code', label: 'Find a member by card code', scan: false, note: 'Needs a card code' },
  { path: '/insights', label: 'Insights (opens Home trends)', scan: false, note: 'Redirect' },
  { path: '/settings', open: '/settings', label: 'Settings', scan: true },
  { path: '/settings/shop', open: '/settings/shop', label: 'Shop details', scan: true },
  { path: '/settings/hours', open: '/settings/hours', label: 'Hours', scan: true },
  { path: '/settings/ordering', open: '/settings/ordering', label: 'Ordering', scan: true },
  { path: '/settings/delivery', open: '/settings/delivery', label: 'Delivery', scan: true },
  { path: '/settings/payments', open: '/settings/payments', label: 'Payments', scan: true },
  {
    path: '/settings/receipt',
    open: '/settings/receipt?mock=pro',
    label: 'Receipt and printer (T234)',
    scan: true,
    note: 'Only a shop on Pro: opens Starter and Pro without ?mock=pro',
  },
  { path: '/settings/account', open: '/settings/account', label: 'Account', scan: true },
  {
    path: '/settings/notifications',
    open: '/settings/notifications',
    label: 'Notifications',
    scan: true,
  },
  { path: '/settings/plan', open: '/settings/plan', label: 'Plan', scan: true },
  {
    path: '/settings/pro',
    open: '/settings/pro?mock=pro-open',
    label: 'Starter and Pro',
    scan: true,
    note: 'Only a shop that can move to Pro: opens Plan without ?mock=pro-open',
  },
  {
    path: '/settings/devices',
    open: '/settings/devices',
    label: 'Devices',
    scan: true,
    note: 'Selling without internet: off on sample data unless ?mock=offline-sales',
  },
  { path: '/settings/storage', open: '/settings/storage', label: 'Storage', scan: true },
  { path: '/settings/app', open: '/settings/app', label: 'Get the app', scan: true },
  { path: '/editor', open: '/editor', label: 'App editor', scan: true },
];

/** Dashboard pages for the platform admin (signed in as the demo admin). */
export const ADMIN_ROUTES: readonly CatalogRoute[] = [
  { path: '/admin', open: '/admin', label: 'Admin home', scan: true },
  { path: '/admin/shops', open: '/admin/shops', label: 'Shops', scan: true },
  { path: '/admin/messages', open: '/admin/messages', label: 'Messages', scan: true },
  { path: '/admin/payments', open: '/admin/payments', label: 'Payments', scan: true },
  { path: '/admin/tracking', open: '/admin/tracking', label: 'Tracking', scan: true },
  { path: '/admin/offline', open: '/admin/offline', label: 'Offline phones', scan: true },
  { path: '/admin/setup', open: '/admin/setup', label: 'Setup', scan: true },
  {
    path: '/second-step',
    label: 'Second step (authenticator code)',
    scan: false,
    note: 'Only on the API with the second step on; sample data goes straight to Super Admin',
  },
];

/** Dashboard pages for someone signed out. */
export const GUEST_ROUTES: readonly CatalogRoute[] = [
  { path: '/login', open: '/login', label: 'Sign in', scan: true },
  { path: '/signup', open: '/signup', label: 'Sign up', scan: true },
  { path: '/forgot', open: '/forgot', label: 'Forgot password', scan: true },
  {
    path: '/lock',
    label: 'Lock screen (T227)',
    scan: false,
    note: 'Team › Devices › Use this device on a Pro shop',
  },
  {
    path: '/join',
    open: '/join',
    label: 'A new device’s link (T227)',
    scan: true,
    note: 'Without a code it says the link is over',
  },
  { path: '/logout', label: 'Sign out', scan: false, note: 'Signs out, then opens Sign in' },
];

/** Our own storefront pages outside any shop. */
export const PLATFORM_ROUTES: readonly CatalogRoute[] = [
  { path: '/', open: '/', label: 'Platform page', scan: true },
  { path: '/samples', open: '/samples', label: 'Sample shops (T109)', scan: true },
  { path: '/plans', open: '/plans', label: 'Starter plan (T168)', scan: true },
  { path: '/terms', open: '/terms', label: 'Terms of service (T165)', scan: true },
  {
    path: '/privacy',
    open: '/privacy',
    label: 'Privacy notice for shop owners (T165)',
    scan: true,
  },
];

/** Storefront pages inside one shop; each path follows /<shop slug>. */
export const STOREFRONT_ROUTES: readonly CatalogRoute[] = [
  { path: '', open: '', label: 'Shop home', scan: true },
  { path: '/menu', open: '/menu', label: 'Menu', scan: true },
  { path: '/checkout', open: '/checkout', label: 'Checkout', scan: true },
  { path: '/orders', open: '/orders', label: 'My orders', scan: true },
  { path: '/rewards', open: '/rewards', label: 'Rewards', scan: true },
  { path: '/account', open: '/account', label: 'Account', scan: true },
  { path: '/join', open: '/join', label: 'Join (become a member)', scan: true },
  { path: '/app', open: '/app', label: 'Get the app (welcome stamp steps)', scan: true },
  { path: '/privacy', open: '/privacy', label: 'Privacy', scan: true },
  { path: '/o/[token]', label: 'Receipt link', scan: false, note: 'Needs an order link' },
  {
    path: '/preview',
    label: 'Owner preview',
    scan: false,
    note: 'Opened from the dashboard editor',
  },
  { path: '/[...rest]', open: '/no-such-page', label: 'Not found', scan: true },
];

/** The two demo shops the scan opens: one food, one retail (AGENTS: check both kinds). */
export const SCAN_SHOPS = ['kanto-smash', 'tala-apparel'] as const;
