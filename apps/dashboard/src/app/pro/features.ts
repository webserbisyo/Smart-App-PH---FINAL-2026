import {
  ActivityIcon,
  BadgePercentIcon,
  ChartNoAxesColumnIcon,
  ChefHatIcon,
  IdCardIcon,
  MailIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  TicketPercentIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { proWords } from '@smartapp/core';

const F = proWords.features;

export const PRO_GROUPS = ['trust', 'counter', 'know', 'back'] as const;
export type ProGroup = (typeof PRO_GROUPS)[number];
export type ProFeatureId = keyof typeof proWords.features;

export interface ProFeature {
  id: ProFeatureId;
  group: ProGroup;
  icon: LucideIcon;
  tone: string;
  name: string;
  line: string;
  points: readonly string[];
  // Where it lives, and the word on its button.
  where: string;
  open: string;
  to:
    | '/settings/notifications'
    | '/settings/receipt'
    | '/team'
    | '/team/jobs'
    | '/team/activity'
    | '/team/drawers'
    | '/kitchen'
    | '/orders/new'
    | '/sales'
    | '/catalog/stock'
    | '/members/vouchers';
}

/**
 * What Pro adds (T225), one entry for each part that works today: a part joins this list in the same pull
 * request that builds it, so the page never promises something the shop can't open.
 */
export const PRO_FEATURES: readonly ProFeature[] = [
  {
    ...F.team,
    id: 'team',
    group: 'trust',
    icon: IdCardIcon,
    tone: 'bg-chart-3/15 text-chart-3',
    to: '/team',
  },
  {
    ...F.approvals,
    id: 'approvals',
    group: 'trust',
    icon: ShieldCheckIcon,
    tone: 'bg-chart-5/15 text-chart-5',
    to: '/team/jobs',
  },
  {
    ...F.drawers,
    id: 'drawers',
    group: 'trust',
    icon: WalletIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    to: '/team/drawers',
  },
  {
    ...F.activity,
    id: 'activity',
    group: 'trust',
    icon: ActivityIcon,
    tone: 'bg-chart-4/15 text-chart-4',
    to: '/team/activity',
  },
  {
    ...F.discounts,
    id: 'discounts',
    group: 'counter',
    icon: BadgePercentIcon,
    tone: 'bg-chart-5/15 text-chart-5',
    to: '/orders/new',
  },
  {
    ...F.kitchen,
    id: 'kitchen',
    group: 'counter',
    icon: ChefHatIcon,
    tone: 'bg-chart-2/15 text-chart-2',
    to: '/kitchen',
  },
  {
    ...F.receipt,
    id: 'receipt',
    group: 'counter',
    icon: ReceiptTextIcon,
    tone: 'bg-chart-3/15 text-chart-3',
    to: '/settings/receipt',
  },
  {
    ...F.sales,
    id: 'sales',
    group: 'know',
    icon: ChartNoAxesColumnIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    to: '/sales',
  },
  {
    ...F.stock,
    id: 'stock',
    group: 'know',
    icon: PackageIcon,
    tone: 'bg-chart-2/15 text-chart-2',
    to: '/catalog/stock',
  },
  {
    ...F.vouchers,
    id: 'vouchers',
    group: 'back',
    icon: TicketPercentIcon,
    tone: 'bg-chart-5/15 text-chart-5',
    to: '/members/vouchers',
  },
  {
    ...F.emails,
    id: 'emails',
    group: 'counter',
    icon: MailIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    to: '/settings/notifications',
  },
];

/** The picture of a part: its real page, in public/pro. */
export function proPicture(id: ProFeatureId): string {
  return `${import.meta.env.BASE_URL}pro/${id}.webp`;
}
