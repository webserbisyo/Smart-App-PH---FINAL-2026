import {
  BadgeDollarSignIcon,
  CalculatorIcon,
  CalendarClockIcon,
  CameraIcon,
  ChefHatIcon,
  ChartNoAxesColumnIcon,
  CrownIcon,
  EyeIcon,
  HandCoinsIcon,
  HandHeartIcon,
  PackageCheckIcon,
  PackageIcon,
  PackageXIcon,
  PauseIcon,
  ReceiptTextIcon,
  ScanBarcodeIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StampIcon,
  TagIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  abilityWords,
  formatPeso,
  GIVE_BACK_LIMITS,
  TAKES_CARDS,
  type CashierLimit,
  type ShopKind,
  type StaffRole,
} from '@smartapp/core';

const A = abilityWords;

const COUNTER = { owner: CrownIcon, manager: ShieldCheckIcon, cashier: ScanBarcodeIcon } as const;

/** Each job's icon; who makes the orders cooks in a food shop and packs in a retail shop (T228). */
export const JOB_ICONS: Readonly<Record<ShopKind, Readonly<Record<StaffRole, LucideIcon>>>> = {
  food: { ...COUNTER, kitchen: ChefHatIcon },
  retail: { ...COUNTER, kitchen: PackageCheckIcon },
};

export const LIMIT_ICONS: Readonly<Record<CashierLimit, LucideIcon>> = {
  ask: ShieldCheckIcon,
  small: HandCoinsIcon,
  big: WalletIcon,
  open: EyeIcon,
};

// yes: does it alone. ask: someone with more rights has to do it. see: looks, can't change. no: not shown.
export const ACCESSES = ['yes', 'ask', 'see', 'no'] as const;
export type Access = (typeof ACCESSES)[number];

export interface Ability {
  id: string;
  icon: LucideIcon;
  label: string;
  access: Readonly<Record<StaffRole, Access>>;
}

const row = (
  id: string,
  icon: LucideIcon,
  label: string,
  manager: Access,
  cashier: Access,
  kitchen: Access = 'no',
): Ability => ({ id, icon, label, access: { owner: 'yes', manager, cashier, kitchen } });

/** What each job can do, said the way packages/core/src/permissions.ts and the cashier's limit decide it. */
export function abilities(limit: CashierLimit, kind: ShopKind): readonly Ability[] {
  const { each } = GIVE_BACK_LIMITS[limit];
  const giveBack =
    each === null
      ? [row('giveBack', HandCoinsIcon, A.giveBack, 'yes', 'yes')]
      : each === 0
        ? [row('giveBack', HandCoinsIcon, A.giveBack, 'yes', 'ask')]
        : [
            row('giveBackSmall', HandCoinsIcon, A.giveBackSmall(formatPeso(each)), 'yes', 'yes'),
            row('giveBackMore', BadgeDollarSignIcon, A.giveBackMore, 'yes', 'ask'),
          ];
  return [
    row('orders', ReceiptTextIcon, A.orders, 'yes', 'yes'),
    row('ready', PackageCheckIcon, A.ready, 'yes', 'yes', 'yes'),
    row('steps', ShoppingBagIcon, A.steps, 'yes', 'yes'),
    row('soldOut', PackageXIcon, A.soldOut, 'yes', 'yes', 'yes'),
    row('stamps', StampIcon, A.stamps, 'yes', 'yes'),
    row('addMember', UsersIcon, A.addMember, 'yes', 'yes'),
    row('drawer', CalculatorIcon, A.drawer, 'yes', 'yes'),
    row('stock', PackageIcon, A.stock, 'yes', 'no'),
    ...(TAKES_CARDS[kind] ? [row('cards', HandHeartIcon, A.cards, 'yes', 'yes')] : []),
    ...giveBack,
    row('photos', CameraIcon, A.photos, 'yes', 'see'),
    row('prices', TagIcon, A.prices, 'see', 'see'),
    row('sales', ChartNoAxesColumnIcon, A.sales, 'yes', 'no'),
    row('pause', PauseIcon, A.pause, 'yes', 'no'),
    row('rules', CalendarClockIcon, A.rules, 'no', 'no'),
    row('people', UserPlusIcon, A.people, 'no', 'no'),
    row('settings', SettingsIcon, A.settings, 'no', 'no'),
  ];
}
