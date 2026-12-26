import {
  ChartNoAxesColumnIcon,
  ChefHatIcon,
  CoinsIcon,
  IdCardIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  TicketPercentIcon,
  type LucideIcon,
} from 'lucide-react';
import { usePro } from './store.js';
import { PRO_ON } from './use-pro.js';

export const PRO_FEATURE_IDS = [
  'team',
  'safe',
  'sales',
  'kitchen',
  'stock',
  'vouchers',
  'points',
  'receipt',
] as const;
export type ProFeatureId = (typeof PRO_FEATURE_IDS)[number];

export interface ProFeature {
  id: ProFeatureId;
  icon: LucideIcon;
  tone: string;
  name: string;
  line: string;
  // Where it lives once it is on.
  where: string;
  to:
    | '/team'
    | '/team/drawers'
    | '/sales'
    | '/kitchen'
    | '/catalog/stock'
    | '/members/vouchers'
    | '/members/stamp-card'
    | '/settings/receipt';
}

export const PRO_FEATURES: readonly ProFeature[] = [
  {
    id: 'team',
    icon: IdCardIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    name: 'Team logins',
    line: 'Up to 5 people, each with a face, a job and a PIN',
    where: 'Team in the menu',
    to: '/team',
  },
  {
    id: 'safe',
    icon: ShieldCheckIcon,
    tone: 'bg-warning-soft text-warning-text',
    name: 'Safe money',
    line: 'Giving money back needs a yes. Drawers are counted blind',
    where: 'Orders and Team',
    to: '/team/drawers',
  },
  {
    id: 'sales',
    icon: ChartNoAxesColumnIcon,
    tone: 'bg-chart-4/15 text-chart-4',
    name: 'Sales page',
    line: 'Best sellers, busy hours, what you really earn',
    where: 'Sales in the menu',
    to: '/sales',
  },
  {
    id: 'kitchen',
    icon: ChefHatIcon,
    tone: 'bg-chart-2/15 text-chart-2',
    name: 'Kitchen or packing screen',
    line: 'A tablet that shows only what to make',
    where: 'Under Orders',
    to: '/kitchen',
  },
  {
    id: 'stock',
    icon: PackageIcon,
    tone: 'bg-chart-3/15 text-chart-3',
    name: 'Stock counts',
    line: 'Knows what is running low and marks it sold out at zero',
    where: 'A tab in Menu',
    to: '/catalog/stock',
  },
  {
    id: 'vouchers',
    icon: TicketPercentIcon,
    tone: 'bg-chart-5/15 text-chart-5',
    name: 'Vouchers',
    line: 'Codes for pesos off, free items or free delivery',
    where: 'A tab in Members',
    to: '/members/vouchers',
  },
  {
    id: 'points',
    icon: CoinsIcon,
    tone: 'bg-highlight/20 text-warning-text',
    name: 'Points',
    line: 'Every ₱50 earns a point. Use it instead of stamps',
    where: 'Members, Stamp card',
    to: '/members/stamp-card',
  },
  {
    id: 'receipt',
    icon: ReceiptTextIcon,
    tone: 'bg-muted text-foreground',
    name: 'Receipt editor',
    line: 'Your logo, message and QR on every receipt',
    where: 'Settings, Receipt',
    to: '/settings/receipt',
  },
];

/** A Pro part that is switched on for this shop. */
export function useProFeature(id: ProFeatureId): boolean {
  return usePro((s) => !s.off.includes(id)) && PRO_ON;
}
