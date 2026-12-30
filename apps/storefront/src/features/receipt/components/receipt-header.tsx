'use client';

import { useMemo, type ReactNode } from 'react';
import {
  artPath,
  formatPeso,
  words,
  type OrderReceipt,
  type OrderType,
  type ShopKind,
  type Storefront,
} from '@smartapp/core';
import { paidWays, splitRows } from '@smartapp/core/rules/order-summary';
import { Badge } from '@smartapp/ui/components/reui/badge';
import {
  Timeline,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@smartapp/ui/components/reui/timeline';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { cn } from '@smartapp/ui/lib/utils';
import {
  BikeIcon,
  CheckIcon,
  Clock3Icon,
  FootprintsIcon,
  MapPinIcon,
  ShoppingBagIcon,
  TimerIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { useNow } from '@smartapp/data';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import {
  formatManilaDateTime,
  formatManilaTime,
  formatOrderNumber,
  isOrderCancelled,
  readyAboutAt,
  resolveReceiptSteps,
  type ReceiptStepItem,
} from '../receipt-rules';
import { paymentChip, receiptHero, statusChip, stepIcon, type ReceiptChip } from '../receipt-look';

export interface ReceiptHeaderProps {
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
  readonly justPlaced?: boolean;
}

/** The success check that draws itself (draw-check motion, off under reduced motion). */
function DrawnCheck({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 items-center justify-center rounded-full bg-success text-success-foreground shadow-md ring-4 ring-card',
        className,
      )}
    >
      <DrawnCheckIcon />
    </span>
  );
}

function Chip({ chip, check = false }: { chip: ReceiptChip; check?: boolean }) {
  const Icon = chip.icon;
  return (
    <Badge variant={chip.tone} size="xl" radius="full" className="gap-1.5 px-2.5">
      {check ? (
        <DrawnCheckIcon className="size-3.5" />
      ) : (
        <Icon aria-hidden="true" className="size-3.5" />
      )}
      {chip.label}
    </Badge>
  );
}

const TYPE_ICON: Record<OrderType, LucideIcon> = {
  walk_in: FootprintsIcon,
  pickup: ShoppingBagIcon,
  delivery: BikeIcon,
};

/** One icon row on the ticket: type, placed, ready about, payment, delivery address. */
function TicketRow({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-start gap-2.5 text-sm">
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 pt-1 text-pretty break-words">{children}</span>
    </li>
  );
}

// The tear line between the ticket's parts: a dashed rule with a notch cut into each side.
function Perforation() {
  return (
    <div aria-hidden="true" className="-mx-5 flex items-center sm:-mx-6">
      <span className="-ml-3 size-6 shrink-0 rounded-full bg-shop-60" />
      <span className="mx-2 flex-1 border-t-2 border-dashed" />
      <span className="-mr-3 size-6 shrink-0 rounded-full bg-shop-60" />
    </div>
  );
}

// The steps' states as the ReUI state variants read them (state-completed, state-active, state-inactive).
const ITEM_STATE = { completed: 'completed', current: 'active', upcoming: 'inactive' } as const;

/**
 * The order's steps as a vertical list (c-timeline-3, decision R48): each step has its own icon in a
 * circle, a check once done, the step happening now in the shop colour with a soft pulse, the time on the
 * right; the line between two steps fills as the order moves.
 */
function StatusTrack({ steps, kind }: { steps: readonly ReceiptStepItem[]; kind: ShopKind }) {
  const currentIndex = steps.findIndex((s) => s.state === 'current');
  // One past the last step marks every step done.
  const value = currentIndex === -1 ? steps.length : currentIndex + 1;
  const current = steps[currentIndex];

  return (
    <div
      id="receipt-status-track"
      className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-foreground/8 sm:p-6"
    >
      <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {words.receipt.progress}
      </h2>
      <p role="status" className="sr-only">
        {current ? current.label : null}
      </p>
      <Timeline value={value} render={<ol />} aria-label={words.receipt.progress}>
        {steps.map((step, index) => {
          const Icon = stepIcon(step.id, kind);
          return (
            <TimelineItem
              key={step.id}
              step={index + 1}
              render={<li />}
              data-state={ITEM_STATE[step.state]}
              className="group-orientation-vertical/timeline:ms-12 group-orientation-vertical/timeline:not-last:pb-5"
            >
              <TimelineHeader className="flex min-h-8 items-center justify-between gap-3">
                <TimelineSeparator className="w-0.5 rounded-full bg-border group-orientation-vertical/timeline:-left-7 group-orientation-vertical/timeline:h-full-less-10 group-orientation-vertical/timeline:translate-y-9" />
                <TimelineIndicator className="flex size-8 items-center justify-center border-none bg-muted text-muted-foreground group-state-active/timeline-item:bg-primary group-state-active/timeline-item:text-primary-foreground group-state-completed/timeline-item:bg-primary group-state-completed/timeline-item:text-primary-foreground group-orientation-vertical/timeline:-left-7">
                  {step.state === 'current' ? (
                    <span className="absolute inset-0 rounded-full bg-primary opacity-30 motion-safe:animate-ping" />
                  ) : null}
                  {step.state === 'completed' ? (
                    <CheckIcon strokeWidth={3} className="relative size-4" />
                  ) : (
                    <Icon className="relative size-4" />
                  )}
                </TimelineIndicator>
                <TimelineTitle
                  render={<span />}
                  className="min-w-0 text-sm leading-snug text-pretty text-muted-foreground group-state-active/timeline-item:font-semibold group-state-active/timeline-item:text-foreground group-state-completed/timeline-item:text-foreground"
                >
                  {step.label}
                  <span className="sr-only">
                    {step.state === 'completed'
                      ? `, ${words.receipt.stepDone}`
                      : step.state === 'current'
                        ? `, ${words.receipt.stepNow}`
                        : ''}
                  </span>
                </TimelineTitle>
                {step.timestamp ? (
                  <TimelineDate className="mb-0 shrink-0 text-xs whitespace-nowrap tabular group-state-active/timeline-item:font-semibold group-state-active/timeline-item:text-shop-10-text">
                    {step.timestamp}
                  </TimelineDate>
                ) : null}
              </TimelineHeader>
            </TimelineItem>
          );
        })}
      </Timeline>
    </div>
  );
}

export function ReceiptHeader({
  order,
  storefront,
  receiptUrl,
  justPlaced = false,
}: ReceiptHeaderProps) {
  const kind = storefront.info.kind;
  const orderNo = formatOrderNumber(order.orderNo);
  const hero = receiptHero(order, kind, justPlaced);
  const status = statusChip(order.status);
  const payment = paymentChip(order);
  const cancelled = isOrderCancelled(order.status);
  const readyAt = readyAboutAt(order, storefront.prepMinutes);
  const steps = useMemo(() => resolveReceiptSteps(order, kind, readyAt), [order, kind, readyAt]);

  // "Today, 3:30 PM" once the phone knows the time; the full date on the server's first paint (Q10).
  const now = useNow();
  const typeLine = order.scheduledAt
    ? `${words.shop.orderType[order.type]} · ${words.receipt.scheduled(formatManilaDateTime(order.scheduledAt, now))}`
    : words.shop.orderType[order.type];
  const T = words.receipt.ticket;
  const { pickupNote } = storefront.info.contact;

  return (
    <section aria-labelledby="receipt-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-5 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-foreground/8 sm:p-6">
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <img
              src={artPath(hero.art)}
              alt=""
              width={80}
              height={80}
              decoding="async"
              className="motion-safe:animate-in motion-safe:zoom-in-90 motion-safe:fade-in size-20 object-contain drop-shadow-md"
            />
            {justPlaced ? <DrawnCheck className="absolute -right-1 -bottom-1" /> : null}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <h1 id="receipt-title" className="text-xl leading-tight font-bold text-balance">
              {hero.title}
            </h1>
            <p className="text-sm text-pretty text-muted-foreground">{hero.hint}</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip chip={status} />
              <Chip chip={payment} check={order.paymentStatus === 'paid'} />
            </div>
          </div>
        </div>

        <Perforation />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {words.receipt.orderLabel}
            </span>
            <div className="flex items-center gap-2">
              <span
                id="receipt-order-number"
                tabIndex={-1}
                className="text-5xl font-extrabold tracking-tight tabular outline-none"
              >
                {orderNo}
              </span>
              <CopyButton
                value={orderNo}
                label={words.receipt.copyNumber(orderNo)}
                iconOnly
                className="size-11 rounded-full"
              />
            </div>
            <ul className="mt-3 grid gap-2.5">
              <TicketRow icon={TYPE_ICON[order.type]}>
                <span className="font-medium">{typeLine}</span>
              </TicketRow>
              <TicketRow icon={Clock3Icon}>
                <span className="tabular">
                  {T.placed(formatManilaDateTime(order.placedAt, now))}
                </span>
              </TicketRow>
              {readyAt && !cancelled ? (
                <TicketRow icon={TimerIcon}>
                  <span className="tabular">{T.readyAbout(formatManilaTime(readyAt))}</span>
                </TicketRow>
              ) : null}
              <TicketRow icon={WalletIcon}>
                <span className="tabular">
                  {T.paidWith(paidWays(order), formatPeso(order.totals.total))}
                </span>
                {/* Paid in parts (T195): what is sent or paid first, and what is left for the shop. */}
                {splitRows(order).map((row) => (
                  <span key={row.label} className="flex justify-between gap-6 tabular">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-medium">{row.amount}</span>
                  </span>
                ))}
              </TicketRow>
              {order.deliveryAddress ? (
                <TicketRow icon={MapPinIcon}>
                  <span className="text-muted-foreground">{order.deliveryAddress}</span>
                </TicketRow>
              ) : null}
              {/* How to find the shop (T229). Its address is on the slip below, so the QR stays in view. */}
              {order.type === 'pickup' && !cancelled && pickupNote ? (
                <TicketRow icon={MapPinIcon}>
                  <span className="text-muted-foreground">{pickupNote}</span>
                </TicketRow>
              ) : null}
            </ul>
          </div>

          {/* The QR stays black on white on every shop so any scanner reads it. A cancelled or expired
              order has nothing to show at pickup, so no code (T170). */}
          {cancelled ? null : (
            <figure className="flex shrink-0 flex-col items-center gap-2 self-center rounded-2xl bg-paper p-3 text-paper-foreground ring-1 ring-foreground/8">
              <QRCode value={receiptUrl} size={160}>
                <QRCodeSvg
                  role="img"
                  aria-label={words.receipt.qrLabel(orderNo)}
                  className="rounded-sm"
                />
              </QRCode>
              <figcaption className="flex flex-col items-center gap-0.5 text-center">
                {/* The pickup code (O6): the shop types it in Find order at hand-over. */}
                <span
                  id="receipt-pickup-code"
                  className="text-2xl font-extrabold tracking-widest tabular"
                >
                  {words.receipt.pickupCode(order.pickupCode)}
                </span>
                <span className="text-xs font-medium">
                  {order.type === 'delivery' ? words.receipt.qrLive : words.receipt.showAtPickup}
                </span>
                {order.scheduledAt && order.type !== 'walk_in' ? (
                  <span className="text-xs font-semibold tabular">
                    {words.location.summary(
                      order.type,
                      formatManilaDateTime(order.scheduledAt, now),
                    )}
                  </span>
                ) : null}
              </figcaption>
            </figure>
          )}
        </div>
      </div>

      {cancelled ? null : <StatusTrack steps={steps} kind={kind} />}
    </section>
  );
}
