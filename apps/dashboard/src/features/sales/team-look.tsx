import { RocketIcon } from 'lucide-react';
import { callName, salesWords, type SalesData, type SalesSeller } from '@smartapp/core';
import { cn } from 'cn';
import { StaffFace, staffName } from '@/app/team/staff-face';

// One colour per person, the same in the bar and the list. The app has its own.
const FILL = [
  'bg-chart-1',
  'bg-chart-4',
  'bg-chart-3',
  'bg-chart-2',
  'bg-chart-5',
  'bg-foreground/50',
] as const;

export interface SellerRow {
  key: string;
  seller: SalesSeller;
  // "Jen", or "Jen S." when there are two.
  name: string;
  bar: string;
}

/** Who took the orders, the most first and the app last, each with a short name and a colour. */
export function sellerRows({ sellers }: SalesData): SellerRow[] {
  const people = sellers.flatMap((s) => (s.who.kind === 'person' ? [staffName(s.who.face)] : []));
  const rows = sellers.map((seller, i): SellerRow => {
    if (seller.who.kind === 'app')
      return { key: 'app', seller, name: salesWords.team.app, bar: 'bg-chart-6' };
    return {
      key: seller.who.face.id,
      seller,
      name: callName(staffName(seller.who.face), people),
      bar: FILL[i % FILL.length] ?? FILL[0],
    };
  });
  return [...rows.filter((r) => r.key !== 'app'), ...rows.filter((r) => r.key === 'app')];
}

/** A seller's face, or a rocket for the orders that came in by themselves. */
export function SellerFace({ seller, size = 'md' }: { seller: SalesSeller; size?: 'sm' | 'md' }) {
  if (seller.who.kind === 'person')
    return <StaffFace person={seller.who.face} size={size} badge={false} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
        size === 'sm' ? 'size-8 *:size-4' : 'size-11 *:size-5',
      )}
    >
      <RocketIcon />
    </span>
  );
}
