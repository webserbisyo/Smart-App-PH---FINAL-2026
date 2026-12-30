import {
  ChartNoAxesColumnIcon,
  ExternalLinkIcon,
  HouseIcon,
  IdCardIcon,
  MessageCircleIcon,
  PackageIcon,
  QrCodeIcon,
  ReceiptTextIcon,
  RocketIcon,
  SettingsIcon,
  UsersIcon,
  UtensilsIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import type { CatalogIcon, StaffRole } from '@smartapp/core';

export const NAV_PLACEMENTS = ['dock', 'more'] as const;
export type NavPlacement = (typeof NAV_PLACEMENTS)[number];

export type NavWordKey =
  | 'home'
  | 'orders'
  | 'messages'
  | 'catalog'
  | 'members'
  | 'sales'
  | 'team'
  | 'drawer'
  | 'editor'
  | 'insights'
  | 'settings';

// The catalog icon depends on the shop kind, so it comes from vocab().catalogIcon.
export const CATALOG_ICONS: Record<CatalogIcon, LucideIcon> = {
  utensils: UtensilsIcon,
  package: PackageIcon,
};

// The one nav list. Sidebar, rail and dock read it through useNavItems(); `more` is what the phone keeps
// on Your shop, behind the owner's picture (T192).
export const NAV = [
  { id: 'home', path: '/', icon: HouseIcon, words: 'home', placement: 'dock' },
  { id: 'orders', path: '/orders', icon: ReceiptTextIcon, words: 'orders', placement: 'dock' },
  // Messages (T192): payment photos and order chats, once behind the floating button on Orders.
  {
    id: 'messages',
    path: '/messages',
    icon: MessageCircleIcon,
    words: 'messages',
    placement: 'dock',
  },
  { id: 'members', path: '/members', icon: UsersIcon, words: 'members', placement: 'dock' },
  // My drawer (T232), for the job that sits at the counter; the owner and a manager find it in Team.
  {
    id: 'drawer',
    path: '/drawer',
    icon: WalletIcon,
    words: 'drawer',
    placement: 'dock',
    pro: true,
    job: 'cashier',
  },
  { id: 'catalog', path: '/catalog', icon: 'catalog', words: 'catalog', placement: 'more' },
  // Sales (T233): what sells, when, who sold it and what is left, only for shops on Pro.
  {
    id: 'sales',
    path: '/sales',
    icon: ChartNoAxesColumnIcon,
    words: 'sales',
    placement: 'more',
    pro: true,
  },
  // Team (T226): what was done in the shop and by whom, only for shops on Pro.
  { id: 'team', path: '/team', icon: IdCardIcon, words: 'team', placement: 'more', pro: true },
  // My App (T113): the shop's own app, our main feature, so it gets a rocket and a moving border.
  {
    id: 'editor',
    path: '/editor',
    icon: RocketIcon,
    words: 'editor',
    placement: 'more',
    featured: true,
  },
  // Insights is hidden for launch (decision T69): its 7 and 30 day trends live on Home, and /insights
  // opens them. Put this back to bring the page back.
  // {
  //   id: 'insights',
  //   path: '/insights',
  //   icon: ChartColumnIcon,
  //   words: 'insights',
  //   placement: 'more',
  // },
  { id: 'settings', path: '/settings', icon: SettingsIcon, words: 'settings', placement: 'more' },
] as const satisfies readonly {
  id: string;
  path: string;
  icon: LucideIcon | 'catalog';
  words: NavWordKey;
  placement: NavPlacement;
  featured?: boolean;
  pro?: boolean;
  // Only in this job's menu.
  job?: StaffRole;
}[];

export type NavPath = (typeof NAV)[number]['path'];

// Shop links at the foot of the sidebar and on Your shop.
export const FOOTER_ICONS = {
  viewMyShop: ExternalLinkIcon,
  shareMyShop: QrCodeIcon,
} as const satisfies Record<string, LucideIcon>;
