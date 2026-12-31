import { useMatches } from '@tanstack/react-router';
import { words, type ShopKind } from '@smartapp/core';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { useStaff } from './me.js';
import { useShop } from './shop.js';

// Paths a sub-page can go back to.
export type ParentPath =
  | '/'
  | '/more'
  | '/orders'
  | '/messages'
  | '/catalog'
  | '/members'
  | '/members/news'
  | '/settings'
  | '/admin/messages';

export interface PageMeta {
  title: (kind: ShopKind) => string;
  parent?: { to: ParentPath; title: (kind: ShopKind) => string } | undefined;
  // Phones only (T192): pages reached from Your shop go back there; a laptop has them in its menu.
  phoneParent?: { to: ParentPath; title: (kind: ShopKind) => string } | undefined;
  // A full-screen edit page: the phone dock steps aside so the Save bar and keyboard have the room.
  hideDock?: boolean | undefined;
  // Laptops only (T192): a page of side by side panes that draws its own title row, from top to bottom.
  ownTop?: boolean | undefined;
  // Nothing on this page works offline (New order): the top bar says so with the small Offline sign (T201).
  offlineSign?: boolean | undefined;
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    page?: PageMeta;
  }
}

// Title and parent of the deepest matched route, for the top bar and document.title.
export function usePageMeta(): {
  title: string;
  parent: { to: ParentPath; title: string } | undefined;
  hideDock: boolean;
  ownTop: boolean;
  offlineSign: boolean;
} {
  const { kind } = useShop();
  const matches = useMatches();
  const formFactor = useFormFactor();
  const page = [...matches].reverse().find((match) => match.staticData.page)?.staticData.page;
  // The team has no Your shop page: their menu is behind their own face (T227).
  const staff = useStaff() !== null;
  const parent = page?.parent ?? (formFactor === 'phone' && !staff ? page?.phoneParent : undefined);
  return {
    title: page?.title(kind) ?? words.appName,
    parent: parent ? { to: parent.to, title: parent.title(kind) } : undefined,
    hideDock: page?.hideDock === true,
    ownTop: formFactor === 'desktop' && page?.ownTop === true,
    offlineSign: page?.offlineSign === true,
  };
}
