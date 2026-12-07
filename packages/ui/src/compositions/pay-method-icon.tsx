import {
  BanknoteIcon,
  HandCoinsIcon,
  LandmarkIcon,
  QrCodeIcon,
  type LucideIcon,
} from 'lucide-react';
import type { PaymentMethod } from '@smartapp/core';
import { cn } from 'cn';
import { BrandMark } from './brand-mark';

// One icon per way to pay, the same in checkout, Settings and its preview (T156): GCash and Maya show
// their own marks; cash, COD, bank and QR Ph stay Lucide (QR Ph is text only, decision S15).
const LUCIDE: Record<Exclude<PaymentMethod, 'gcash' | 'maya'>, LucideIcon> = {
  cash: BanknoteIcon,
  cod: HandCoinsIcon,
  bank: LandmarkIcon,
  qr_ph: QrCodeIcon,
};

/**
 * The icon for a way to pay, at icon size. Lucide ones take the text colour; GCash and Maya are their
 * brand marks, so put them on white in dark places (`PayMethodBadge`).
 */
export function PayMethodIcon({
  method,
  className,
}: {
  method: PaymentMethod;
  className?: string | undefined;
}) {
  if (method === 'gcash' || method === 'maya') {
    return <BrandMark name={method} className={className} />;
  }
  const Icon = LUCIDE[method];
  return <Icon aria-hidden="true" className={cn('size-5 shrink-0', className)} />;
}

/**
 * The round 40 px slot a way to pay sits in (checkout options, Settings rows, previews): white for GCash
 * and Maya, the quiet muted fill for the rest.
 */
export function PayMethodBadge({
  method,
  className,
}: {
  method: PaymentMethod;
  className?: string | undefined;
}) {
  const brand = method === 'gcash' || method === 'maya';
  return (
    <span
      data-slot="pay-method-badge"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full',
        brand ? 'bg-brand-chip ring-1 ring-brand-chip-edge' : 'bg-muted text-foreground',
        className,
      )}
    >
      <PayMethodIcon method={method} className={method === 'maya' ? 'h-2.5 w-8' : undefined} />
    </span>
  );
}
