import {
  BanknoteArrowUpIcon,
  CameraIcon,
  ChartNoAxesColumnIcon,
  ChefHatIcon,
  CrownIcon,
  HandCoinsIcon,
  LockOpenIcon,
  PackageCheckIcon,
  PackagePlusIcon,
  PackageXIcon,
  ReceiptTextIcon,
  ScanBarcodeIcon,
  SettingsIcon,
  ShieldCheckIcon,
  StampIcon,
  TagIcon,
  TicketPercentIcon,
  UserPlusIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, type OwnerAvatar, type ShopKind } from '@smartapp/core';
import { PRO_FRESH } from './fresh.js';

// PROTOTYPE of the Pro plan (claude/project-thread-uix7kg). Sample people and rules, so the founder can click
// through every role on sample data. In the real build the words move to packages/core, the people come from the
// API and the rules are checked by the API again.

export const STAFF_ROLES = ['owner', 'manager', 'cashier', 'kitchen'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface RoleLook {
  name: string;
  icon: LucideIcon;
  // One line on what this person is here for.
  line: string;
  // The screen they land on after their PIN.
  opens: string;
}

const KITCHEN: Readonly<Record<ShopKind, RoleLook>> = {
  food: {
    name: 'Kitchen',
    icon: ChefHatIcon,
    line: 'Sees only what to cook',
    opens: 'Kitchen screen',
  },
  retail: {
    name: 'Packer',
    icon: PackageCheckIcon,
    line: 'Sees only what to pack',
    opens: 'Packing screen',
  },
};

export function roleLook(role: StaffRole, kind: ShopKind): RoleLook {
  switch (role) {
    case 'owner':
      return { name: 'Owner', icon: CrownIcon, line: 'Runs everything', opens: 'Home' };
    case 'manager':
      return {
        name: 'Manager',
        icon: ShieldCheckIcon,
        line: 'Runs the day when you are away',
        opens: 'Home',
      };
    case 'cashier':
      return {
        name: 'Cashier',
        icon: ScanBarcodeIcon,
        line: 'Takes orders and money',
        opens: 'New order',
      };
    case 'kitchen':
      return KITCHEN[kind];
  }
}

export interface StaffPerson {
  id: string;
  name: string;
  first: string;
  role: StaffRole;
  avatar: OwnerAvatar;
  // Clock hours of today's shift, or null when off today.
  shift: { from: number; to: number; on: boolean } | null;
  where: string;
  orders: number;
  // Centavos taken today.
  sales: number;
  stamps: number;
  // Average minutes from New to Ready or Paid.
  minutes: number;
  // The nice thing to say about them this week.
  best: string;
}

const face = (
  n: number,
  theme: 'sky' | 'mint' | 'sun' | 'blush' | 'lilac' | 'sand',
): OwnerAvatar => ({
  kind: 'face',
  style: 'bright',
  face: n,
  theme,
});

const FOOD: readonly StaffPerson[] = [
  {
    id: 'mika',
    name: 'Mika Ramos',
    first: 'Mika',
    role: 'manager',
    avatar: face(12, 'blush'),
    shift: { from: 10, to: 19, on: true },
    where: 'Own phone',
    orders: 9,
    sales: 342_500,
    stamps: 4,
    minutes: 7,
    best: 'Fixed 3 late orders this week',
  },
  {
    id: 'jen',
    name: 'Jen Flores',
    first: 'Jen',
    role: 'cashier',
    avatar: face(5, 'sun'),
    shift: { from: 10, to: 18, on: true },
    where: 'Counter tablet',
    orders: 31,
    sales: 1_184_000,
    stamps: 17,
    minutes: 3,
    best: 'Most stamps given this week',
  },
  {
    id: 'rey',
    name: 'Rey Cruz',
    first: 'Rey',
    role: 'cashier',
    avatar: face(3, 'mint'),
    shift: { from: 17, to: 22, on: false },
    where: 'Starts 5 PM',
    orders: 0,
    sales: 0,
    stamps: 0,
    minutes: 4,
    best: 'Drawer exact 6 times in a row',
  },
  {
    id: 'carlo',
    name: 'Carlo Diaz',
    first: 'Carlo',
    role: 'kitchen',
    avatar: face(1, 'sky'),
    shift: { from: 10, to: 19, on: true },
    where: 'Kitchen tablet',
    orders: 38,
    sales: 0,
    stamps: 0,
    minutes: 9,
    best: 'Ready in 9 min, 2 min faster than last week',
  },
];

const RETAIL: readonly StaffPerson[] = [
  {
    id: 'ines',
    name: 'Ines Tan',
    first: 'Ines',
    role: 'manager',
    avatar: face(6, 'lilac'),
    shift: { from: 10, to: 19, on: true },
    where: 'Own phone',
    orders: 4,
    sales: 296_000,
    stamps: 2,
    minutes: 9,
    best: 'Sent all delivery orders on time',
  },
  {
    id: 'lia',
    name: 'Lia Gomez',
    first: 'Lia',
    role: 'cashier',
    avatar: face(2, 'sun'),
    shift: { from: 10, to: 19, on: true },
    where: 'Counter tablet',
    orders: 12,
    sales: 718_000,
    stamps: 9,
    minutes: 4,
    best: 'Most stamps given this week',
  },
  {
    id: 'dan',
    name: 'Dan Perez',
    first: 'Dan',
    role: 'kitchen',
    avatar: face(8, 'sky'),
    shift: { from: 11, to: 19, on: true },
    where: 'Packing tablet',
    orders: 10,
    sales: 0,
    stamps: 0,
    minutes: 12,
    best: 'No wrong item in 40 orders',
  },
];

const STAFF: Readonly<Record<ShopKind, readonly StaffPerson[]>> = { food: FOOD, retail: RETAIL };

/** Everyone except the owner, who comes from their own profile. */
export function staffOf(kind: ShopKind): readonly StaffPerson[] {
  return PRO_FRESH ? [] : STAFF[kind];
}

/** Logins a Pro shop can have, the owner not counted. */
export const STAFF_MAX = 5;

// ---------------------------------------------------------------- what each role may do

// yes: does it alone. ask: works after a manager or the owner says yes. see: looks, can't change. no: not shown.
export type Access = 'yes' | 'ask' | 'see' | 'no';

export interface Ability {
  id: string;
  icon: LucideIcon;
  label: string;
  access: Readonly<Record<StaffRole, Access>>;
}

export interface AbilityGroup {
  title: string;
  rows: readonly Ability[];
}

const all = (
  owner: Access,
  manager: Access,
  cashier: Access,
  kitchen: Access,
): Readonly<Record<StaffRole, Access>> => ({ owner, manager, cashier, kitchen });

const ABILITY_ALONE = all('yes', 'yes', 'yes', 'no');

export const ABILITIES: readonly AbilityGroup[] = [
  {
    title: 'Every day',
    rows: [
      {
        id: 'orders',
        icon: ReceiptTextIcon,
        label: 'Take orders and payments',
        access: all('yes', 'yes', 'yes', 'no'),
      },
      {
        id: 'ready',
        icon: PackageCheckIcon,
        label: 'Mark orders ready',
        access: all('yes', 'yes', 'yes', 'yes'),
      },
      {
        id: 'soldout',
        icon: PackageXIcon,
        label: 'Mark an item sold out',
        access: all('yes', 'yes', 'yes', 'yes'),
      },
      {
        id: 'stamps',
        icon: StampIcon,
        label: 'Give stamps',
        access: all('yes', 'yes', 'yes', 'no'),
      },
      {
        id: 'photos',
        icon: CameraIcon,
        label: 'Payment photos',
        access: all('yes', 'yes', 'see', 'no'),
      },
    ],
  },
  {
    title: 'Money going out',
    rows: [
      {
        id: 'giveback',
        icon: HandCoinsIcon,
        label: 'Give money back',
        access: all('yes', 'yes', 'ask', 'no'),
      },
      {
        id: 'discount',
        icon: TicketPercentIcon,
        label: 'Give a special discount',
        access: all('yes', 'yes', 'ask', 'no'),
      },
      {
        id: 'cashout',
        icon: BanknoteArrowUpIcon,
        label: 'Take cash from the drawer',
        access: all('yes', 'yes', 'ask', 'no'),
      },
      {
        id: 'drawer',
        icon: LockOpenIcon,
        label: 'Open and close a drawer',
        access: all('yes', 'yes', 'yes', 'no'),
      },
    ],
  },
  {
    title: 'Running the shop',
    rows: [
      {
        id: 'sales',
        icon: ChartNoAxesColumnIcon,
        label: 'Sales and activity',
        access: all('yes', 'yes', 'no', 'no'),
      },
      {
        id: 'stock',
        icon: PackagePlusIcon,
        label: 'Add and count stock',
        access: all('yes', 'yes', 'no', 'no'),
      },
      {
        id: 'prices',
        icon: TagIcon,
        label: 'Items and prices',
        access: all('yes', 'see', 'no', 'no'),
      },
      {
        id: 'people',
        icon: UserPlusIcon,
        label: 'Add or remove people',
        access: all('yes', 'no', 'no', 'no'),
      },
      {
        id: 'settings',
        icon: SettingsIcon,
        label: 'My App, Settings and plan',
        access: all('yes', 'no', 'no', 'no'),
      },
    ],
  },
];

/** What the owner's money limit changes for a cashier: small amounts alone, bigger ones with a yes. */
export function abilityRows(
  role: StaffRole,
  // Centavos alone at one time: 0 always asks, null never does.
  each: number | null,
): readonly Ability[] {
  const rows = ABILITIES.flatMap((g) => g.rows);
  if (role !== 'cashier' || each === 0) return rows;
  if (each === null)
    return rows.map((r) =>
      r.access.cashier === 'ask' ? { ...r, access: { ...r.access, cashier: 'yes' } } : r,
    );
  return rows.flatMap((r) => {
    if (r.id === 'giveback')
      return [
        {
          ...r,
          id: 'giveback-small',
          label: `Give back up to ${formatPeso(each)}`,
          access: ABILITY_ALONE,
        },
        { ...r, label: 'Give back more' },
      ];
    if (r.id === 'discount') return [{ ...r, label: 'A bigger discount' }];
    if (r.id === 'cashout') return [{ ...r, label: 'Take more cash out' }];
    return [r];
  });
}

// Pages each role can open. Anything else sends them to their first page.
const PAGES: Readonly<Record<Exclude<StaffRole, 'owner'>, readonly string[]>> = {
  manager: [
    '/',
    '/orders',
    '/messages',
    '/members',
    '/catalog',
    '/sales',
    '/team',
    '/kitchen',
    '/m',
    '/more',
  ],
  cashier: ['/orders', '/messages', '/members', '/shift', '/m', '/more'],
  kitchen: ['/kitchen'],
};

export const ROLE_HOME = {
  owner: '/',
  manager: '/',
  cashier: '/orders/new',
  kitchen: '/kitchen',
} as const satisfies Record<StaffRole, string>;

export function mayOpen(role: StaffRole, pathname: string): boolean {
  if (role === 'owner') return true;
  return PAGES[role].some(
    (path) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)),
  );
}
