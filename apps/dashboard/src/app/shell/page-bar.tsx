import * as React from 'react';
import { createPortal } from 'react-dom';
import { TabBar, TabBarItem, Tabs } from '@smartapp/ui/compositions/tab-bar';
import { Scroller } from '@smartapp/ui/components/scroller';
import { useScrollerRecheck } from '@smartapp/ui/hooks/use-scroller-recheck';
import { SidebarTrigger } from '@smartapp/ui/components/sidebar';
import { countLabel, type NavItem } from '@smartapp/ui/lib/nav';
import { cn } from 'cn';
import { words } from '@smartapp/core';
import { OfflineChip } from '../offline/offline-chip.js';

/** The free room beside the page title in the top bar (T192); null on phones, where it has no room. */
export const PageBarSlot = React.createContext<HTMLElement | null>(null);

/**
 * Puts a page's own tabs and tools beside its title on tablets and laptops, so a page has one top row
 * instead of three. On phones the same parts sit at the top of the page.
 */
export function PageBar({
  children,
  phoneClassName = 'px-4 pt-3',
}: {
  children: React.ReactNode;
  phoneClassName?: string | undefined;
}) {
  const slot = React.use(PageBarSlot);
  if (slot) return createPortal(children, slot);
  return (
    <div data-slot="page-bar" className={phoneClassName}>
      {children}
    </div>
  );
}

/** A tab is a menu entry whose icon is optional (Messages' two tabs are words only). */
export type PageTab = Omit<NavItem, 'icon'> & { icon?: React.ReactNode };

/** Tabs that are links (the address decides which is active): one grey bar, full width on a phone. */
export function PageTabs({
  tabs,
  label,
  fill = false,
}: {
  tabs: readonly PageTab[];
  label: string;
  // Two or three short tabs share the whole row (Messages).
  fill?: boolean;
}) {
  const active = tabs.find((tab) => tab.active)?.id ?? null;
  const bar = useScrollerRecheck<HTMLDivElement>();
  // Five tabs run past a phone's edge: the open one sits in the middle with its neighbours beside it, also
  // once the font has loaded and the words have their real width.
  React.useEffect(() => {
    const center = () => {
      const box = bar.current;
      const open = box?.querySelector('[data-active]');
      if (!box || !open) return;
      const a = box.getBoundingClientRect();
      const b = open.getBoundingClientRect();
      box.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
    };
    center();
    void document.fonts.ready.then(center);
  }, [active, bar]);
  return (
    <Tabs value={active} className={cn('min-w-0', fill && 'w-full')}>
      {/* The edge fades where more tabs hide. */}
      <Scroller ref={bar} orientation="horizontal" hideScrollbar size={28} className="rounded-xl">
        <TabBar
          aria-label={label}
          className={cn(
            'justify-start rounded-xl border border-border/60 bg-muted/60 p-1',
            fill ? 'w-full' : 'w-max min-w-full md:min-w-0',
          )}
        >
          {tabs.map((tab) => (
            <TabBarItem
              key={tab.id}
              value={tab.id}
              nativeButton={false}
              render={tab.link}
              aria-current={tab.active ? 'page' : undefined}
              className={cn(
                'rounded-lg px-3 font-semibold data-active:text-primary dark:data-active:border-transparent dark:data-active:bg-accent dark:data-active:text-primary',
                fill && 'flex-1 justify-center',
              )}
            >
              {tab.icon}
              {tab.label}
              {tab.count !== undefined && tab.count > 0 ? (
                <span className="tabular-nums">{countLabel(tab.count)}</span>
              ) : null}
            </TabBarItem>
          ))}
        </TabBar>
      </Scroller>
    </Tabs>
  );
}

export interface PageHeadProps {
  title: string;
  tabs?: readonly PageTab[] | undefined;
  tabsLabel?: string | undefined;
  fillTabs?: boolean | undefined;
  // The page's own buttons, at the end of the row.
  actions?: React.ReactNode;
}

/** A page's title for screen readers, with its tabs and buttons beside the visible title (T192). */
export function PageHead({ title, tabs, tabsLabel, fillTabs, actions }: PageHeadProps) {
  const hasTabs = tabs !== undefined && tabs.length > 0;
  return (
    <>
      <h1 className="sr-only">{title}</h1>
      {hasTabs || actions ? (
        <PageBar phoneClassName="flex flex-col gap-3 px-4 pt-3">
          {hasTabs ? (
            <PageTabs tabs={tabs} label={tabsLabel ?? title} fill={fillTabs === true} />
          ) : null}
          {actions ? (
            <div className="flex items-center justify-end gap-2 md:ml-auto md:shrink-0">
              {actions}
            </div>
          ) : null}
        </PageBar>
      ) : null}
    </>
  );
}

/** The title row a page of panes draws for itself on a laptop (`ownTop`), as tall as the top bar. */
export function PaneTitle({ title }: { title: string }) {
  return (
    <div className="flex h-shell-header shrink-0 items-center gap-3 px-4">
      <SidebarTrigger
        className="-ml-2 text-muted-foreground pointer-coarse:size-11"
        aria-label={words.shell.toggleSidebar}
      />
      <h1 className="min-w-0 flex-1 truncate text-xl font-extrabold">{title}</h1>
      <OfflineChip />
    </div>
  );
}
