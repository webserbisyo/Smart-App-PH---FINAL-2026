'use client';

import { lazy, Suspense } from 'react';
import { words, type OrderReceipt, type Storefront } from '@smartapp/core';
import { useBasket } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ClientOnly } from '@smartapp/ui/components/client-only';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { MoreVertical, RefreshCw } from 'lucide-react';
import { useShop } from '../../shell/components/shop-context';
import { useLaterPart } from '../../shell/use-when-idle';
import { isOrderCancelled } from '../receipt-rules';

// The More menu (Base UI menu and its positioning) loads when the page is idle or the button is touched,
// so it stays out of the receipt's first JavaScript (decision R49).
const ReceiptMoreMenu = lazy(() =>
  import('./receipt-more-menu').then((m) => ({ default: m.ReceiptMoreMenu })),
);
// Notify me and the install card only draw in the browser (they read the phone's permissions and
// install state), so their code loads after the page's first JavaScript (decision R49). Parts the server
// draws and a customer needs at once (the proof uploader) stay in the page's code: until a later part's
// code arrives, a tap on its server copy does nothing. Rating is the exception: it sits at the end of a
// finished order, and its code is asked for as the page starts, long before anyone scrolls to it.
const RatingCard = lazy(() => import('./rating-card').then((m) => ({ default: m.RatingCard })));
const StampLine = lazy(() => import('./stamp-line').then((m) => ({ default: m.StampLine })));
const NotifyCard = lazy(() => import('./notify-card').then((m) => ({ default: m.NotifyCard })));
const InstallCard = lazy(() =>
  import('../../install/components/install-card').then((m) => ({ default: m.InstallCard })),
);
const MORE_ID = 'receipt-more-actions-button';
const MORE_CLASS = 'size-12 shrink-0 rounded-full bg-card';

export interface ReceiptActionsProps {
  readonly slug: string;
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
}

export function ReceiptActions({ slug, order, storefront, receiptUrl }: ReceiptActionsProps) {
  const basket = useBasket(slug);
  const { setBasketOpen } = useShop();
  const more = useLaterPart();
  const W = words.receipt.actions;

  const isCompleted = order.status === 'completed';
  const cancelled = isOrderCancelled(order.status);
  const stampsOn = storefront.stampCard.status === 'on';

  function handleOrderAgain() {
    for (const line of order.lines) {
      basket.add({
        itemId: line.itemId,
        variantId: line.variantId,
        optionIds: [...line.optionIds],
        note: line.note,
        qty: line.qty,
      });
    }
    setBasketOpen(true);
  }

  // Looks and reads the same as the menu's own button; a tap opens the menu as soon as it arrives.
  const moreStandIn = (
    <Button
      type="button"
      id={MORE_ID}
      variant="outline"
      size="icon"
      aria-label={W.more}
      aria-haspopup="menu"
      aria-expanded={false}
      className={MORE_CLASS}
      {...more.standIn}
    >
      <MoreVertical aria-hidden="true" className="size-5" />
    </Button>
  );

  return (
    <div id="receipt-actions-section" className="flex flex-col gap-4 print:hidden">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          id="receipt-order-again-button"
          variant="secondary"
          onClick={handleOrderAgain}
          className="h-12 flex-1 gap-2 rounded-full text-base font-semibold"
        >
          <RefreshCw aria-hidden="true" className="size-5" />
          {W.orderAgain}
        </Button>

        {more.loaded ? (
          <Suspense fallback={moreStandIn}>
            <ReceiptMoreMenu
              slug={slug}
              order={order}
              storefront={storefront}
              receiptUrl={receiptUrl}
              triggerId={MORE_ID}
              triggerClassName={MORE_CLASS}
              openNow={more.openNow}
              focused={more.focused}
            />
          </Suspense>
        ) : (
          moreStandIn
        )}
      </div>

      {!cancelled && !isCompleted ? (
        <ClientOnly>
          <Suspense fallback={null}>
            <NotifyCard slug={slug} token={order.token} />
          </Suspense>
        </ClientOnly>
      ) : null}

      {stampsOn && !cancelled ? (
        <ClientOnly>
          <Suspense fallback={<Skeleton className="h-18 w-full rounded-3xl" />}>
            <StampLine
              slug={slug}
              order={order}
              rule={storefront.stampCard.rule}
              completed={isCompleted}
            />
          </Suspense>
        </ClientOnly>
      ) : null}

      {isCompleted ? (
        <Suspense fallback={<Skeleton className="h-64 w-full rounded-3xl" />}>
          <RatingCard
            slug={slug}
            order={order}
            googleReviewUrl={storefront.info.contact.googleReviewUrl}
          />
        </Suspense>
      ) : null}

      <ClientOnly>
        <Suspense fallback={null}>
          <InstallCard slug={slug} shopName={storefront.info.name} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
