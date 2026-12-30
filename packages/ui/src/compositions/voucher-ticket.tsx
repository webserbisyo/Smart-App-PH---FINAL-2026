import type { ReactNode } from 'react';
import { BikeIcon, CoinsIcon, GiftIcon, PercentIcon, type LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import type { ImageSources } from '@smartapp/core/media';
import { ShopImage } from './shop-image';

export type VoucherTicketKind = 'pesos' | 'percent' | 'item' | 'delivery';

/** Each kind's icon, its ticket's colour and the same colour as a soft tile. */
export const VOUCHER_LOOK: Readonly<
  Record<VoucherTicketKind, { icon: LucideIcon; tone: string; soft: string }>
> = {
  pesos: { icon: CoinsIcon, tone: 'bg-chart-1', soft: 'bg-chart-1/15 text-chart-1' },
  percent: { icon: PercentIcon, tone: 'bg-chart-4', soft: 'bg-chart-4/15 text-chart-4' },
  item: { icon: GiftIcon, tone: 'bg-chart-2', soft: 'bg-chart-2/15 text-chart-2' },
  delivery: { icon: BikeIcon, tone: 'bg-chart-5', soft: 'bg-chart-5/15 text-chart-5' },
};

export interface VoucherTicketProps {
  kind: VoucherTicketKind;
  gives: string;
  photo?: ImageSources | null | undefined;
  code: string;
  rule: string;
  ends: string;
  ended?: boolean | undefined;
  action?: ReactNode;
  className?: string | undefined;
}

/** A voucher drawn as a paper ticket: a coloured stub, two notches where it tears, and the code. */
export function VoucherTicket({
  kind,
  gives,
  photo,
  code,
  rule,
  ends,
  ended = false,
  action,
  className,
}: VoucherTicketProps) {
  const look = VOUCHER_LOOK[kind];
  const Icon = look.icon;
  return (
    <div
      className={cn(
        'relative flex min-h-28 min-w-0 overflow-hidden rounded-2xl border bg-card',
        ended && 'opacity-60 grayscale',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex w-24 shrink-0 items-center justify-center text-primary-foreground',
          look.tone,
        )}
      >
        {photo ? (
          <ShopImage src={photo} alt="" ratio="1:1" sizes="64px" className="size-16 rounded-xl" />
        ) : (
          <Icon className="size-10" strokeWidth={2} />
        )}
      </span>
      <span
        aria-hidden="true"
        className="absolute -top-2.5 left-21.5 size-5 rounded-full border bg-background"
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-2.5 left-21.5 size-5 rounded-full border bg-background"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-l-2 border-dashed py-3 pr-3.5 pl-5">
        <p className="line-clamp-2 text-xl leading-tight font-extrabold">{gives}</p>
        <p className="text-sm text-muted-foreground">{rule}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
          <span className="rounded-md border border-dashed border-border-strong px-2 py-0.5 text-sm font-extrabold tracking-wider">
            {code}
          </span>
          <span className="text-xs text-muted-foreground">{ends}</span>
        </p>
        {action}
      </div>
    </div>
  );
}
