import {
  createRootRoute,
  createRoute,
  createRouter,
  isNotFound,
  isRedirect,
  lazyRouteComponent,
  Outlet,
  redirect,
  type RouteComponent,
} from '@tanstack/react-router';
import {
  adminWords,
  membersWords,
  newOrderWords,
  newsWords,
  offlineWords,
  settingsWords,
  words,
} from '@smartapp/core';
import { errorCodeOf } from '@smartapp/data';
import { CatalogSearchSchema, NewItemSearchSchema } from '../features/catalog/tabs.js';
import { HomeSearchSchema } from '../features/home/search.js';
// Insights is hidden for launch (decision T69); its screen stays for later.
// import { InsightsScreen } from '../features/insights/screens/insights.js';
import { InsightsSearchSchema } from '../features/insights/tabs.js';
import { MessagesSearchSchema } from '../features/messages/search.js';
import { NewsComposeSearchSchema } from '../features/members/news-search.js';
import { MembersSearchSchema } from '../features/members/search.js';
import { NewOrderSearchSchema, OrdersSearchSchema } from '../features/orders/search.js';
import { AdminPaymentsSearchSchema, AdminShopsSearchSchema } from '../features/admin/search.js';
import { requireAdmin, requireSecondStepOwed } from './admin.js';
import { NotFoundPage } from './not-found.js';
import { offlineShellSession } from './offline/cold-start.js';
import { logoutBlocked } from './offline/unsent-count.js';
import { RouteError } from './route-error.js';
import { AdminShell } from './shell/admin-shell.js';
import { currentSupport } from './support.js';
import { rememberPreviousPath } from './back.js';
import {
  LoginSearchSchema,
  requireAuth,
  requireGuest,
  requireSignupOpen,
  signOut,
} from './guards.js';
import type { PageMeta } from './page-meta.js';
import { AppShell } from './shell/app-shell.js';
import {
  forgetShellSession,
  keepShellSession,
  keptShellSession,
  onShellSessionExpired,
  sameShellSession,
  shellSessionDue,
  type ShellSession,
} from './shell-session.js';
import { ShopContext, resolveShop } from './shop.js';
import { SalesSearchSchema } from '../features/sales/search.js';
import { TeamSearchSchema } from '../features/team/search.js';
import {
  KitchenScreen,
  ProFeaturesScreen,
  ReceiptScreen,
  SalesItemsScreen,
  SalesMoneyScreen,
  SalesOverviewScreen,
  SalesTeamScreen,
  ShiftScreen,
  StockScreen,
  TeamActivityScreen,
  TeamDrawersScreen,
  TeamJobsScreen,
  TeamPeopleScreen,
  VouchersScreen,
} from './pro/routes.js';

// Every page loads its own file when first opened (decision T110), so the first visit downloads only the
// shell and that page. Links preload the next page when hovered or touched (defaultPreload 'intent').
const ForgotScreen = lazyRouteComponent(
  () => import('../features/auth/screens/forgot.js'),
  'ForgotScreen',
);
const SecondStepScreen = lazyRouteComponent(
  () => import('../features/auth/screens/second-step.js'),
  'SecondStepScreen',
);
const LoginScreen = lazyRouteComponent(
  () => import('../features/auth/screens/login.js'),
  'LoginScreen',
);
const SignupScreen = lazyRouteComponent(
  () => import('../features/auth/screens/signup.js'),
  'SignupScreen',
);
const DemoMissingScreen = lazyRouteComponent(
  () => import('../features/auth/screens/demo-missing.js'),
  'DemoMissingScreen',
);
const CatalogAddOnsScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/add-ons.js'),
  'CatalogAddOnsScreen',
);
const CatalogCategoriesScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/categories.js'),
  'CatalogCategoriesScreen',
);
const CatalogItemScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/item-detail.js'),
  'CatalogItemScreen',
);
const CatalogItemsScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/items.js'),
  'CatalogItemsScreen',
);
const CatalogVariantsScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/variants.js'),
  'CatalogVariantsScreen',
);
const NewCatalogItemScreen = lazyRouteComponent(
  () => import('../features/catalog/screens/new-item.js'),
  'NewCatalogItemScreen',
);
const EditorScreen = lazyRouteComponent(
  () => import('../features/editor/screens/editor.js'),
  'EditorScreen',
);
const HomeScreen = lazyRouteComponent(
  () => import('../features/home/screens/home.js'),
  'HomeScreen',
);
const PrizeClaimsScreen = lazyRouteComponent(
  () => import('../features/members/screens/claims.js'),
  'PrizeClaimsScreen',
);
const FindMemberScreen = lazyRouteComponent(
  () => import('../features/members/screens/find-member.js'),
  'FindMemberScreen',
);
const MembersScreen = lazyRouteComponent(
  () => import('../features/members/screens/members.js'),
  'MembersScreen',
);
const MembersInsightsScreen = lazyRouteComponent(
  () => import('../features/members/screens/insights.js'),
  'MembersInsightsScreen',
);
const NewsComposeScreen = lazyRouteComponent(
  () => import('../features/members/screens/news-compose.js'),
  'NewsComposeScreen',
);
const NewsDetailScreen = lazyRouteComponent(
  () => import('../features/members/screens/news-detail.js'),
  'NewsDetailScreen',
);
const NewsScreen = lazyRouteComponent(
  () => import('../features/members/screens/news.js'),
  'NewsScreen',
);
const StampCardScreen = lazyRouteComponent(
  () => import('../features/members/screens/stamp-card.js'),
  'StampCardScreen',
);
const OrdersScreen = lazyRouteComponent(
  () => import('../features/orders/screens/orders.js'),
  'OrdersScreen',
);
const MessagesScreen = lazyRouteComponent(
  () => import('../features/messages/screens/messages.js'),
  'MessagesScreen',
);
const YourShopScreen = lazyRouteComponent(
  () => import('../features/shop-menu/screens/your-shop.js'),
  'YourShopScreen',
);
const NewOrderScreen = lazyRouteComponent(
  () => import('../features/orders/new-order/screen.js'),
  'NewOrderScreen',
);
const EditOrderScreen = lazyRouteComponent(
  () => import('../features/orders/new-order/screen.js'),
  'EditOrderScreen',
);
const AccountSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/account.js'),
  'AccountSettingsScreen',
);
const DevicesSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/devices.js'),
  'DevicesSettingsScreen',
);
const DeliverySettingsScreen = lazyRouteComponent(
  () => import('../features/settings/delivery/screen.js'),
  'DeliverySettingsScreen',
);
const HoursSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/hours/screen.js'),
  'HoursSettingsScreen',
);
const NotificationsSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/notifications.js'),
  'NotificationsSettingsScreen',
);
const OrderingSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/ordering.js'),
  'OrderingSettingsScreen',
);
const PaymentsSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/payments.js'),
  'PaymentsSettingsScreen',
);
const PlanSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/plan/screen.js'),
  'PlanSettingsScreen',
);
const SettingsIndexScreen = lazyRouteComponent(
  () => import('../features/settings/screens/settings-index.js'),
  'SettingsIndexScreen',
);
const SettingsLayout = lazyRouteComponent(
  () => import('../features/settings/screens/settings-layout.js'),
  'SettingsLayout',
);
const ShopSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/shop.js'),
  'ShopSettingsScreen',
);
const StorageSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/library/screen.js'),
  'StorageSettingsScreen',
);

const GetAppSettingsScreen = lazyRouteComponent(
  () => import('../features/settings/screens/get-app.js'),
  'GetAppSettingsScreen',
);

const s = words.screens;
const page = (title: PageMeta['title'], parent?: PageMeta['parent'], hideDock?: boolean) => ({
  page: { title, parent, hideDock },
});
const orders = { to: '/orders', title: () => s.orders.title } as const;
const catalog = { to: '/catalog', title: s.catalog.title } as const;
const messages = { to: '/messages', title: () => words.nav.messages } as const;
// Phones reach Menu and Settings from Your shop, so Back goes there (T192); a laptop has them in its menu.
const yourShop = { to: '/more', title: () => words.nav.yourShop } as const;
const fromYourShop = (title: PageMeta['title']) => ({ page: { title, phoneParent: yourShop } });
const members = { to: '/members', title: () => s.members.title } as const;
const news = { to: '/members/news', title: () => newsWords.tab } as const;
const settings = { to: '/settings', title: () => s.settings.title } as const;
const st = settingsWords.sectionTitles;

// A wrong link, and every Super Admin page for anyone else (rule 12), shows the same Not found.
const rootRoute = createRootRoute({ component: Outlet, notFoundComponent: NotFoundPage });

// Outside the shell.
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: LoginSearchSchema,
  beforeLoad: ({ search }) => requireGuest(search.sample, search.next),
  component: LoginPage,
});

function LoginPage() {
  const { next } = loginRoute.useSearch();
  return <LoginScreen next={next} />;
}

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  beforeLoad: () => requireSignupOpen(),
  component: SignupPage,
});

function SignupPage() {
  const { finishing } = signupRoute.useRouteContext();
  // A demo shop's login with no shop here is not a sign-up that stopped halfway: it gets a way out instead.
  if (finishing?.demoOwner) return <DemoMissingScreen email={finishing.email} />;
  return <SignupScreen finishing={finishing} />;
}

const forgotRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot',
  beforeLoad: () => requireGuest(),
  component: ForgotScreen,
});

// Super Admin's authenticator code (T118 Q16), outside the admin shell so nothing there loads first.
const secondStepRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/second-step',
  beforeLoad: async () => ({ claims: await requireSecondStepOwed() }),
  component: SecondStepPage,
});

function SecondStepPage() {
  const { claims } = secondStepRoute.useRouteContext();
  return <SecondStepScreen claims={claims} />;
}

const logoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/logout',
  // Sales still on this phone hold Log out (decision 11A): back Home, where the dialog says why.
  beforeLoad: () => {
    if (logoutBlocked()) throw redirect({ to: '/' });
    return signOut();
  },
  component: () => null,
});

// Full screen, outside the shell, but for the same signed-in owner and shop.
const editorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/editor',
  beforeLoad: async () => {
    const claims = await requireAuth();
    return { shop: await resolveShop(claims) };
  },
  component: EditorPage,
});

function EditorPage() {
  const { shop } = editorRoute.useRouteContext();
  return (
    <ShopContext value={shop}>
      <EditorScreen />
    </ShopContext>
  );
}

// The signed-in shell: without a session every page below redirects to /login.
async function loadShell(pathname: string): Promise<ShellSession> {
  try {
    const claims = await requireAuth(pathname);
    // The founder lands in Super Admin (T88) unless helping a shop or signed in with a demo shop.
    if (claims.isAdmin && !claims.demoShop && !currentSupport()) {
      throw redirect({ to: '/admin' });
    }
    const fresh: ShellSession = { claims, shop: await resolveShop(claims) };
    // Nothing changed: keep the same objects, so the shell and its pages don't redraw for nothing.
    const before = keptShellSession();
    const session = before && sameShellSession(before, fresh) ? before : fresh;
    keepShellSession(session);
    return session;
  } catch (error) {
    // No connection is not a sign-out (T158): keep working with the last copy; the offline bar says why.
    const last = keptShellSession();
    if (last && errorCodeOf(error) === 'offline') return last;
    // Opened with no signal on a phone that sells offline (T180): the login copy saved on the phone.
    if (errorCodeOf(error) === 'offline') {
      const copy = await offlineShellSession().catch(() => null);
      if (copy) {
        keepShellSession(copy);
        return copy;
      }
    }
    throw error;
  }
}

// The quiet check behind a kept copy (T158): a changed shop redraws the shell; a lost login goes to /login.
let rechecking = false;
function recheckShell(pathname: string): void {
  if (rechecking) return;
  rechecking = true;
  const before = keptShellSession();
  loadShell(pathname)
    .then((next) => {
      if (next !== before) void router.invalidate();
    })
    .catch((error: unknown) => {
      // Only a real answer (signed out, no shop, Super Admin) leaves; a failed call keeps the copy.
      if (isRedirect(error) || isNotFound(error)) {
        forgetShellSession();
        void router.invalidate();
      }
    })
    .finally(() => {
      rechecking = false;
    });
}

const shellRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'shell',
  // Only entering the shell asks the API; moving inside it (a tab, a filter, a search, the order panel)
  // uses the kept copy, so a tap never waits on the network (T158).
  beforeLoad: async ({ location, cause }) => {
    const kept = cause === 'enter' ? null : keptShellSession();
    if (kept) {
      if (shellSessionDue()) recheckShell(location.pathname);
      return kept;
    }
    return loadShell(location.pathname);
  },
  component: ShellLayout,
});

function ShellLayout() {
  const { claims, shop } = shellRoute.useRouteContext();
  return <AppShell claims={claims} shop={shop} />;
}

function shellPage<TPath extends string>(
  path: TPath,
  component: RouteComponent,
  meta: { page: PageMeta },
) {
  return createRoute({ getParentRoute: () => shellRoute, path, component, staticData: meta });
}

const homeRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/',
  validateSearch: HomeSearchSchema,
  component: HomeScreen,
  staticData: page(() => s.home.title),
});

const ordersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/orders',
  validateSearch: OrdersSearchSchema,
  component: OrdersScreen,
  staticData: page(() => s.orders.title),
});
// New order and Edit order (T111): full-screen, so the phone dock steps aside for the step bar.
const composerPage = (title: PageMeta['title']) => ({
  page: { title, parent: orders, hideDock: true, offlineSign: true },
});
const newOrderRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/orders/new',
  validateSearch: NewOrderSearchSchema,
  component: NewOrderScreen,
  staticData: composerPage(() => newOrderWords.title),
});
const editOrderRoute = shellPage(
  '/orders/$orderId/edit',
  EditOrderScreen,
  composerPage(() => newOrderWords.edit.button),
);
// Old order links (notifications, bookmarks) open the order panel on the Orders page (decision T54).
const orderRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/orders/$orderId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/orders', search: { order: params.orderId }, replace: true });
  },
  staticData: page(() => s.orders.title, orders),
});

// Messages (T192): the page draws the list and the open chat itself, so its child only holds the address.
const messagesRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/messages',
  validateSearch: MessagesSearchSchema,
  component: MessagesScreen,
  staticData: { page: { title: () => words.nav.messages, ownTop: true } },
});
const messageRoute = createRoute({
  getParentRoute: () => messagesRoute,
  path: '/$orderId',
  staticData: {
    page: {
      title: () => words.nav.messages,
      phoneParent: messages,
      hideDock: true,
      ownTop: true,
    },
  },
});

// Your shop (T192): what the owner's picture opens on a phone.
const moreRoute = shellPage(
  '/more',
  YourShopScreen,
  page(() => words.nav.yourShop, { to: '/', title: () => s.home.title }),
);

const catalogRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/catalog',
  validateSearch: CatalogSearchSchema,
  component: CatalogItemsScreen,
  staticData: fromYourShop(s.catalog.title),
});
const catalogCategoriesRoute = shellPage(
  '/catalog/categories',
  CatalogCategoriesScreen,
  fromYourShop(s.catalog.title),
);
const catalogAddOnsRoute = shellPage(
  '/catalog/add-ons',
  CatalogAddOnsScreen,
  fromYourShop(s.catalog.title),
);
const catalogVariantsRoute = shellPage(
  '/catalog/variants',
  CatalogVariantsScreen,
  fromYourShop(s.catalog.title),
);
const catalogNewRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/catalog/new',
  validateSearch: NewItemSearchSchema,
  component: NewCatalogItemScreen,
  staticData: page(s.catalog.newTitle, catalog, true),
});
// PROTOTYPE of the Pro plan.
const stockRoute = shellPage('/catalog/stock', StockScreen, page(s.catalog.title));
const vouchersRoute = shellPage(
  '/members/vouchers',
  VouchersScreen,
  page(() => s.members.title),
);
const catalogItemRoute = shellPage(
  '/catalog/$itemId',
  CatalogItemScreen,
  page(s.catalog.itemTitle, catalog, true),
);

const membersRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/members',
  validateSearch: MembersSearchSchema,
  component: MembersScreen,
  staticData: page(() => s.members.title),
});
const stampCardRoute = shellPage(
  '/members/stamp-card',
  StampCardScreen,
  page(() => s.members.title),
);
const claimsRoute = shellPage(
  '/members/claims',
  PrizeClaimsScreen,
  page(() => s.members.title),
);
// The numbers behind the stamp card (T194), off the People list.
const membersInsightsRoute = shellPage(
  '/members/insights',
  MembersInsightsScreen,
  page(() => s.members.title),
);
// Push News (T106): the News tab, writing news (full page, no dock) and one news with its results.
const newsRoute = shellPage(
  '/members/news',
  NewsScreen,
  page(() => s.members.title),
);
const newsNewRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/members/news/new',
  validateSearch: NewsComposeSearchSchema,
  component: NewsComposeScreen,
  staticData: page(() => newsWords.compose.title, news, true),
});
const newsOneRoute = shellPage(
  '/members/news/$newsId',
  NewsDetailScreen,
  page(() => newsWords.detail.title, news),
);
// Old member links open the member panel on the Members page (decision T57).
const memberRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/members/$customerId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/members', search: { member: params.customerId }, replace: true });
  },
  staticData: page(() => s.members.detailTitle, members),
});
// Member and prize QR codes open here (M13).
const findMemberRoute = shellPage(
  '/m/$code',
  FindMemberScreen,
  page(() => membersWords.find.title, members),
);

// Insights is hidden for launch (decision T69): old links and bookmarks open Home's sales for the same days
// (T83).
const insightsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/insights',
  validateSearch: InsightsSearchSchema,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/',
      search: { period: search.range === '30d' ? '30d' : '7d' },
      hash: 'sales',
      replace: true,
    });
  },
  // component: InsightsScreen,
  staticData: page(() => s.insights.title),
});

// PROTOTYPE of the Pro plan: its own pages, on sample data only (app/pro/use-pro.ts gates the menu).
const proPage = (title: string) => ({ page: { title: () => title, phoneParent: yourShop } });
function salesPage<TPath extends string>(path: TPath, component: RouteComponent) {
  return createRoute({
    getParentRoute: () => shellRoute,
    path,
    validateSearch: SalesSearchSchema,
    component,
    staticData: proPage('Sales'),
  });
}
const salesRoute = salesPage('/sales', SalesOverviewScreen);
const salesItemsRoute = salesPage('/sales/items', SalesItemsScreen);
const salesTeamRoute = salesPage('/sales/team', SalesTeamScreen);
const salesMoneyRoute = salesPage('/sales/money', SalesMoneyScreen);
const teamRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/team',
  validateSearch: TeamSearchSchema,
  component: TeamPeopleScreen,
  staticData: proPage('Team'),
});
const teamActivityRoute = shellPage('/team/activity', TeamActivityScreen, proPage('Team'));
const teamDrawersRoute = shellPage('/team/drawers', TeamDrawersScreen, proPage('Team'));
const teamJobsRoute = shellPage('/team/jobs', TeamJobsScreen, proPage('Team'));
const shiftRoute = shellPage('/shift', ShiftScreen, { page: { title: () => 'My drawer' } });
// Full screen, outside the shell, like My App.
const kitchenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/kitchen',
  beforeLoad: async () => {
    const claims = await requireAuth();
    return { shop: await resolveShop(claims) };
  },
  component: KitchenPage,
});

function KitchenPage() {
  const { shop } = kitchenRoute.useRouteContext();
  return (
    <ShopContext value={shop}>
      <KitchenScreen />
    </ShopContext>
  );
}

const settingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/settings',
  component: SettingsLayout,
  // A laptop draws Settings as two panes with their own title rows (T194).
  staticData: {
    page: { title: () => s.settings.title, phoneParent: yourShop, ownTop: true },
  },
});

function settingsPage<TPath extends string>(path: TPath, component: RouteComponent, title: string) {
  return createRoute({
    getParentRoute: () => settingsRoute,
    path,
    component,
    staticData: { page: { title: () => title, parent: settings, ownTop: true } },
  });
}

const settingsIndexRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/',
  component: SettingsIndexScreen,
});

const settingsChildren = [
  settingsIndexRoute,
  settingsPage('/shop', ShopSettingsScreen, st.shop),
  settingsPage('/hours', HoursSettingsScreen, st.hours),
  settingsPage('/ordering', OrderingSettingsScreen, st.ordering),
  settingsPage('/delivery', DeliverySettingsScreen, st.delivery),
  settingsPage('/payments', PaymentsSettingsScreen, st.payments),
  settingsPage('/account', AccountSettingsScreen, st.account),
  settingsPage('/notifications', NotificationsSettingsScreen, st.notifications),
  settingsPage('/devices', DevicesSettingsScreen, offlineWords.devices.sectionTitle),
  settingsPage('/plan', PlanSettingsScreen, st.plan),
  settingsPage('/storage', StorageSettingsScreen, st.storage),
  settingsPage('/app', GetAppSettingsScreen, st.app),
  settingsPage('/receipt', ReceiptScreen, 'Receipt'),
  settingsPage('/pro', ProFeaturesScreen, 'Pro features'),
] as const;

// Super Admin (decision T88): its own shell, only for the platform admin account.
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: async () => ({ claims: await requireAdmin() }),
  component: AdminLayout,
});

function AdminLayout() {
  const { claims } = adminRoute.useRouteContext();
  return <AdminShell claims={claims} />;
}

const an = adminWords.nav;
const adminChildren = [
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/',
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/today.js'),
      'AdminTodayScreen',
    ),
    staticData: page(() => an.today),
  }),
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/shops',
    validateSearch: AdminShopsSearchSchema,
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/shops.js'),
      'AdminShopsScreen',
    ),
    staticData: page(() => an.shops),
  }),
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/payments',
    validateSearch: AdminPaymentsSearchSchema,
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/payments.js'),
      'AdminPaymentsScreen',
    ),
    staticData: page(() => an.payments),
  }),
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/tracking',
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/tracking.js'),
      'AdminTrackingScreen',
    ),
    staticData: page(() => an.tracking),
  }),
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/offline',
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/offline.js'),
      'AdminOfflineScreen',
    ),
    staticData: page(() => offlineWords.admin.title),
  }),
  createRoute({
    getParentRoute: () => adminRoute,
    path: '/setup',
    // Owners never download Super Admin.
    component: lazyRouteComponent(
      () => import('../features/admin/screens/setup.js'),
      'AdminSetupScreen',
    ),
    staticData: page(() => an.setup),
  }),
] as const;

const baseRoutes = [
  loginRoute,
  signupRoute,
  forgotRoute,
  secondStepRoute,
  logoutRoute,
  editorRoute,
  kitchenRoute,
  adminRoute.addChildren(adminChildren),
  shellRoute.addChildren([
    homeRoute,
    ordersRoute,
    newOrderRoute,
    editOrderRoute,
    orderRoute,
    messagesRoute.addChildren([messageRoute]),
    moreRoute,
    catalogRoute,
    catalogCategoriesRoute,
    catalogAddOnsRoute,
    catalogVariantsRoute,
    catalogNewRoute,
    stockRoute,
    vouchersRoute,
    catalogItemRoute,
    membersRoute,
    membersInsightsRoute,
    stampCardRoute,
    claimsRoute,
    newsRoute,
    newsNewRoute,
    newsOneRoute,
    memberRoute,
    findMemberRoute,
    insightsRoute,
    salesRoute,
    salesItemsRoute,
    salesTeamRoute,
    salesMoneyRoute,
    teamRoute,
    teamActivityRoute,
    teamDrawersRoute,
    teamJobsRoute,
    shiftRoute,
    settingsRoute.addChildren(settingsChildren),
  ]),
] as const;

const routeTree =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_KIT === 'true'
    ? rootRoute.addChildren([
        ...baseRoutes,
        // The kit's five pages (decision T98), each its own lazy chunk.
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/kit',
          component: lazyRouteComponent(() => import('../features/kit/screens/kit.js')),
        }),
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/kit/dashboard',
          component: lazyRouteComponent(() => import('../features/kit/screens/kit-dashboard.js')),
        }),
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/kit/storefront',
          component: lazyRouteComponent(() => import('../features/kit/screens/kit-storefront.js')),
        }),
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/kit/tokens',
          component: lazyRouteComponent(() => import('../features/kit/screens/kit-tokens.js')),
        }),
        createRoute({
          getParentRoute: () => rootRoute,
          path: '/kit/routes',
          component: lazyRouteComponent(() => import('../features/kit/screens/kit-routes.js')),
        }),
      ])
    : rootRoute.addChildren(baseRoutes);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  // Our own error screen on every page, inside the shell (the router's default is bare English with Show Error).
  defaultErrorComponent: RouteError,
  // Back to a list lands where the owner was, not at the top (decision T47).
  scrollRestoration: true,
});

// Back on a sub-page needs to know where the owner came from (app/back.ts).
router.subscribe('onResolved', ({ fromLocation, toLocation }) => {
  if (fromLocation && fromLocation.pathname !== toLocation.pathname) {
    rememberPreviousPath(fromLocation.pathname);
  }
});

// A call answered not_signed_in (App.tsx): run the shell's check again, which sends the owner to /login.
onShellSessionExpired(() => void router.invalidate());

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
