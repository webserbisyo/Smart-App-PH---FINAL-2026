'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  chosenZone,
  closedShopWords,
  locationLabel,
  openState,
  openingWhen,
  readyEstimate,
  words,
  type LastAddress,
  type LocationChoice,
  type OrderType,
  type Schedule,
  type Storefront,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { AlertTriangleIcon } from 'lucide-react';
import { ORDER_TYPE_ICON } from '../../location/components/order-type-icons';
import { oneTapType } from '../../location/one-tap';
import { CheckoutStep } from './checkout-step';

// The sheet loads on the first Change, as from the location pill (decision R49).
const HowWhereSheet = dynamic(
  () => import('../../location/components/how-where-sheet').then((m) => m.HowWhereSheet),
  { ssr: false },
);

interface CheckoutHowProps {
  sf: Storefront;
  choice: LocationChoice;
  now: string;
  /** A time the shop turned away (slot_unavailable); each new `rejectKey` opens the picker at its day. */
  rejectedAt?: string | null | undefined;
  /** The turned-away time was full, not closed (the picker says which). */
  rejectedFull?: boolean | undefined;
  rejectKey?: number | undefined;
  /** Each new value opens the sheet (Place order tapped before the customer picked how). */
  askKey?: number | undefined;
  /** The box the sheet opens at when Place order asked for it (T173). */
  askFocus?: 'address' | 'zone' | null | undefined;
  /** The rider details, shown on the card for delivery (T173: the address was never shown). */
  address: LastAddress;
  /** The basket's item that needs days of notice, so an order for now is not possible. */
  noticeItem: Schedule['noticeItem'];
  /** One tap on Walk-in or Pickup while nothing is picked yet (T220). */
  onPickType: (type: OrderType) => void;
  /** Opens the sheet at a box (the missing address row). */
  onAsk: (focus: 'address' | 'zone' | null) => void;
}

/**
 * How section: Displays the current order type, place, or pickup time with a Change button.
 */
export function CheckoutHow({
  sf,
  choice,
  now,
  rejectedAt,
  rejectedFull = false,
  rejectKey = 0,
  askKey = 0,
  askFocus = null,
  address,
  noticeItem,
  onPickType,
  onAsk,
}: CheckoutHowProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetLoaded, setSheetLoaded] = useState(false);
  const [seenRejectKey, setSeenRejectKey] = useState(rejectKey);
  const [seenAskKey, setSeenAskKey] = useState(askKey);
  if (rejectKey !== seenRejectKey) {
    setSeenRejectKey(rejectKey);
    setSheetOpen(true);
  }
  // The sheet opens at a box only when Place order or the missing row asked; Change opens it at the top.
  const [focus, setFocus] = useState<'address' | 'zone' | null>(null);
  const [startType, setStartType] = useState<OrderType | null>(null);
  if (askKey !== seenAskKey) {
    setSeenAskKey(askKey);
    setFocus(askFocus);
    setSheetOpen(true);
  }
  if (sheetOpen && !sheetLoaded) setSheetLoaded(true);
  const state = openState(sf, now);
  const label = locationLabel(sf, choice, now);

  // The label already names a booked time ("Pickup · Today 9:30 AM"), so the line under it only adds the
  // ready time or the area's ETA for an order now (T127: it said the time twice).
  let detail: string | null = null;
  if (choice.type === 'pickup') {
    // Only while an order for now can be made before closing (T129: it said this at 1:30 AM).
    if (!choice.scheduledAt && readyEstimate(sf, now)) detail = words.shop.readyIn(sf.prepMinutes);
  } else if (choice.type === 'walk_in') {
    if (state.state === 'closed' && !state.paused && state.nextOpening)
      detail = closedShopWords.walkInClosed(openingWhen(state.nextOpening, now));
  } else if (choice.type === 'delivery') {
    const zone = chosenZone(sf, choice.zoneId);
    if (!choice.scheduledAt && zone) detail = zone.etaText;
  }

  // Delivery shows where the rider goes, or a row that opens the sheet at the street address (T173).
  const riderLine =
    choice.type === 'delivery'
      ? [address.addressLine, address.houseNo, address.floor, address.landmark]
          .filter(Boolean)
          .join(' · ')
      : '';
  const addressMissing = choice.type === 'delivery' && !address.addressLine.trim();

  const Icon = ORDER_TYPE_ICON[choice.type ?? sf.orderTypes[0] ?? 'pickup'];

  // An order for now needs no other answer, so one tap is enough. Anything else opens the sheet on that type.
  function pick(type: OrderType) {
    if (oneTapType(sf, type, noticeItem, now)) {
      onPickType(type);
      return;
    }
    setStartType(type);
    setFocus(type === 'delivery' && state.state !== 'closed' ? 'address' : null);
    setSheetOpen(true);
  }

  return (
    <>
      <CheckoutStep
        step={1}
        id="checkout-how"
        title={words.checkout.howSection}
        action={
          choice.type ? (
            <Button
              id="checkout-change-location"
              type="button"
              variant="outline"
              onClick={() => {
                setStartType(null);
                setFocus(null);
                setSheetOpen(true);
              }}
              className="h-11 rounded-full px-4"
            >
              {words.checkout.change}
            </Button>
          ) : undefined
        }
      >
        {choice.type === null ? (
          <div role="group" aria-label={words.checkout.howSection} className="flex gap-2">
            {sf.orderTypes.map((type) => {
              const TypeIcon = ORDER_TYPE_ICON[type];
              return (
                <Button
                  key={type}
                  type="button"
                  variant="outline"
                  onClick={() => pick(type)}
                  className="h-auto min-h-20 min-w-0 flex-1 flex-col gap-1.5 rounded-2xl px-2 text-sm font-semibold"
                >
                  <TypeIcon aria-hidden="true" className="size-6 text-shop-10-text" />
                  <span className="truncate">{words.shop.orderType[type]}</span>
                </Button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-shop-10-soft text-shop-10-soft-foreground">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-base font-semibold break-words">{label}</span>
              {detail ? <span className="text-sm text-muted-foreground">{detail}</span> : null}
              {riderLine && !addressMissing ? (
                <span className="text-sm break-words text-muted-foreground">{riderLine}</span>
              ) : null}
            </div>
          </div>
        )}
        {addressMissing ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => onAsk('address')}
            className="h-auto min-h-11 justify-start gap-2 rounded-2xl px-3.5 py-2 text-left whitespace-normal text-destructive-text"
          >
            <AlertTriangleIcon aria-hidden="true" />
            {words.checkout.enterAddress}
          </Button>
        ) : null}
      </CheckoutStep>

      {sheetLoaded ? (
        <HowWhereSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          now={now}
          rejectedAt={rejectedAt}
          rejectedFull={rejectedFull}
          focus={focus}
          startType={startType}
          requireAddress
        />
      ) : null}
    </>
  );
}
