import { createElement } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  CalendarDaysIcon,
  MonitorDownIcon,
  PlusIcon,
  SparklesIcon,
  StoreIcon,
  UserIcon,
} from 'lucide-react';
import {
  aiSetupWords,
  boardNames,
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
import { useShop } from './shop.js';
import { JOB_HOME, mayOpen } from './job-pages.js';
import { jobOf, useStaff } from './me.js';
import { JOB_ICONS } from './team/job-look.js';
import { useSupport } from './support.js';
import { useIsPro } from './use-is-pro.js';

export function isActivePath(pathname: string, path: string): boolean {
  if (path === '/') return pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
}

import { storefrontUrl } from './shop-link.js';

export { storefrontUrl };

function navLink(
  to:
    | NavPath
    | '/setup-ai'
    | '/kitchen'
    | '/team/activity'
    | '/catalog/stock'
    | '/settings/app'
    | '/settings/account'
    | '/orders/new'
    | '/more',
) {
  return createElement(Link, { to, preload: 'intent' });
}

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
  // The kitchen or packing screen, also under Orders, on Pro (T228).
  board: NavItem | null;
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

  const { pro } = useIsPro();
  // Only the pages this job opens (T227). A manager's Team is the Activity page, and their Menu the Stock page.
  const job = jobOf(useStaff());
  const shown = NAV.filter((def) => pro || !('pro' in def))
    .map((def) =>
      def.id === 'team' && !mayOpen(job, def.path)
        ? { ...def, path: '/team/activity' as const }
        : def.id === 'catalog' && !mayOpen(job, def.path)
          ? { ...def, path: '/catalog/stock' as const }
          : def,
    )
    .filter((def) => mayOpen(job, def.path) && (!('job' in def) || def.job === job));

  // Set up with AI (T254), first of the pages behind the owner's picture and only for the founder.
  const setupAi: (NavItem & { placement: string })[] = useSupport()
    ? [
        {
          id: 'setup-ai',
          label: aiSetupWords.title,
          icon: createElement(SparklesIcon),
          link: navLink('/setup-ai'),
          active: isActivePath(pathname, '/setup-ai'),
          placement: 'more',
          featured: true,
        },
      ]
    : [];

  const own = shown.map((def): NavItem & { placement: string } => {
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

  const all = [...setupAi, ...own];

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
    board:
      pro && mayOpen(job, JOB_HOME.kitchen)
        ? {
            id: 'board',
            label: boardNames[shop.kind].screen,
            icon: createElement(JOB_ICONS[shop.kind].kitchen),
            link: navLink(JOB_HOME.kitchen),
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
