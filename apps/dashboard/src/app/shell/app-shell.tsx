import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from 'cn';
import { Outlet, useRouter, useRouterState } from '@tanstack/react-router';
import { payWindowOver, words } from '@smartapp/core';
import {
  useOpenOrders,
  useOwnerLiveRefresh,
  useQueryClient,
  type UserClaims,
} from '@smartapp/data';
import { BottomDock } from '@smartapp/ui/compositions/bottom-dock';
import { PullRing, usePullToRefresh } from '@smartapp/ui/compositions/pull-to-refresh';
import { Sheet, SheetContent, SheetTitle } from '@smartapp/ui/components/sheet';
import { SidebarInset, SidebarProvider } from '@smartapp/ui/components/sidebar';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { AskSheet } from '../asks/ask-sheet.js';
import { useRememberOpened } from '../find/recent.js';
import { OfflineProvider } from '../offline/offline-context.js';
import { OrderSoundContext } from '../orders/order-sound.js';
import { useNow } from '../orders/use-now.js';
import { useOrderSound } from '../orders/use-order-sound.js';
import { StaffContext, type StaffHere } from '../me.js';
import { usePageMeta } from '../page-meta.js';
import { ShopContext, useShop, type CurrentShop } from '../shop.js';
import { ShopLinkDialog } from '../shop-link-dialog.js';
import { forgetShellSession } from '../shell-session.js';
import { useCoarsePointer } from '../use-coarse-pointer.js';
import { usePageTitle } from '../use-page-title.js';
import { useNavItems } from '../use-nav-items.js';
import { useAutoLock } from './use-lock.js';
import { useShellKeys } from './use-shell-keys.js';
import { AppSidebar } from './app-sidebar.js';
import { PageBarSlot } from './page-bar.js';
import { PhoneTitleContext } from './phone-title.js';
import { ChangeLinkContext } from './change-link.js';
import { ShareShopContext, type ShareTab } from './share-shop.js';
import { ShareShopSheet } from './share-shop-sheet.js';
import { SupportBanner } from './support-banner.js';
import { useSupport } from '../support.js';
import { TopBar } from './top-bar.js';
import { UpdateBar } from './update-bar.js';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';

// Find (T192) loads the first time it opens, so it costs the first page nothing.
const FindDialog = lazy(() => import('../find/find-dialog.js'));

// Pull to refresh on the pages an owner checks again and again (T117): Home, Orders, Messages, Members, Team. It
// reads the screen's data again without reloading the page; touch screens only (the hook checks).
const PULL_PAGES: ReadonlySet<string> = new Set([
  '/',
  '/orders',
  '/messages',
  '/members',
  '/team',
  '/team/activity',
]);

/** The new-order chime, on every page (T192). It hears every open order, never a searched list (T191). */
function useShopChime(slug: string) {
  const open = useOpenOrders(slug);
  const now = useNow(30_000);
  const arriving = useMemo(
    () => (open.data ?? []).filter((o) => !payWindowOver(o, now)),
    [open.data, now],
  );
  return useOrderSound(open.isSuccess ? arriving : undefined);
}

// The installed sidebar keeps its open/collapsed choice in this cookie.
function sidebarStartsOpen(): boolean {
  return !document.cookie.split('; ').includes('sidebar_state=false');
}

function Shell({ claims, teamDevice }: { claims: UserClaims; teamDevice: boolean }) {
  const shop = useShop();
  useAutoLock(teamDevice);
  const helping = useSupport() !== null;
  const formFactor = useFormFactor();
  const coarsePointer = useCoarsePointer();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const page = usePageMeta();
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTab, setShareTab] = useState<ShareTab>('shop');
  // The tablet menu sheet is open only on the route it was opened from, so it
  // closes when the route changes.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === pathname;
  const setMenuOpen = (open: boolean) => setMenuOpenOn(open ? pathname : null);
  const share = useCallback((tab: ShareTab = 'shop') => {
    setShareTab(tab);
    setShareOpen(true);
  }, []);
  const [linkOpen, setLinkOpen] = useState(false);
  // One window at a time: from Share my shop, that one closes first.
  const changeLink = useCallback(() => {
    setShareOpen(false);
    setLinkOpen(true);
  }, []);
  const router = useRouter();
  const nav = useNavItems({ onShare: share });
  const sound = useShopChime(shop.slug);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const [titleFilled, setTitleFilled] = useState(false);
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const phoneTitle = useMemo(
    () => ({ slot: titleSlot, actions: actionsSlot, setFilled: setTitleFilled }),
    [titleSlot, actionsSlot],
  );
  const [findOpen, setFindOpen] = useState(false);
  // Kept once opened, so it closes with its motion and opens at once the next time.
  const [findReady, setFindReady] = useState(false);
  const find = useCallback(() => {
    setFindReady(true);
    setFindOpen(true);
  }, []);
  useRememberOpened(shop.slug);
  useShellKeys({ onFind: find });
  // Offline selling keeps the page usable with no connection, so Find's code is fetched while online.
  useEffect(() => {
    const timer = window.setTimeout(
      () => void import('../find/find-dialog.js').catch(() => undefined),
      4000,
    );
    return () => window.clearTimeout(timer);
  }, []);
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
    <OrderSoundContext value={sound}>
      <ChangeLinkContext value={changeLink}>
        <ShareShopContext value={share}>
          <PageBarSlot value={slot}>
            <PhoneTitleContext value={phoneTitle}>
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
                    // Help mode's bar takes its height from the pages that fill the screen (T254).
                    ...(helping ? { '--help-bar-height': 'calc(var(--spacing) * 12.5)' } : {}),
                    // Desktop keeps shadcn's own 3rem icon rail (the key must be absent, not
                    // undefined, or it clears the sidebar's value); the touch rail fits 44 px targets.
                    ...(isTablet && coarsePointer
                      ? { '--sidebar-width-icon': 'var(--rail-width)' }
                      : {}),
                  })}
                  {...(isTablet ? { open: false, onOpenChange: setMenuOpen } : {})}
                >
                  {formFactor !== 'phone' ? (
                    <AppSidebar claims={claims} nav={nav} variant="rail" onFind={find} />
                  ) : null}
                  <SidebarInset className="min-w-0">
                    {page.ownTop ? null : (
                      <TopBar
                        formFactor={formFactor}
                        page={page}
                        claims={claims}
                        nav={nav}
                        onOpenMenu={() => setMenuOpen(true)}
                        onFind={find}
                        slotRef={setSlot}
                        titleRef={setTitleSlot}
                        actionsRef={setActionsSlot}
                        titleFilled={titleFilled}
                      />
                    )}
                    <PullRing store={pullStore} />
                    <div
                      ref={pageRef}
                      id="main"
                      tabIndex={-1}
                      className={cn(
                        'flex flex-1 pull-shift flex-col outline-none',
                        showDock && 'pb-dock',
                      )}
                    >
                      <Outlet />
                    </div>
                  </SidebarInset>
                  {isTablet ? (
                    <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                      <SheetContent side="left" className="gap-0 p-0" showCloseButton={false}>
                        <RootMark mark="sheet" />
                        <SheetTitle className="sr-only">{words.shell.mainNav}</SheetTitle>
                        <AppSidebar
                          claims={claims}
                          nav={nav}
                          variant="sheet"
                          onFind={() => {
                            setMenuOpen(false);
                            find();
                          }}
                        />
                      </SheetContent>
                    </Sheet>
                  ) : null}
                </SidebarProvider>

                {showDock ? (
                  // Home, Orders, +, Messages, Members (T192); the rest is on Your shop, behind the owner's picture.
                  <BottomDock
                    label={words.shell.mainNav}
                    items={nav.dock}
                    action={nav.newOrder}
                    // A job with fewer pages keeps + at the thumb's side: it can't sit in the middle.
                    actionAfter={nav.dock.length === 4 ? 2 : nav.dock.length}
                  />
                ) : null}

                <UpdateBar aboveDock={showDock} />
                <AskSheet />
                <ShareShopSheet
                  slug={shop.slug}
                  tab={shareTab}
                  open={shareOpen}
                  onOpenChange={setShareOpen}
                />
                <ShopLinkDialog
                  open={linkOpen}
                  onOpenChange={setLinkOpen}
                  // Every page that shows the link reads it from the shell's shop (T263).
                  onChanged={() => {
                    forgetShellSession();
                    void router.invalidate();
                  }}
                  onQr={() => share('shop')}
                />
                {findReady ? (
                  <Suspense fallback={null}>
                    <FindDialog open={findOpen} onOpenChange={setFindOpen} />
                  </Suspense>
                ) : null}
              </div>
            </PhoneTitleContext>
          </PageBarSlot>
        </ShareShopContext>
      </ChangeLinkContext>
    </OrderSoundContext>
  );
}

// One tree for every size; the layout follows useFormFactor() through data-shell.
export function AppShell({
  claims,
  shop,
  staff,
  teamDevice,
}: {
  claims: UserClaims;
  shop: CurrentShop;
  staff: StaffHere | null;
  teamDevice: boolean;
}) {
  return (
    <ShopContext value={shop}>
      <StaffContext value={staff}>
        <OfflineProvider claims={claims} slug={shop.slug} shopName={shop.name}>
          <Shell claims={claims} teamDevice={teamDevice} />
        </OfflineProvider>
      </StaffContext>
    </ShopContext>
  );
}
