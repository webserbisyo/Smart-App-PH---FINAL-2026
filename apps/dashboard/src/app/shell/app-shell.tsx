import { useState } from 'react';
import { cn } from 'cn';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { words } from '@smartapp/core';
import { useOwnerLiveRefresh, useQueryClient, type UserClaims } from '@smartapp/data';
import { BottomDock } from '@smartapp/ui/compositions/bottom-dock';
import { PullRing, usePullToRefresh } from '@smartapp/ui/compositions/pull-to-refresh';
import { Sheet, SheetContent, SheetTitle } from '@smartapp/ui/components/sheet';
import { SidebarInset, SidebarProvider } from '@smartapp/ui/components/sidebar';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { OfflineProvider } from '../offline/offline-context.js';
import { usePageMeta } from '../page-meta.js';
import { ShopContext, useShop, type CurrentShop } from '../shop.js';
import { useCoarsePointer } from '../use-coarse-pointer.js';
import { usePageTitle } from '../use-page-title.js';
import { useNavItems } from '../use-nav-items.js';
import { useNewOrderKey } from './use-new-order-key.js';
import { AppSidebar } from './app-sidebar.js';
import { ShareShopSheet } from './share-shop-sheet.js';
import { SupportBanner } from './support-banner.js';
import { TopBar } from './top-bar.js';
import { UpdateBar } from './update-bar.js';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';

// Pull to refresh on the pages an owner checks again and again (T117): Home, Orders and Members. It reads the
// screen's data again without reloading the page; touch screens only (the hook checks).
const PULL_PAGES: ReadonlySet<string> = new Set(['/', '/orders', '/members']);

// The installed sidebar keeps its open/collapsed choice in this cookie.
function sidebarStartsOpen(): boolean {
  return !document.cookie.split('; ').includes('sidebar_state=false');
}

function Shell({ claims }: { claims: UserClaims }) {
  const shop = useShop();
  const formFactor = useFormFactor();
  const coarsePointer = useCoarsePointer();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const page = usePageMeta();
  const [shareOpen, setShareOpen] = useState(false);
  // The tablet menu sheet is open only on the route it was opened from, so it
  // closes when the route changes.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === pathname;
  const setMenuOpen = (open: boolean) => setMenuOpenOn(open ? pathname : null);
  const nav = useNavItems({ onShare: () => setShareOpen(true) });
  useNewOrderKey(true);
  usePageTitle(page.title);
  // A new-order or payment push refreshes the open screens at once (T147).
  useOwnerLiveRefresh();
  const queryClient = useQueryClient();
  const { ref: pageRef, store: pullStore } = usePullToRefresh(
    () => queryClient.refetchQueries({ type: 'active' }),
    PULL_PAGES.has(pathname),
  );

  const isTablet = formFactor === 'tablet';
  const showDock = formFactor === 'phone' && !page.hideDock;

  return (
    <div data-shell={formFactor} className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-4 py-3 font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {words.shell.skipToContent}
      </a>
      <SupportBanner />
      <SidebarProvider
        defaultOpen={sidebarStartsOpen()}
        style={cssVars({
          '--sidebar-width': 'var(--shell-sidebar-width)',
          // Desktop keeps shadcn's own 3rem icon rail (the key must be absent, not
          // undefined, or it clears the sidebar's value); the touch rail fits 44 px targets.
          ...(isTablet && coarsePointer ? { '--sidebar-width-icon': 'var(--rail-width)' } : {}),
        })}
        {...(isTablet ? { open: false, onOpenChange: setMenuOpen } : {})}
      >
        {formFactor !== 'phone' ? <AppSidebar claims={claims} nav={nav} variant="rail" /> : null}
        <SidebarInset className="min-w-0">
          <TopBar
            formFactor={formFactor}
            page={page}
            claims={claims}
            onOpenMenu={() => setMenuOpen(true)}
          />
          <PullRing store={pullStore} />
          <div
            ref={pageRef}
            id="main"
            tabIndex={-1}
            className={cn('flex flex-1 pull-shift flex-col outline-none', showDock && 'pb-dock')}
          >
            <Outlet />
          </div>
        </SidebarInset>
        {isTablet ? (
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetContent side="left" className="gap-0 p-0" showCloseButton={false}>
              <RootMark mark="sheet" />
              <SheetTitle className="sr-only">{words.shell.mainNav}</SheetTitle>
              <AppSidebar claims={claims} nav={nav} variant="sheet" />
            </SheetContent>
          </Sheet>
        ) : null}
      </SidebarProvider>

      {showDock ? (
        <BottomDock
          label={words.shell.mainNav}
          items={nav.dock}
          action={nav.newOrder}
          more={{
            label: words.nav.more,
            items: [...nav.more, nav.viewMyShop, nav.shareMyShop, nav.account],
          }}
        />
      ) : null}

      <UpdateBar aboveDock={showDock} />
      <ShareShopSheet slug={shop.slug} open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  );
}

// One tree for every size; the layout follows useFormFactor() through data-shell.
export function AppShell({ claims, shop }: { claims: UserClaims; shop: CurrentShop }) {
  return (
    <ShopContext value={shop}>
      <OfflineProvider claims={claims} slug={shop.slug} shopName={shop.name}>
        <Shell claims={claims} />
      </OfflineProvider>
    </ShopContext>
  );
}
