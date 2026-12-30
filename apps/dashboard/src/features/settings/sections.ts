import {
  BellIcon,
  ClockIcon,
  CreditCardIcon,
  GemIcon,
  ImagesIcon,
  MonitorDownIcon,
  ReceiptTextIcon,
  ShoppingBagIcon,
  SmartphoneIcon,
  SparklesIcon,
  StoreIcon,
  TruckIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { offlineWords, proWords, receiptWords, settingsWords } from '@smartapp/core';

const t = settingsWords.sectionTitles;
const l = settingsWords.lines;

// The settings sections in three groups (decision T64): Your shop, You, Smart App. Laptops show them as
// the left sub-menu; phones as the grouped list on /settings with one status line each.
export const SETTINGS_SECTIONS = [
  { id: 'shop', group: 'shop', to: '/settings/shop', label: t.shop, line: l.shop, icon: StoreIcon },
  {
    id: 'hours',
    group: 'shop',
    to: '/settings/hours',
    label: t.hours,
    line: l.hours,
    icon: ClockIcon,
  },
  {
    id: 'ordering',
    group: 'shop',
    to: '/settings/ordering',
    label: t.ordering,
    line: l.ordering,
    icon: ShoppingBagIcon,
  },
  {
    id: 'delivery',
    group: 'shop',
    to: '/settings/delivery',
    label: t.delivery,
    line: l.delivery,
    icon: TruckIcon,
  },
  {
    id: 'payments',
    group: 'shop',
    to: '/settings/payments',
    label: t.payments,
    line: l.payments,
    icon: CreditCardIcon,
  },
  // The shop's printed receipt and this device's printer (T234): a part of Pro (useSections).
  {
    id: 'receipt',
    group: 'shop',
    to: '/settings/receipt',
    label: receiptWords.title,
    line: receiptWords.line,
    icon: ReceiptTextIcon,
  },
  {
    id: 'account',
    group: 'you',
    to: '/settings/account',
    label: t.account,
    line: l.account,
    icon: UserIcon,
  },
  {
    id: 'notifications',
    group: 'you',
    to: '/settings/notifications',
    label: t.notifications,
    line: l.notifications,
    icon: BellIcon,
  },
  // Selling without internet (T180): listed only where the shop has it on or this phone is on (useSections).
  {
    id: 'devices',
    group: 'you',
    to: '/settings/devices',
    label: offlineWords.devices.sectionTitle,
    line: offlineWords.devices.sectionLine,
    icon: SmartphoneIcon,
  },
  // Both plans side by side (T225): listed only where the shop can move to Pro or is on it (useSections).
  {
    id: 'pro',
    group: 'plan',
    to: '/settings/pro',
    label: proWords.title,
    line: proWords.line,
    icon: SparklesIcon,
  },
  { id: 'plan', group: 'plan', to: '/settings/plan', label: t.plan, line: l.plan, icon: GemIcon },
  {
    id: 'storage',
    group: 'plan',
    to: '/settings/storage',
    label: t.storage,
    line: l.storage,
    icon: ImagesIcon,
  },
  // T201: Smart App on the laptop and the phone, once a line inside Notifications.
  {
    id: 'app',
    group: 'plan',
    to: '/settings/app',
    label: t.app,
    line: l.app,
    icon: MonitorDownIcon,
  },
] as const satisfies readonly {
  id: string;
  group: 'shop' | 'you' | 'plan';
  to: `/settings/${string}`;
  label: string;
  line: string;
  icon: LucideIcon;
}[];

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id'];
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SETTINGS_GROUPS = [
  { id: 'shop', label: settingsWords.groups.shop },
  { id: 'you', label: settingsWords.groups.you },
  { id: 'plan', label: settingsWords.groups.plan },
] as const;

export function sectionOf(id: SettingsSectionId): SettingsSection {
  return SETTINGS_SECTIONS.find((s) => s.id === id) ?? SETTINGS_SECTIONS[0];
}
