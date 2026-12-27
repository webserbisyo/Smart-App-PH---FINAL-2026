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

export const PRO_GROUPS = [
  { id: 'trust', title: 'Trust your team' },
  { id: 'counter', title: 'Move faster at the counter' },
  { id: 'know', title: 'Know your numbers' },
  { id: 'back', title: 'Bring customers back' },
] as const;
export type ProGroupId = (typeof PRO_GROUPS)[number]['id'];

export interface ProFeature {
  id: ProFeatureId;
  group: ProGroupId;
  icon: LucideIcon;
  tone: string;
  name: string;
  line: string;
  // What it does for the shop, in three short lines.
  points: readonly [string, string, string];
  // Where it lives, and the word on its button.
  where: string;
  open: string;
  to:
    | '/team'
    | '/team/jobs'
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
    group: 'trust',
    icon: IdCardIcon,
    tone: 'bg-chart-1/15 text-chart-1',
    name: 'Team logins',
    line: 'Up to 5 people, each with a face and a PIN',
    points: [
      'Everyone opens the app on their own job',
      'Manager, cashier and kitchen see only their work',
      'Log anyone out from your phone',
    ],
    where: 'Team in the menu',
    open: 'Open Team',
    to: '/team',
  },
  {
    id: 'safe',
    group: 'trust',
    icon: ShieldCheckIcon,
    tone: 'bg-warning-soft text-warning-text',
    name: 'Safe money',
    line: 'Big amounts going out wait for your yes',
    points: [
      'You pick how much a cashier can give back alone',
      'Drawers are counted without seeing the answer',
      'Every peso that leaves has a name on it',
    ],
    where: 'Orders and Team',
    open: 'Pick the money limit',
    to: '/team/jobs',
  },
  {
    id: 'kitchen',
    group: 'counter',
    icon: ChefHatIcon,
    tone: 'bg-chart-2/15 text-chart-2',
    name: 'Kitchen screen',
    line: 'A tablet that shows only what to make or pack',
    points: [
      'New orders arrive by themselves, with a sound',
      'Late ones stand out from across the room',
      'Tap what is done, no paper',
    ],
    where: 'Under Orders',
    open: 'Open the screen',
    to: '/kitchen',
  },
  {
    id: 'sales',
    group: 'know',
    icon: ChartNoAxesColumnIcon,
    tone: 'bg-chart-4/15 text-chart-4',
    name: 'Sales page',
    line: 'Best sellers, busy hours, what you really earn',
    points: [
      'Tap any day to see what made it good',
      'See which items rise and which go quiet',
      'Try a new price before you change it',
    ],
    where: 'Sales in the menu',
    open: 'Open Sales',
    to: '/sales',
  },
  {
    id: 'stock',
    group: 'know',
    icon: PackageIcon,
    tone: 'bg-success-soft text-success-text',
    name: 'Stock counts',
    line: 'Know what runs out before it does',
    points: [
      'You pick which items to count',
      'It tells you what to buy next',
      'At zero, your app stops selling it',
    ],
    where: 'A tab in Menu',
    open: 'Open Stock',
    to: '/catalog/stock',
  },
  {
    id: 'vouchers',
    group: 'back',
    icon: TicketPercentIcon,
    tone: 'bg-chart-5/15 text-chart-5',
    name: 'Vouchers',
    line: 'Codes for pesos off, free items or free delivery',
    points: [
      'Set how many, for whom and until when',
      'Share one in a tap',
      'See the sales each one brought back',
    ],
    where: 'A tab in Members',
    open: 'Open Vouchers',
    to: '/members/vouchers',
  },
  {
    id: 'points',
    group: 'back',
    icon: CoinsIcon,
    tone: 'bg-highlight/20 text-warning-text',
    name: 'Points',
    line: 'Spend more, earn more. Use it instead of stamps',
    points: [
      'Every ₱50 earns a point',
      'Customers choose their own prize',
      'Stamps or points, you decide',
    ],
    where: 'Members, Stamp card',
    open: 'Choose stamps or points',
    to: '/members/stamp-card',
  },
  {
    id: 'receipt',
    group: 'counter',
    icon: ReceiptTextIcon,
    tone: 'bg-chart-3/15 text-chart-3',
    name: 'Receipt editor',
    line: 'Your logo, message and QR on every receipt',
    points: [
      'Your own last line, like “Salamat po!”',
      'Shows how close they are to the prize',
      'Fits small and big receipt paper',
    ],
    where: 'Settings, Receipt',
    open: 'Open Receipt',
    to: '/settings/receipt',
  },
];

/** The picture of a feature: the real page, in public/pro. */
export function featurePicture(id: ProFeatureId): string {
  return `${import.meta.env.BASE_URL}pro/${id}.webp`;
}
