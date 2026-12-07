'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { PublicShop } from '@smartapp/core';
import { StorefrontDataProvider } from '@smartapp/data';
import { shopAdapters } from '../shop-adapters';
import { AppToaster } from '@smartapp/ui/compositions/app-toaster';
import { apiAreas, dataSource } from '@/env';
import { AppWorker } from '../../install/components/app-worker';
import { InstallWatcher } from '../../install/components/install-watcher';
import { FollowFreshShop } from './follow-fresh-shop';
import { ShopProvider } from './shop-context';
import { ShopShell } from './shop-shell';

// The Preview panel (T100): development and preview builds on sample data only. Next inlines both values, so
// live builds drop this branch and the panel's code.
const PreviewSwitches =
  (process.env.NODE_ENV !== 'production' || process.env.SMARTAPP_PREVIEW === '1') &&
  dataSource === 'mock'
    ? dynamic(() => import('./preview-switches'), { ssr: false })
    : null;

// The shop is read from NestJS (not sample data), so the page can follow the owner's changes. Sample data on
// the phone and on the server can differ (the Preview panel), and drawing again would not change that.
const followsShop = dataSource === 'api' || apiAreas.includes('storefront');

/** Client root of a shop: data, toasts and the app frame. */
export function ShopApp({ shop, children }: { shop: PublicShop; children: ReactNode }) {
  return (
    <StorefrontDataProvider
      slug={shop.storefront.slug}
      source={dataSource}
      adapters={shopAdapters}
      initialShop={shop}
    >
      <AppToaster>
        <ShopProvider initialShop={shop}>
          {followsShop ? <FollowFreshShop initialShop={shop} /> : null}
          <InstallWatcher />
          <AppWorker />
          <ShopShell>{children}</ShopShell>
          {PreviewSwitches ? <PreviewSwitches slug={shop.storefront.slug} /> : null}
        </ShopProvider>
      </AppToaster>
    </StorefrontDataProvider>
  );
}
