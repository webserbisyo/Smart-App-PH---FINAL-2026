'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { InfoIcon, MessageCircleIcon } from 'lucide-react';
import {
  asapChoice,
  closedShopWords,
  firstOpenDay,
  manilaDate,
  messengerUrl,
  nextOpenSlot,
  noDaysLine,
  resolvePick,
  words,
  type BookableType,
  type WhenMode,
} from '@smartapp/core';
import { useBasket, useSchedule } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { FieldLegend, FieldSet } from '@smartapp/ui/components/field';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { WhenCards, WhenTimes } from '@smartapp/ui/compositions/when-choice';
import { useShop } from '../../shell/components/shop-context';

// The month (the owner's Change time one, T127) loads when someone taps Schedule, so react-day-picker
// stays out of every page's first JavaScript (T128).
const SlotMonth = dynamic(
  () => import('@smartapp/ui/compositions/slot-month').then((m) => m.SlotMonth),
  { ssr: false, loading: () => <Skeleton className="h-80 w-full rounded-2xl" /> },
);

export interface WhenValue {
  mode: WhenMode;
  at: string | null;
  /** The picker replaced a time that was no longer open (it says so). */
  moved?: boolean | undefined;
}

export interface WhenPickerProps {
  type: BookableType;
  now: string;
  value: WhenValue;
  onChange: (value: WhenValue) => void;
  /** Whether any time can be booked, so the form only asks for a time when there is one. */
  onBookableChange?: ((bookable: boolean) => void) | undefined;
  /** The time the shop just turned away (slot_unavailable): say so and open at its day. */
  rejectedAt?: string | null | undefined;
  /** The turned-away time was full (slot_full), not closed or too soon. */
  rejectedFull?: boolean | undefined;
}

/**
 * The When picker (O6), used by the How and where sheet (also opened from checkout): ASAP or Schedule,
 * then the shared slot picker (the same one as the owner's Change time and New order): the month (T128),
 * then Hour, Minute and AM or PM columns built only from the shop's real times (T129). Days, notice and
 * limits come from the shop's schedule; it refreshes with the basket and never keeps a time that is no
 * longer open. What it draws is shared with the dashboard's Settings › Ordering preview (T229).
 */
export function WhenPicker({
  type,
  now,
  value,
  onChange,
  onBookableChange,
  rejectedAt,
  rejectedFull = false,
}: WhenPickerProps) {
  const { slug, shop } = useShop();
  const sf = shop.storefront;
  const basket = useBasket(slug);
  const lines = useMemo(
    () => basket.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
    [basket.lines],
  );
  const schedule = useSchedule(slug, type, lines);
  const data = schedule.data;

  const asap = asapChoice(sf, data, now);
  // The day the customer tapped; the shown day falls back to the picked time's day or the first open.
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  // ASAP isn't offered (notice, closed, busy): switch to Schedule on the earliest open time, so one
  // tap on Save still works; the summary shows the time and the customer can change it.
  useEffect(() => {
    if (data && value.mode === 'asap' && !asap.available)
      onChange({ mode: 'schedule', at: nextOpenSlot(data, now) });
  }, [data, value.mode, asap.available, onChange, now]);

  // Keep the picked time valid whenever the schedule changes (basket, other bookings).
  useEffect(() => {
    if (!data || value.mode !== 'schedule') return;
    if (rejectedAt && value.at === rejectedAt) {
      // The shop just turned this time away: clear it (the day stays on it while open).
      onChange({ mode: 'schedule', at: null });
      return;
    }
    const pick = resolvePick(data, value.at);
    if (pick.at !== value.at) onChange({ mode: 'schedule', at: pick.at, moved: pick.moved });
  }, [data, value.mode, value.at, rejectedAt, onChange]);

  const day = useMemo(() => {
    if (!data) return null;
    const isOpen = (date: string) => data.days.some((d) => d.date === date && d.state === 'open');
    if (value.at && isOpen(manilaDate(value.at))) return manilaDate(value.at);
    if (pickedDay && isOpen(pickedDay)) return pickedDay;
    if (rejectedAt && isOpen(manilaDate(rejectedAt))) return manilaDate(rejectedAt);
    return firstOpenDay(data);
  }, [data, value.at, pickedDay, rejectedAt]);

  const bookable = Boolean(data?.days.some((d) => d.state === 'open'));
  useEffect(() => {
    if (data) onBookableChange?.(bookable);
  }, [data, bookable, onBookableChange]);

  const messenger = messengerUrl(sf.info.contact.messengerUsername);

  const pickDay = (date: string) => {
    setPickedDay(date);
    if (value.at && manilaDate(value.at) !== date) onChange({ mode: 'schedule', at: null });
  };

  return (
    <FieldSet className="min-w-0 gap-3">
      <FieldLegend variant="label">{words.location.when}</FieldLegend>

      <WhenCards
        storefront={sf}
        type={type}
        now={now}
        asap={asap}
        noticeItemName={data ? (data.noticeItem?.name ?? null) : undefined}
        mode={value.mode}
        onModeChange={(mode) => onChange({ mode, at: mode === 'schedule' ? value.at : null })}
      />

      {value.mode === 'schedule' ? (
        schedule.isLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-80 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : schedule.isError || !data ? (
          <Alert variant="destructive" role="alert">
            <InfoIcon aria-hidden="true" />
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>{words.location.timesFailed}</span>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-full px-4"
                onClick={() => void schedule.refetch()}
              >
                {words.location.tryAgain}
              </Button>
            </AlertDescription>
          </Alert>
        ) : !bookable ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-muted/50 p-4">
            <p className="text-sm">{noDaysLine(data)}</p>
            {messenger ? (
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={messenger} target="_blank" rel="noopener noreferrer" />}
                className="h-11 gap-2 rounded-full px-4"
              >
                <MessageCircleIcon aria-hidden="true" className="size-4" />
                {words.location.messageShop}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            {rejectedAt && value.at === null ? (
              <Alert variant="warning" role="alert">
                <InfoIcon aria-hidden="true" />
                <AlertDescription>
                  {rejectedFull ? closedShopWords.slotFull : closedShopWords.slotNotOpen}
                </AlertDescription>
              </Alert>
            ) : null}

            <WhenTimes
              schedule={data}
              type={type}
              now={now}
              day={day}
              at={value.at}
              moved={value.moved}
              onDayChange={pickDay}
              onTimeChange={(at) => onChange({ mode: 'schedule', at })}
              month={SlotMonth}
            />
          </div>
        )
      ) : null}
    </FieldSet>
  );
}
