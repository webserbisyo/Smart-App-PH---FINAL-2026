import { BikeIcon, CoinsIcon, GiftIcon, PercentIcon, type LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import { ItemPic } from '@/app/pro/photo';

export const VOUCHER_KINDS = ['pesos', 'percent', 'item', 'delivery'] as const;
export type VoucherKind = (typeof VOUCHER_KINDS)[number];

export interface Voucher {
  id: string;
  kind: VoucherKind;
  // "₱50 off", "Free Kanto Fries".
  gives: string;
  photo: string | null;
  code: string;
  rule: string;
  who: string;
  used: number;
  limit: number;
  // Centavos of the orders that used it.
  sales: number;
  cost: number;
  ends: string;
  on: boolean;
}

export const KIND_LOOK: Readonly<
  Record<VoucherKind, { icon: LucideIcon; label: string; tone: string }>
> = {
  pesos: { icon: CoinsIcon, label: 'Pesos off', tone: 'bg-chart-1' },
  percent: { icon: PercentIcon, label: 'Percent off', tone: 'bg-chart-4' },
  item: { icon: GiftIcon, label: 'Free item', tone: 'bg-chart-2' },
  delivery: { icon: BikeIcon, label: 'Free delivery', tone: 'bg-chart-5' },
};

/** A voucher drawn as a real ticket: a coloured stub, two cut notches and the code. */
export function VoucherTicket({
  voucher,
  className,
}: {
  voucher: Pick<Voucher, 'kind' | 'gives' | 'photo' | 'code' | 'rule' | 'ends' | 'on'>;
  className?: string | undefined;
}) {
  const look = KIND_LOOK[voucher.kind];
  const Icon = look.icon;
  return (
    <div
      className={cn(
        'relative flex min-h-28 min-w-0 overflow-hidden rounded-2xl border bg-card',
        !voucher.on && 'opacity-60 grayscale',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative flex w-24 shrink-0 items-center justify-center text-primary-foreground',
          look.tone,
        )}
      >
        {voucher.photo ? (
          <ItemPic
            name={voucher.gives}
            photo={voucher.photo}
            width={128}
            className="size-16 ring-3 ring-card/60"
          />
        ) : (
          <Icon className="size-10" strokeWidth={2} />
        )}
      </span>
      {/* The two notches where a paper ticket tears. */}
      <span
        aria-hidden="true"
        className="absolute -top-2.5 left-21.5 size-5 rounded-full border bg-background"
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-2.5 left-21.5 size-5 rounded-full border bg-background"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-l-2 border-dashed py-3 pr-3.5 pl-5">
        <p className="line-clamp-2 text-xl leading-tight font-extrabold">{voucher.gives}</p>
        <p className="truncate text-sm text-muted-foreground">{voucher.rule}</p>
        <p className="flex items-center gap-2 pt-0.5">
          <span className="rounded-md border border-dashed border-border-strong px-2 py-0.5 text-sm font-extrabold tracking-wider">
            {voucher.code}
          </span>
          <span className="truncate text-xs text-muted-foreground">{voucher.ends}</span>
        </p>
      </div>
    </div>
  );
}
