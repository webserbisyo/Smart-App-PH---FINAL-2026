import * as React from 'react';
import { ExternalLinkIcon, MapPinOffIcon, Share2Icon } from 'lucide-react';
import { settingsWords, words, type ShopFacts } from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Card, CardContent } from '@smartapp/ui/components/card';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { CONTACT_TILE_CLASS, ContactTile } from '@smartapp/ui/compositions/contact-tiles';
import { ShopInfoView, type ShopInfoPart } from '@smartapp/ui/compositions/shop-info-view';
import { env } from '@/app/env';
import { PhoneScroll, ShopPreviewFrame } from './preview-frame.js';

const W = settingsWords.shop;

/**
 * The Shop info sheet as customers open it (T229: the storefront's own part, with the name, contact and
 * address on this page before they are saved). It moves to the part being edited. A second card shows the
 * Google review button a customer gets after a finished order.
 */
export function ShopPreview({
  facts,
  slug,
  editing,
}: {
  facts: ShopFacts;
  slug: string;
  // The part of the sheet the open row changes, or null.
  editing: ShopInfoPart | null;
}) {
  const now = useNow();
  const c = facts.contact;
  // The box moves to the row the owner opens, and to the address when they show it again.
  const shown = c.showAddress;
  const [follow, setFollow] = React.useState({
    part: editing ?? ('name' satisfies ShopInfoPart),
    key: String(shown),
    editing,
  });
  if (follow.editing !== editing || follow.key !== String(shown)) {
    const part = follow.key !== String(shown) ? 'address' : (editing ?? follow.part);
    setFollow({ part, key: String(shown), editing });
  }
  return (
    <ShopPreviewFrame slug={slug}>
      {(sf) => (
        <div className="flex flex-col gap-3">
          <PhoneScroll follow={follow}>
            {/* The shop's own buttons and links; here they open nothing. */}
            <div inert>
              <ShopInfoView
                storefront={{ ...sf, info: { ...sf.info, name: facts.name || W.name, contact: c } }}
                now={now}
                origin={env.VITE_STOREFRONT_URL}
                preview
                share={
                  <span className={CONTACT_TILE_CLASS}>
                    <ContactTile icon={<Share2Icon />} label={words.storefrontShell.info.share} />
                  </span>
                }
              />
            </div>
          </PhoneScroll>
          {c.address && !c.showAddress ? (
            <Card className="py-3">
              <CardContent className="flex items-start gap-2 px-4 text-sm text-muted-foreground">
                <MapPinOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {W.addressHidden}
              </CardContent>
            </Card>
          ) : null}
          {c.googleReviewUrl ? (
            <Card className="gap-1 py-3">
              <CardContent className="flex flex-col items-center gap-1 px-4">
                <p className="self-start text-xs font-medium text-muted-foreground">
                  {W.pvAfterOrder}
                </p>
                <span className="flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-foreground">
                  <BrandMark name="google" className="size-4" />
                  {words.receipt.rating.google}
                  <ExternalLinkIcon aria-hidden="true" className="size-4" />
                </span>
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </ShopPreviewFrame>
  );
}
