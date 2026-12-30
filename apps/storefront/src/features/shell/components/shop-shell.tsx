'use client';

import { Suspense, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { words } from '@smartapp/core';
import { useRefreshShop } from '@smartapp/data';
import { ClientOnly } from '@smartapp/ui/components/client-only';
import { MAIN_CONTENT_ID, SkipNav } from '@smartapp/ui/components/skip-nav';
import { CartButton } from '@smartapp/ui/compositions/cart-button';
import { StorefrontDock } from '@smartapp/ui/compositions/storefront-dock';
import { cn } from '@smartapp/ui/lib/utils';
import { useBasketView } from '../../basket/components/use-basket-view';
import { useFromNews, useItemOpen, useOnCheckout, usePullRefreshOn, useShopNav } from './nav';
import { PullRing, usePullToRefresh } from '@smartapp/ui/compositions/pull-to-refresh';
import { useShop } from './shop-context';
import { TopBar } from './top-bar';

// Drawer and basket lines (number fields, items) load when first needed, not with the page.
const BasketDrawer = dynamic(
  () => import('../../basket/components/basket-drawer').then((m) => m.BasketDrawer),
  { ssr: false },
);

const ShopInfoSheet = dynamic(
  () => import('../../shop-info/components/shop-info-sheet').then((m) => m.ShopInfoSheet),
  { ssr: false },
);

// Opened from a news push (T106): its toast loads only when ?from=news is in the link.
const FromNews = dynamic(() => import('../../news/from-news').then((m) => m.FromNews), {
  ssr: false,
});

function FromNewsWhenLinked() {
  const { slug, shop } = useShop();
  return useFromNews() ? <FromNews slug={slug} shopName={shop.storefront.info.name} /> : null;
}

function LazyShopInfoSheet() {
  const { infoOpen } = useShop();
  const [loaded, setLoaded] = useState(false);
  if (infoOpen && !loaded) setLoaded(true);
  return loaded ? <ShopInfoSheet /> : null;
}

function LazyBasketDrawer() {
  const { basketOpen } = useShop();
  const [loaded, setLoaded] = useState(false);
  if (basketOpen && !loaded) setLoaded(true);
  return loaded ? <BasketDrawer /> : null;
}

function DockWithCart() {
  const { shop, setBasketOpen } = useShop();
  const items = useShopNav();
  const { count, totalLabel } = useBasketView(shop);
  return (
    <StorefrontDock
      label={words.storefrontShell.mainNav}
      items={items}
      cart={
        count > 0 ? (
          <CartButton
            variant="dock"
            count={count}
            label={words.storefrontShell.openBasket(count, totalLabel)}
            onClick={() => setBasketOpen(true)}
          />
        ) : null
      }
    />
  );
}

function Dock() {
  const items = useShopNav();
  // The basket lives on the phone: the server and the first paint show the dock without it.
  return (
    <ClientOnly fallback={<StorefrontDock label={words.storefrontShell.mainNav} items={items} />}>
      <DockWithCart />
    </ClientOnly>
  );
}

function PhoneDock() {
  return (
    <div className="lg:hidden">
      <Dock />
    </div>
  );
}

// An open item sheet hides the dock. ?item= is only known in the browser, so this sits in its own
// Suspense with the dock as the server's answer: without it the whole shop frame rendered in the browser
// only, and the phone showed a grey skeleton until every script ran (decision R50).
function DockUnlessItem() {
  return useItemOpen() ? null : <PhoneDock />;
}

/** The storefront app frame around every shop page (T04; one column at every width, decision R1). */
export function ShopShell({ children }: { children: ReactNode }) {
  const { slug, preview, previewBare, previewPage } = useShop();
  const pathname = usePathname();
  // The menu uses the screen's width on a computer, so its photos are big (T251).
  const wide = preview ? previewPage === 'menu' : pathname === `/${slug}/menu`;
  const onCheckout = useOnCheckout();
  const { ref: pageRef, store: pullStore } = usePullToRefresh(
    useRefreshShop(slug),
    usePullRefreshOn(),
  );

  return (
    <div data-page-surface className="flex min-h-dvh flex-col bg-shop-60 text-foreground">
      <SkipNav>{words.shell.skipToContent}</SkipNav>
      {previewBare ? null : <TopBar />}
      <PullRing store={pullStore} />
      {/* The page is its own layer (isolate, T126): nothing in it can climb over the sticky top bar. */}
      <main
        ref={pageRef}
        id={MAIN_CONTENT_ID}
        className={cn(
          'isolate mx-auto w-full max-w-280 min-w-0 flex-1 pull-shift px-4 pt-4 pb-dock lg:pb-10',
          wide && 'lg:max-w-340 2xl:max-w-400',
        )}
        tabIndex={-1}
      >
        {children}
      </main>
      {onCheckout || previewBare ? null : (
        <Suspense fallback={<PhoneDock />}>
          <DockUnlessItem />
        </Suspense>
      )}
      <LazyBasketDrawer />
      <LazyShopInfoSheet />
      <Suspense fallback={null}>
        <FromNewsWhenLinked />
      </Suspense>
    </div>
  );
}
