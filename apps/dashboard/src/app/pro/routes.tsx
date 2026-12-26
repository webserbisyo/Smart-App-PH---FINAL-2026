import { lazyRouteComponent } from '@tanstack/react-router';

// PROTOTYPE pages of the Pro plan. They open on sample data only (router.tsx).
export const SalesOverviewScreen = lazyRouteComponent(
  () => import('../../features/sales/screens/overview.js'),
  'SalesOverviewScreen',
);
export const SalesItemsScreen = lazyRouteComponent(
  () => import('../../features/sales/screens/items.js'),
  'SalesItemsScreen',
);
export const SalesTeamScreen = lazyRouteComponent(
  () => import('../../features/sales/screens/team.js'),
  'SalesTeamScreen',
);
export const SalesMoneyScreen = lazyRouteComponent(
  () => import('../../features/sales/screens/money.js'),
  'SalesMoneyScreen',
);
export const TeamPeopleScreen = lazyRouteComponent(
  () => import('../../features/team/screens/people.js'),
  'TeamPeopleScreen',
);
export const TeamActivityScreen = lazyRouteComponent(
  () => import('../../features/team/screens/activity.js'),
  'TeamActivityScreen',
);
export const TeamDrawersScreen = lazyRouteComponent(
  () => import('../../features/team/screens/drawers.js'),
  'TeamDrawersScreen',
);
export const TeamJobsScreen = lazyRouteComponent(
  () => import('../../features/team/screens/jobs.js'),
  'TeamJobsScreen',
);
export const ShiftScreen = lazyRouteComponent(
  () => import('../../features/shift/screen.js'),
  'ShiftScreen',
);
export const StockScreen = lazyRouteComponent(
  () => import('../../features/catalog/screens/stock.js'),
  'CatalogStockScreen',
);
export const VouchersScreen = lazyRouteComponent(
  () => import('../../features/members/screens/vouchers.js'),
  'VouchersScreen',
);
export const ReceiptScreen = lazyRouteComponent(
  () => import('../../features/settings/pro/receipt-screen.js'),
  'ReceiptSettingsScreen',
);
export const ProFeaturesScreen = lazyRouteComponent(
  () => import('../../features/settings/pro/pro-screen.js'),
  'ProFeaturesScreen',
);
export const KitchenScreen = lazyRouteComponent(
  () => import('../../features/kitchen/screen.js'),
  'KitchenScreen',
);
