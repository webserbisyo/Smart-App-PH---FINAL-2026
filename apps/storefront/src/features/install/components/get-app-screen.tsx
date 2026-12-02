'use client';

import { getAppWords } from '@smartapp/core';
import { useHydrated, useMyAccount } from '@smartapp/data';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { useShop } from '../../shell/components/shop-context';
import { GetAppSteps } from './get-app-steps';

const W = getAppWords;

/**
 * Get the app (T141): one page with the welcome stamp steps and the install steps for this phone, reached
 * from Join, Rewards, Home and Account › Get the app, so the steps never depend on a card that was hidden.
 */
export function GetAppScreen() {
  const { slug, shop } = useShop();
  const account = useMyAccount(slug);
  const hydrated = useHydrated();
  const name = shop.storefront.info.name;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-2 pb-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">{W.title}</h1>
        <p className="text-muted-foreground">{W.intro(name)}</p>
      </div>
      {!hydrated || account.isPending ? (
        <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 ring-1 ring-foreground/8 sm:p-5">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-12 w-full rounded-full" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-8 w-3/4" />
        </div>
      ) : (
        <GetAppSteps
          slug={slug}
          shopName={name}
          account={account.data ?? null}
          card={shop.storefront.stampCard}
        />
      )}
    </div>
  );
}
