'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  artPath,
  availabilityAt,
  formatPeso,
  goesWellWith,
  openState,
  pastLastOrder,
  vocab,
  words,
  type BasketLine as SavedLine,
  type OrderPayload,
} from '@smartapp/core';
import {
  useCheckoutDraft,
  useLastAddress,
  useNow,
  useOnline,
  useOrderType,
  useQuote,
  useSchedule,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { EmptyState } from '@smartapp/ui/compositions/empty-state';
import { notify } from '@smartapp/ui/compositions/notify';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useShop } from '../../shell/components/shop-context';
import { bookableTypeOf, closedStateDecision } from '../basket-rules';
import { useLocationChoice } from '../../location/components/use-location-choice';
import { BasketClosedAlert } from './basket-closed-alert';
import { FlaggedBanner } from './flagged-banner';
import { BasketGoesWellWith } from './basket-goes-well-with';
import { BasketHeader } from './basket-header';
import { BasketLine } from './basket-line';
import { BasketStampProgress } from './basket-stamp-progress';
import { BasketTotals } from './basket-totals';
import { useBasketView, type BasketRow } from './use-basket-view';

// The item sheet loads the first time a line is edited or a Goes well item with choices is opened.
const ItemSheet = dynamic(
  () => import('../../menu/item-sheet/item-sheet').then((m) => m.ItemSheet),
  {
    ssr: false,
  },
);

interface OpenSheet {
  itemId: string;
  edit: SavedLine | null;
}

export interface BasketPanelProps {
  onBrowse?: (() => void) | undefined;
}

// The basket's lines, alerts, totals and checkout button, laid out to fill the basket drawer.
export function BasketPanel({ onBrowse }: BasketPanelProps) {
  const { slug, shop } = useShop();
  const now = useNow();
  const isOnline = useOnline();
  // Edit a line or open a Goes well item over the basket; closing it comes back here (T127).
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const openSheet = (next: OpenSheet) => {
    setSheetLoaded(true);
    setSheet(next);
  };

  const { type: savedType } = useOrderType(slug);
  const { address } = useLastAddress(slug);
  const { draft } = useCheckoutDraft(slug);

  const orderType = savedType ?? shop.storefront.orderTypes[0] ?? 'pickup';
  const paymentMethod = shop.storefront.payments[0]?.method ?? 'cash';

  // Stock is judged at the booked time when the customer picked one ahead (T127), like the server does.
  const nowDate = now ? new Date(now) : new Date();
  // A walk-in is never booked (T129), even when an old time is still saved on the phone.
  const savedAt = orderType === 'walk_in' ? null : (draft?.scheduledAt ?? null);
  const stockAt = availabilityAt(savedAt, nowDate);
  const bookedAt = stockAt.getTime() > nowDate.getTime() ? savedAt : null;

  // Base basket view without quote to get initial lines
  const initialView = useBasketView(shop, null, stockAt);
  const { basket } = initialView;

  // Build quote payload only if basket has items
  const quotePayload: OrderPayload | null = useMemo(() => {
    if (basket.lines.length === 0) return null;
    return {
      type: orderType,
      scheduledAt: bookedAt,
      lines: basket.lines,
      customer: {
        name: draft?.name || 'Customer',
        phone: draft?.phone || '09170000000',
        // Prices never depend on the email, and a saved half-typed or empty one would fail the check (T160).
        email: null,
      },
      delivery: address
        ? {
            spot: address.spot ?? null,
            zoneId: address.zoneId ?? null,
            addressLine: address.addressLine ?? '',
            houseNo: address.houseNo ?? null,
            floor: address.floor ?? null,
            landmark: address.landmark ?? null,
          }
        : null,
      paymentMethod,
      note: null,
      useReward: false,
    };
  }, [basket.lines, orderType, bookedAt, draft, address, paymentMethod]);

  const quoteQuery = useQuote(slug, quotePayload);
  const quote = quoteQuery.data ?? null;

  // Full basket view with live quote data
  const { rows, goodRows, flaggedRows, count } = useBasketView(shop, quote, stockAt);

  const catalog = vocab(shop.storefront.info.kind).catalog;

  // Open state evaluation from live quote or fallback to shop rules
  const currentOpenState = quote?.openState ?? openState(shop.storefront, nowDate);

  // While the shop can't take an order for now, the button books the first time the shop's own schedule
  // offers for this basket (T129): the same rule the order check uses.
  const needsBooking =
    !currentOpenState.paused &&
    (currentOpenState.state === 'closed' || pastLastOrder(shop.storefront, nowDate));
  const bookType: 'pickup' | 'delivery' = orderType === 'delivery' ? 'delivery' : 'pickup';
  const scheduleLines = useMemo(
    () => basket.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
    [basket.lines],
  );
  const schedule = useSchedule(slug, bookType, scheduleLines, needsBooking);
  const location = useLocationChoice(slug);

  const closedDecision = closedStateDecision({
    sf: shop.storefront,
    openState: currentOpenState,
    isOnline,
    now: nowDate,
    earliest: schedule.data?.earliest ?? null,
  });

  // Calculate totals
  const localSubtotal = goodRows.reduce((sum, r) => sum + r.lineTotal, 0);
  const subtotal = quote?.subtotal ?? localSubtotal;
  const deliveryFee = orderType === 'delivery' ? (quote?.deliveryFee ?? null) : null;
  const discount = quote?.discount ?? 0;
  const total = quote?.total ?? Math.max(0, subtotal - discount) + (deliveryFee ?? 0);

  // "Goes well with" (T127): the owner's pairings for what is in the basket first, then other
  // categories; never sold out or already in the basket.
  const basketItemIds = new Set(basket.lines.map((l) => l.itemId));
  const inBasketItems = shop.catalog.items.filter((item) => basketItemIds.has(item.id));
  const companionItems = goesWellWith(shop.catalog, inBasketItems, stockAt, {
    exclude: basketItemIds,
    limit: 3,
  });

  const handleOpenItem = (itemId: string) => openSheet({ itemId, edit: null });
  const handleEdit = (row: BasketRow) => openSheet({ itemId: row.itemId, edit: row.line });

  const itemSheet = sheetLoaded ? (
    <ItemSheet
      slug={slug}
      catalog={shop.catalog}
      itemId={sheet?.itemId ?? null}
      edit={sheet?.edit ?? null}
      onClose={() => setSheet(null)}
      now={now}
      nested
      inBasket
    />
  ) : null;

  if (rows.length === 0) {
    return (
      <EmptyState
        art={artPath('basket_empty')}
        title={words.basket.empty}
        description={words.basket.emptyHint}
        variant="plain"
        className="px-4"
        action={
          <Button
            className="h-11 rounded-full px-6"
            nativeButton={false}
            render={<Link href={`/${slug}/menu`} {...(onBrowse ? { onClick: onBrowse } : {})} />}
          >
            {words.basket.browse(catalog)}
          </Button>
        }
      />
    );
  }

  // Determine Main Action Button
  let mainAction = (
    <Button
      size="lg"
      className="h-12 w-full rounded-full text-base font-bold shadow-xs"
      disabled={goodRows.length === 0}
      nativeButton={false}
      render={<Link href={`/${slug}/checkout`} {...(onBrowse ? { onClick: onBrowse } : {})} />}
    >
      {words.basket.checkoutWithPrice(formatPeso(total))}
    </Button>
  );

  if (closedDecision.state === 'closed_with_scheduling') {
    mainAction = (
      <Button
        size="lg"
        className="h-12 w-full rounded-full text-base font-bold shadow-xs"
        disabled={goodRows.length === 0}
        nativeButton={false}
        render={
          <Link
            href={`/${slug}/checkout`}
            onClick={() => {
              // The time is saved as the customer's pick, never hidden in the link (T129: the link's time
              // beat every later pick and the order jammed). A walk-in can't be booked, so it becomes Pickup.
              const at = closedDecision.scheduleSlot;
              if (at) {
                const type =
                  orderType === 'walk_in' || !savedType
                    ? (bookableTypeOf(shop.storefront.orderTypes) ?? orderType)
                    : orderType;
                location.save({ type, scheduledAt: at });
              }
              onBrowse?.();
            }}
          />
        }
      >
        {closedDecision.buttonLabel}
      </Button>
    );
  } else if (closedDecision.buttonDisabled) {
    mainAction = (
      <Button
        size="lg"
        className="h-auto min-h-12 w-full rounded-full py-2 text-sm font-semibold whitespace-normal"
        disabled
      >
        {closedDecision.buttonReason ?? words.basket.goToCheckout}
      </Button>
    );
  }

  // Clear at once with Undo in the toast (decision T45). Undo adds the lines back, merged with
  // anything added since.
  function clearWithUndo() {
    const saved = basket.lines;
    const items = basket.count;
    basket.clear();
    notify({
      title: words.basket.cleared(items),
      action: {
        label: words.basket.undo,
        onClick: () => saved.forEach((line) => basket.add(line)),
      },
    });
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* The stamp line stays in sight under the title, never at the end of the scroll. */}
      <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 pb-3">
        <BasketHeader count={count} onClear={clearWithUndo} />
        <BasketStampProgress stampCard={shop.storefront.stampCard} subtotal={subtotal} />
      </div>

      {/* One scroll area; the totals and the main button stay pinned below it (redesign I9). The edge
          fades while more is hidden, like the item sheet. */}
      <ScrollHint className="px-4">
        <div className="flex flex-col gap-3">
          <BasketClosedAlert
            decision={closedDecision}
            versionResetNotice={basket.notice === 'storage_reset'}
          />

          {/* Lines that can't be ordered sit on top with one Remove (T127). */}
          <FlaggedBanner basket={basket} rows={flaggedRows} />

          <ul aria-label={words.basket.title} className="flex flex-col divide-y divide-border/70">
            {rows.map((row) => (
              <li key={row.identity} className="py-3 first:pt-0">
                <BasketLine row={row} basket={basket} onEdit={handleEdit} />
              </li>
            ))}
          </ul>

          <BasketGoesWellWith
            items={companionItems}
            onOpenItem={handleOpenItem}
            className="-mx-4 px-4 py-4"
          />
        </div>
      </ScrollHint>

      <div className="shrink-0 border-t bg-popover pb-safe">
        <div className="flex flex-col gap-3 px-4 pt-3 pb-4">
          <BasketTotals
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            discount={discount}
            total={total}
            isLoadingQuote={quoteQuery.isFetching}
            hasQuoteData={Boolean(quote)}
            quoteError={quoteQuery.isError}
            isOnline={isOnline}
          />
          {mainAction}
        </div>
      </div>
      {itemSheet}
    </div>
  );
}
