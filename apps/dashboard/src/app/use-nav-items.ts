import { createElement } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  CalendarDaysIcon,
  ChartNoAxesColumnIcon,
  ChefHatIcon,
  IdCardIcon,
  MonitorDownIcon,
  PackageCheckIcon,
  PlusIcon,
  StoreIcon,
  UserIcon,
  WalletIcon,
} from 'lucide-react';
import {
  manilaDate,
  needsOwnerNow,
  needsProofCheck,
  ownerAppWords,
  vocab,
  words,
} from '@smartapp/core';
import type { NavItem } from '@smartapp/ui/lib/nav';
import { useOpenOrders, useStorefront } from '@smartapp/data';
import { calendarLink } from './orders/calendar-link.js';
import { useNow } from './orders/use-now.js';
import { CATALOG_ICONS, FOOTER_ICONS, NAV, type NavPath } from './nav.js';
import { useProFeature } from './pro/features.js';
import { mayOpen } from './pro/people.js';
import { usePro } from './pro/store.js';
import { PRO_ON, useMe } from './pro/use-pro.js';
import { useShop } from './shop.js';

export function isActivePath(pathname: string, path: string): boolean {
  if (path === '/') return pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
}

import { storefrontUrl } from './shop-link.js';

export { storefrontUrl };

type ProPath = '/sales' | '/team' | '/shift' | '/kitchen';

function navLink(
  to: NavPath | ProPath | '/settings/app' | '/settings/account' | '/orders/new' | '/more',
) {
  return createElement(Link, { to, preload: 'intent' });
}

const KITCHEN = {
  food: { label: 'Kitchen screen', icon: ChefHatIcon },
  retail: { label: 'Packing screen', icon: PackageCheckIcon },
} as const;

export interface NavItems {
  dock: NavItem[];
  more: NavItem[];
  // dock + more, in order: the sidebar and rail list.
  all: NavItem[];
  // Your shop (T192): the phone page behind the owner's picture.
  yourShop: NavItem;
  viewMyShop: NavItem;
  shareMyShop: NavItem;
  account: NavItem;
  // Get the app (T201): the closed laptop menu's shortcut to Settings › Get the app.
  getApp: NavItem;
  // New order (T111): the dock's centre button and the sidebar's top button.
  newOrder: NavItem;
  // Under Orders in the sidebar, for shops that take orders for later days (T85).
  ordersCalendar: NavItem | null;
  // PROTOTYPE of Pro: the kitchen or packing screen, under Orders.
  kitchen: NavItem | null;
}

export function useNavItems({ onShare }: { onShare: () => void }): NavItems {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onCalendar = useRouterState({
    select: (state) =>
      state.location.pathname === '/orders' && state.location.search.view === 'bookings',
  });
  const shop = useShop();
  const shopVocab = vocab(shop.kind);
  const { data: openOrders } = useOpenOrders(shop.slug);
  const now = useNow(60_000);
  // The red number on Orders: not opened yet, or late (T198). Everything else can wait for its turn.
  const needsNow = (openOrders ?? []).filter((o) => needsOwnerNow(o, now)).length;
  // Payment photos waiting for the owner's check: the red number on Messages (T192).
  const toCheck = (openOrders ?? []).filter(needsProofCheck).length;
  const { data: storefront } = useStorefront(shop.slug);
  const takesLater = (storefront?.storefront.daysAhead ?? 1) > 1;
  const today = manilaDate(now);
  const laterCount = (openOrders ?? []).filter(
    (o) => o.scheduledAt !== null && manilaDate(o.dueAt) > today,
  ).length;

  const starter = NAV.map((def): NavItem & { placement: string } => {
    const icon = def.icon === 'catalog' ? CATALOG_ICONS[shopVocab.catalogIcon] : def.icon;
    const label = def.words === 'catalog' ? words.nav.catalog(shop.kind) : words.nav[def.words];
    const n = def.id === 'orders' ? needsNow : def.id === 'messages' ? toCheck : 0;
    const count = n > 0 ? n : undefined;
    return {
      id: def.id,
      label,
      icon: createElement(icon),
      link: navLink(def.path),
      active: isActivePath(pathname, def.path),
      placement: def.placement,
      count,
      countTone: 'alert',
      countText:
        count === undefined
          ? undefined
          : def.id === 'messages'
            ? words.nav.messagesCount(count)
            : words.nav.ordersCount(count),
      featured: 'featured' in def ? def.featured : undefined,
    };
  });

  // PROTOTYPE of Pro: Sales and Team join the menu, and each role sees only its own places (app/pro/people.ts).
  const me = useMe();
  const waiting = usePro((state) => state.asks.filter((ask) => ask.state === 'waiting').length);
  const pro = (
    id: string,
    label: string,
    to: ProPath,
    icon: typeof StoreIcon,
    count = 0,
  ): NavItem & { placement: string } => ({
    id,
    label,
    icon: createElement(icon),
    link: navLink(to),
    active: isActivePath(pathname, to),
    placement: 'more',
    count: count > 0 ? count : undefined,
    countTone: 'alert',
    countText: count > 0 ? `${count} waiting for your yes` : undefined,
  });
  const salesOn = useProFeature('sales');
  const teamOn = useProFeature('team');
  const kitchenOn = useProFeature('kitchen');
  const withPro = [
    ...starter.filter((item) => item.id !== 'editor' && item.id !== 'settings'),
    ...(salesOn ? [pro('sales', 'Sales', '/sales', ChartNoAxesColumnIcon)] : []),
    ...(teamOn ? [pro('team', 'Team', '/team', IdCardIcon, waiting)] : []),
    ...starter.filter((item) => item.id === 'editor' || item.id === 'settings'),
  ];
  const drawer = { ...pro('shift', 'My drawer', '/shift', WalletIcon), placement: 'dock' };
  const pathOf: Readonly<Record<string, string>> = {
    ...Object.fromEntries(NAV.map((def) => [def.id, def.path])),
    sales: '/sales',
    team: '/team',
  };
  const mine = withPro.filter((item) => mayOpen(me.role, pathOf[item.id] ?? '/settings'));
  const all = !PRO_ON ? starter : me.role === 'cashier' ? [...mine, drawer] : mine;

  return {
    all,
    dock: all.filter((item) => item.placement === 'dock'),
    more: all.filter((item) => item.placement === 'more'),
    yourShop: {
      id: 'your-shop',
      label: words.nav.yourShop,
      icon: createElement(StoreIcon),
      link: navLink('/more'),
      active: isActivePath(pathname, '/more'),
    },
    viewMyShop: {
      id: 'view-my-shop',
      label: words.nav.viewShop,
      icon: createElement(FOOTER_ICONS.viewMyShop),
      link: createElement('a', {
        href: storefrontUrl(shop.slug),
        target: '_blank',
        rel: 'noopener noreferrer',
      }),
      active: false,
    },
    shareMyShop: {
      id: 'share-my-shop',
      label: words.nav.share,
      icon: createElement(FOOTER_ICONS.shareMyShop),
      link: createElement('button', { type: 'button', onClick: () => onShare() }),
      active: false,
    },
    newOrder: {
      id: 'new-order',
      label: words.nav.newOrder,
      icon: createElement(PlusIcon),
      link: navLink('/orders/new'),
      active: isActivePath(pathname, '/orders/new'),
    },
    getApp: {
      id: 'get-app',
      label: ownerAppWords.menu,
      icon: createElement(MonitorDownIcon),
      link: navLink('/settings/app'),
      active: isActivePath(pathname, '/settings/app'),
    },
    account: {
      id: 'account',
      label: words.nav.account,
      icon: createElement(UserIcon),
      link: navLink('/settings/account'),
      active: isActivePath(pathname, '/settings/account'),
    },
    kitchen:
      kitchenOn && me.role !== 'cashier'
        ? {
            ...pro('kitchen', KITCHEN[shop.kind].label, '/kitchen', KITCHEN[shop.kind].icon),
            active: false,
          }
        : null,
    ordersCalendar: takesLater
      ? {
          id: 'orders-calendar',
          label: words.nav.calendar,
          icon: createElement(CalendarDaysIcon),
          link: calendarLink(),
          active: onCalendar,
          count: laterCount > 0 ? laterCount : undefined,
        }
      : null,
  };
}
