import {
  BadgeDollarSignIcon,
  CalendarClockIcon,
  CameraIcon,
  ChartNoAxesColumnIcon,
  CrownIcon,
  EyeIcon,
  HandCoinsIcon,
  PackageCheckIcon,
  PauseIcon,
  ReceiptTextIcon,
  ScanBarcodeIcon,
  SettingsIcon,
  ShieldCheckIcon,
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
  type CashierLimit,
  type StaffRole,
} from '@smartapp/core';

const A = abilityWords;

export const JOB_ICONS: Readonly<Record<StaffRole, LucideIcon>> = {
  owner: CrownIcon,
  manager: ShieldCheckIcon,
  cashier: ScanBarcodeIcon,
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
): Ability => ({ id, icon, label, access: { owner: 'yes', manager, cashier } });

/** What each job can do, said the way packages/core/src/permissions.ts and the cashier's limit decide it. */
export function abilities(limit: CashierLimit): readonly Ability[] {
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
    row('steps', PackageCheckIcon, A.steps, 'yes', 'yes'),
    row('stamps', StampIcon, A.stamps, 'yes', 'yes'),
    row('addMember', UsersIcon, A.addMember, 'yes', 'yes'),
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
