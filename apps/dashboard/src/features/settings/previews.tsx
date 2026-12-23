import * as React from 'react';
import {
  BanknoteIcon,
  CopyIcon,
  ExternalLinkIcon,
  InfoIcon,
  MapPinIcon,
  QrCodeIcon,
} from 'lucide-react';
import {
  closedTodayReason,
  formatClock,
  formatManila,
  intervalsForDate,
  manilaDate,
  manilaToDate,
  scheduleDays,
  downpaymentAmount,
  formatPeso,
  imageSources,
  isTransfer,
  openState,
  openStateText,
  paymentLabel,
  settingsWords,
  words,
  type BookingRules,
  type Downpayment,
  type PaymentAccount,
  type ShopFacts,
  type Storefront,
} from '@smartapp/core';
import { useNow, useStorefront } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Card, CardContent } from '@smartapp/ui/components/card';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Status, StatusIndicator, StatusLabel } from '@smartapp/ui/components/status';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { ContactTiles } from '@smartapp/ui/compositions/contact-tiles';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { StatusLogo } from '@smartapp/ui/compositions/status-logo';
import { cn } from 'cn';
import { env } from '@/app/env';
import { ShopLookTheme } from '@/app/shop-look';

// "Customers see" previews beside a settings form on laptops (decision T64). They draw from the
// unsaved draft in the shop's own colours, so the owner sees a change before saving it. Since T156 they
// use the storefront's own contact tiles and pay icons (packages/ui), so they can't drift from it.

function Themed({ slug, children }: { slug: string; children: React.ReactNode }) {
  const storefront = useStorefront(slug);
  return <ShopLookTheme look={storefront.data?.storefront.look}>{children}</ShopLookTheme>;
}

// The storefront's open-state chip colours (shell/open-state.tsx, decision T99).
const TONES = {
  open: { chip: 'border-success/30 bg-success-soft text-success-text', dot: 'bg-success!' },
  busy: { chip: 'border-warning/40 bg-warning-soft text-warning-text', dot: 'bg-warning!' },
  idle: { chip: 'border-transparent bg-muted text-muted-foreground', dot: 'bg-muted-foreground!' },
} as const;

function PreviewOpenState({ sf }: { sf: Storefront }) {
  const now = useNow();
  if (!now) return null;
  const state = openState(sf, now);
  const tone = state.paused
    ? TONES.idle
    : state.state === 'open'
      ? TONES.open
      : state.state === 'busy'
        ? TONES.busy
        : TONES.idle;
  return (
    <Status className={cn('max-w-full', tone.chip)}>
      <StatusIndicator className={tone.dot} />
      <StatusLabel className="truncate">
        {openStateText(state, now, closedTodayReason(sf, now))}
      </StatusLabel>
    </Status>
  );
}

/**
 * The Shop info sheet as customers see it (T156): logo and open state, Call, Message, Directions and
 * Facebook, About, and the address with its pickup note (both only when the address shows). A second
 * card shows the Google review button a customer gets after a finished order.
 */
export function ShopPreview({ facts, slug }: { facts: ShopFacts; slug: string }) {
  const storefront = useStorefront(slug);
  const sf = storefront.data?.storefront;
  const c = facts.contact;
  const info = words.storefrontShell.info;
  const now = useNow();
  const state = sf && now ? openState(sf, now) : null;
  const about = sf?.info.about?.trim() ?? '';
  const name = facts.name || settingsWords.shop.name;
  return (
    <Themed slug={slug}>
      <div className="flex flex-col gap-3">
        <Card className="gap-4 py-5">
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <StatusLogo
                name={name}
                src={imageSources(sf?.info.logo, env.VITE_STOREFRONT_URL)}
                size="lg"
                state={state ? (state.paused ? 'closed' : state.state) : null}
                logoShape={sf?.look.logoShape}
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="truncate text-lg font-semibold text-foreground">{name}</p>
                {sf ? <PreviewOpenState sf={sf} /> : null}
              </div>
            </div>
            {/* The tiles are the storefront's own links; here they open nothing. */}
            <div inert>
              <ContactTiles contact={c} facebook />
            </div>
            {about ? (
              <div className="flex flex-col gap-1.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <InfoIcon aria-hidden className="size-4 text-shop-10-text" />
                  {info.about}
                </p>
                <p className="line-clamp-3 text-sm whitespace-pre-line text-foreground/90">
                  {about}
                </p>
              </div>
            ) : null}
            {c.showAddress && c.address ? (
              <div className="flex flex-col gap-1.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <MapPinIcon aria-hidden className="size-4 text-shop-10-text" />
                  {words.storefrontShell.home.address}
                </p>
                <p className="text-sm text-foreground">{c.address}</p>
                {c.pickupNote ? (
                  <p className="text-sm text-muted-foreground">{c.pickupNote}</p>
                ) : null}
              </div>
            ) : c.address ? (
              <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                {settingsWords.shop.addressHidden}
              </p>
            ) : null}
          </CardContent>
        </Card>
        {c.googleReviewUrl ? (
          <Card className="gap-2 py-4">
            <CardContent className="flex flex-col items-center gap-2">
              <p className="self-start text-xs font-medium text-muted-foreground">
                {settingsWords.shop.pvAfterOrder}
              </p>
              <span className="flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-foreground">
                <BrandMark name="google" className="size-4" />
                {words.receipt.rating.google}
                <ExternalLinkIcon aria-hidden className="size-4" />
              </span>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </Themed>
  );
}

// The days and times that fit in the small picture.
const PV_DAYS = 4;
const PV_TIMES = 6;

/**
 * "When do you want it?" (T204): the first days and times a customer could pick now, worked out from the
 * rules on the page by the same rule as the shop (scheduleDays), before they are saved.
 */
export function TimesPreview({ slug, rules }: { slug: string; rules: BookingRules }) {
  const W = settingsWords.ordering;
  const sf = useStorefront(slug).data?.storefront;
  const now = useNow();
  const [day, setDay] = React.useState<string | null>(null);
  const [time, setTime] = React.useState<string | null>(null);
  const days = React.useMemo(
    () =>
      sf && now
        ? scheduleDays({ ...sf, ...rules }, [], [], { slotCounts: {}, itemCounts: {} }, now).days
        : null,
    [sf, now, rules],
  );
  if (!days || !now) return <Skeleton className="h-72 w-full rounded-2xl" />;
  const open = days.filter((d) => d.state === 'open');
  const shown = open.slice(0, PV_DAYS);
  const current = shown.find((d) => d.date === day) ?? shown[0];
  const today = manilaDate(now);
  const times = current?.slots.slice(0, PV_TIMES) ?? [];
  const picked = times.find((t) => t.at === time) ?? times[0];
  const opens = sf && current ? intervalsForDate(sf, current.date)[0]?.start : undefined;
  return (
    <Themed slug={slug}>
      <Card className="gap-3 p-4">
        <p className="text-lg font-bold text-foreground">{W.pvTitle}</p>
        {current ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {shown.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={d.date === current.date}
                  onClick={() => setDay(d.date)}
                  className="h-11 rounded-xl border border-border px-3.5 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-shop-10 aria-pressed:bg-shop-10 aria-pressed:text-shop-10-foreground"
                >
                  {d.date === today
                    ? W.pvToday
                    : formatManila(manilaToDate(d.date, '12:00'), 'date').replace(/ \w+$/, '')}
                </button>
              ))}
              {open.length > shown.length ? (
                <span className="text-sm text-muted-foreground">
                  {W.pvMoreDays(open.length - shown.length)}
                </span>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {current.date === today
                ? W.pvReady(rules.prepMinutes)
                : opens
                  ? W.pvOpens(formatClock(opens))
                  : null}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {times.map((t) => (
                <button
                  key={t.at}
                  type="button"
                  aria-pressed={t.at === picked?.at}
                  onClick={() => setTime(t.at)}
                  className="h-11 rounded-xl border border-border text-sm font-semibold text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-shop-10 aria-pressed:bg-shop-10-soft aria-pressed:text-shop-10-soft-foreground"
                >
                  {formatClock(t.at)}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{W.pvNone}</p>
        )}
      </Card>
    </Themed>
  );
}

/**
 * The checkout's "How do you want to pay?" for a pickup order (T156): the same icons, labels and
 * Recommended badge, and the picked way's details with its QR. Tap a way to see it; it starts on the
 * first transfer, so a QR just uploaded shows right away. With a downpayment on (T195) it shows an order
 * booked ahead: only ways to send money, the part to send now and the rest at pickup.
 */
export function PaymentsPreview({
  slug,
  payments,
  sampleTotal,
  downpayment,
  qrSrc,
}: {
  slug: string;
  payments: readonly PaymentAccount[];
  sampleTotal: number;
  // Asked for on orders booked ahead (T195): the preview becomes such an order.
  downpayment: Downpayment | null;
  // The QR to show for an account: a photo just uploaded on this phone, or the saved one.
  qrSrc: (account: PaymentAccount) => string | null;
}) {
  const W = settingsWords.payments;
  const C = words.checkout;
  // A pickup order: no cash on delivery; QR Ph only with its QR (checkout-rules, T107).
  const shown = payments.filter(
    (p) =>
      p.method !== 'cod' &&
      (p.method !== 'qr_ph' || p.qr) &&
      (downpayment === null || isTransfer(p.method)),
  );
  const sendNow = downpayment ? downpaymentAmount(downpayment, sampleTotal) : sampleTotal;
  const later = sampleTotal - sendNow;
  const D = words.shop.downpayment;
  const banks = shown.filter((p) => p.method === 'bank').length;
  const firstTransfer = shown.find((p) => isTransfer(p.method));
  const [picked, setPicked] = React.useState<string | null>(null);
  const current = shown.find((p) => p.id === picked) ?? firstTransfer ?? shown[0];
  const qr = current && isTransfer(current.method) ? qrSrc(current) : null;
  return (
    <Themed slug={slug}>
      <Card className="gap-3 py-5">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="text-base font-semibold text-foreground">{W.pvTitle}</p>
            <p className="text-xs text-muted-foreground">{downpayment ? W.pvBooked : W.pvHint}</p>
          </div>
          <ul className="flex flex-col gap-2">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === current?.id}
                  onClick={() => setPicked(p.id)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-shop-10 aria-pressed:bg-shop-10-soft"
                >
                  <PayMethodBadge method={p.method} />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 font-medium text-foreground">
                    {banks > 1 ? paymentLabel(p) : words.shop.paymentMethod[p.method]}
                    {p.id === firstTransfer?.id ? (
                      <Badge variant="secondary" radius="full">
                        {C.recommended}
                      </Badge>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {current && isTransfer(current.method) ? (
            <div className="flex flex-col gap-2 rounded-3xl bg-muted/60 p-3">
              <span className="px-1 text-sm font-semibold text-foreground">
                {C.transferDetails}
              </span>
              {current.method === 'bank' && current.bank ? (
                <PreviewRow label={C.bank} value={paymentLabel(current)} />
              ) : null}
              {current.accountName ? (
                <PreviewRow label={C.accountName} value={current.accountName} />
              ) : null}
              {current.accountNumber ? (
                <PreviewRow label={C.accountNumber} value={current.accountNumber} />
              ) : null}
              {later > 0 ? <SplitRow label={D.orderTotal} amount={sampleTotal} /> : null}
              <PreviewRow label={C.amountToPay} value={C.sendExactly(formatPeso(sendNow))} strong />
              {later > 0 ? <SplitRow label={D.rest('pickup')} amount={later} strong /> : null}
              {qr ? (
                <div className="flex justify-center rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
                  <img
                    src={qr}
                    alt={W.pvQrAlt(paymentLabel(current))}
                    className="size-40 rounded-lg object-contain"
                  />
                </div>
              ) : (
                <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                  <QrCodeIcon aria-hidden className="size-4" />
                  {W.pvNoQr}
                </p>
              )}
            </div>
          ) : current ? (
            <p className="flex items-center gap-2 rounded-2xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
              <BanknoteIcon aria-hidden className="size-4" />
              {W.help[current.method]}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </Themed>
  );
}

function SplitRow({
  label,
  amount,
  strong = false,
}: {
  label: string;
  amount: number;
  strong?: boolean;
}) {
  return (
    <p className="flex justify-between gap-3 px-3.5 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('text-foreground tabular-nums', strong && 'font-semibold')}>
        {formatPeso(amount)}
      </span>
    </p>
  );
}

function PreviewRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex min-h-14 items-center justify-between gap-3 rounded-2xl px-3.5 py-2',
        strong ? 'bg-shop-10-soft text-shop-10-soft-foreground' : 'bg-card',
      )}
    >
      <div className="flex min-w-0 flex-col">
        <span className={cn('text-xs', strong ? 'font-medium' : 'text-muted-foreground')}>
          {label}
        </span>
        <span
          className={cn(
            'break-words tabular-nums',
            strong ? 'text-lg font-extrabold' : 'font-semibold',
          )}
        >
          {value}
        </span>
      </div>
      <CopyIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </div>
  );
}
