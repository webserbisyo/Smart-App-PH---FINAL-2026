'use client';

import { ChevronRightIcon } from 'lucide-react';
import { manilaDate, todayHoursText, words } from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ContactTiles } from '@smartapp/ui/compositions/contact-tiles';
import { OpenState } from '../../shell/components/open-state';
import { useShop } from '../../shell/components/shop-context';
import { ShareTile } from '../../shop-info/components/share-tile';
import { ShopHead } from '../../shop-info/components/shop-head';

const W = words.storefrontShell.info;

// Home's info card (R26, T206): the shop's cover and logo, open or closed now, today's hours, Call, Message,
// Directions, Facebook and Share, and the way into the Shop info sheet, which has the whole week.
export function HomeInfoCard() {
  const { shop, setInfoOpen } = useShop();
  const now = useNow();
  const sf = shop.storefront;

  return (
    <section
      aria-labelledby="home-info-title"
      className="overflow-hidden rounded-2xl border bg-card"
    >
      <ShopHead storefront={sf} size="card" />
      <div className="flex flex-col gap-3 px-4 pt-2 pb-4">
        <div className="flex min-h-7 items-center justify-end pl-20">
          <OpenState />
        </div>
        <div className="flex flex-col gap-0.5">
          <h2 id="home-info-title" className="font-heading text-lg leading-snug font-semibold">
            {sf.info.name}
          </h2>
          {now ? (
            <p className="text-sm text-muted-foreground">
              {W.todayHours(todayHoursText(sf, manilaDate(now)))}
            </p>
          ) : (
            <Skeleton className="h-5 w-32" />
          )}
        </div>
        <ContactTiles contact={sf.info.contact}>
          <ShareTile />
        </ContactTiles>
        <Button
          variant="secondary"
          aria-haspopup="dialog"
          data-preview-page="about"
          className="h-11 font-semibold"
          onClick={() => setInfoOpen(true)}
        >
          {W.more}
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
