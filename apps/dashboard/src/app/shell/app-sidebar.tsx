import { Link } from '@tanstack/react-router';
import { SearchIcon } from 'lucide-react';
import { words } from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@smartapp/ui/components/sidebar';
import { BorderBeam } from '@smartapp/ui/components/border-beam';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';
import { countLabel, type NavItem } from '@smartapp/ui/lib/nav';
import { cn } from 'cn';
import { useInstallGuide } from '../install.js';
import { StaffMenu } from '../pro/staff-menu.js';
import { PRO_ON, useMe } from '../pro/use-pro.js';
import { useShop } from '../shop.js';
import type { NavItems } from '../use-nav-items.js';
import { AccountMenu } from './account-menu.js';
import { ShopMark, ShopStatusLine } from './shop-status.js';
import { useRootMark } from '@smartapp/ui/hooks/use-root-mark';

/**
 * A logo-coloured border that goes once around My App (T113), like the sign-up card's, then rests. It
 * used to loop forever, which kept a laptop's graphics busy on every owner page (T171). Off under reduced
 * motion; clipped to the button so it never spills onto the next link.
 */
function FeaturedBeam() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
    >
      <BorderBeam
        size={48}
        duration={8}
        borderWidth={1.5}
        colorFrom="var(--logo-blue)"
        colorTo="var(--logo-mint)"
        transition={{ repeat: 0 }}
      />
    </span>
  );
}

function SidebarLink({
  item,
  withTooltip,
  iconOnly = false,
  subs = [],
}: {
  item: NavItem;
  withTooltip: boolean;
  // The closed rail shows icons only.
  iconOnly?: boolean;
  subs?: readonly NavItem[];
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={item.active}
        {...(withTooltip ? { tooltip: item.label } : {})}
        render={item.link}
        className={cn(
          'h-11 gap-3 px-3 text-base font-medium data-active:bg-primary-soft data-active:font-semibold data-active:text-primary sidebar-collapsed:p-1.5! tablet-rail:size-11! tablet-rail:p-3! *:[svg]:size-5!',
          item.featured && 'relative',
        )}
      >
        {item.featured ? <FeaturedBeam /> : null}
        {item.icon}
        <span>{item.label}</span>
      </SidebarMenuButton>
      {item.count !== undefined && item.count > 0 ? (
        <>
          <SidebarMenuBadge
            className={cn(
              'top-1/2! right-2 -translate-y-1/2 rounded-full px-1.5 font-semibold',
              item.countTone === 'alert'
                ? 'bg-destructive text-destructive-foreground peer-hover/menu-button:text-destructive-foreground peer-data-active/menu-button:text-destructive-foreground'
                : 'bg-muted',
              // With a sub-link under it, the number stays on the first row.
              subs.length > 0 && 'top-3! translate-y-0',
            )}
          >
            <span aria-hidden={item.countText ? true : undefined}>{countLabel(item.count)}</span>
            {item.countText ? <span className="sr-only">{item.countText}</span> : null}
          </SidebarMenuBadge>
          {/* The closed rail hides numbers; work that waits still shows as a red dot. */}
          {item.countTone === 'alert' && iconOnly ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-destructive"
            />
          ) : null}
        </>
      ) : null}
      {subs.length > 0 ? (
        // Sub-links (Orders > Calendar, T85); the icon rail hides them.
        <SidebarMenuSub>
          {subs.map((sub) => (
            <SidebarMenuSubItem key={sub.id}>
              <SidebarMenuSubButton
                isActive={sub.active}
                render={sub.link}
                className="pointer-coarse:h-11"
              >
                {sub.icon}
                <span>{sub.label}</span>
                {sub.count !== undefined ? (
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    <span aria-hidden="true">{sub.count}</span>
                    <span className="sr-only">{words.nav.calendarCount(sub.count)}</span>
                  </span>
                ) : null}
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuItem>
  );
}

// Started from the shadcn sidebar-07 block: shop header instead of the team
// switcher, flat links instead of nav-main/nav-projects, account menu instead
// of nav-user.
export function AppSidebar({
  claims,
  nav,
  variant,
  onFind,
}: {
  claims: UserClaims;
  nav: NavItems;
  onFind: () => void;
  // 'rail': the collapsible sidebar (tablet and desktop). 'sheet': the same
  // content opened over the page from the tablet rail.
  variant: 'rail' | 'sheet';
}) {
  const shop = useShop();
  const withTooltip = variant === 'rail';
  // On the closed (icon) rail the New order label is left out, so the + sits in the middle of its button.
  const { state } = useSidebar();
  const installGuide = useInstallGuide();
  // PROTOTYPE of Pro: staff see their own name and a way to switch person, not the owner's account.
  const staff = useMe().role !== 'owner' && PRO_ON;
  const iconOnly = variant === 'rail' && state === 'collapsed';
  // The Preview pill sits past the side nav (globals.css reads the marks, T171).
  useRootMark('rail', variant === 'rail');
  useRootMark('rail-open', variant === 'rail' && state === 'expanded');

  return (
    <Sidebar
      collapsible={variant === 'rail' ? 'icon' : 'none'}
      className={variant === 'sheet' ? 'h-full w-full' : undefined}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="tablet-rail:size-11! tablet-rail:p-1.5!"
              {...(withTooltip ? { tooltip: shop.name } : {})}
              render={<Link to="/" />}
            >
              <ShopMark shop={shop} />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-bold">{shop.name}</span>
                <ShopStatusLine slug={shop.slug} className="text-xs font-semibold" />
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="pb-0">
          {/* New order (T111): the owner's one main action, on top of the places; Find under it (T192). */}
          <SidebarMenu className="gap-2">
            <SidebarMenuItem>
              <SidebarMenuButton
                aria-label={nav.newOrder.label}
                isActive={nav.newOrder.active}
                {...(withTooltip ? { tooltip: nav.newOrder.label } : {})}
                render={nav.newOrder.link}
                className="h-11 justify-center bg-primary text-base font-bold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground data-active:bg-primary data-active:font-bold data-active:text-primary-foreground tablet-rail:size-11! tablet-rail:p-3!"
              >
                {nav.newOrder.icon}
                {iconOnly ? null : <span>{nav.newOrder.label}</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                variant="outline"
                {...(withTooltip ? { tooltip: words.nav.findLabel } : {})}
                render={
                  <button type="button" aria-label={words.nav.findLabel} aria-keyshortcuts="/" />
                }
                onClick={onFind}
                className="h-11 gap-3 px-3 text-base text-muted-foreground tablet-rail:size-11! tablet-rail:p-3!"
              >
                <SearchIcon />
                {iconOnly ? null : (
                  <>
                    <span className="flex-1">{words.nav.find}</span>
                    <kbd className="rounded-md border border-border px-1.5 font-sans text-xs text-muted-foreground pointer-coarse:hidden">
                      {words.nav.findKey}
                    </kbd>
                  </>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarMenu aria-label={words.shell.mainNav} className="gap-1">
            {nav.all.map((item) => (
              <SidebarLink
                key={item.id}
                item={item}
                withTooltip={withTooltip}
                iconOnly={iconOnly}
                subs={
                  item.id === 'orders'
                    ? [nav.ordersCalendar, nav.kitchen].filter((sub) => sub !== null)
                    : []
                }
              />
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="gap-1">
          {staff ? null : iconOnly ? (
            <>
              {installGuide === 'installed' ? null : (
                <SidebarLink item={nav.getApp} withTooltip={withTooltip} />
              )}
              <SidebarLink item={nav.viewMyShop} withTooltip={withTooltip} />
              <SidebarLink item={nav.shareMyShop} withTooltip={withTooltip} />
            </>
          ) : (
            <SidebarMenuItem className="grid grid-cols-2 gap-2 pb-1">
              {[nav.viewMyShop, nav.shareMyShop].map((item) => (
                <Button
                  key={item.id}
                  variant="outline"
                  nativeButton={item.id === nav.shareMyShop.id}
                  render={item.link}
                  className="h-10 gap-1.5 px-2 text-sm font-semibold pointer-coarse:h-11"
                >
                  {item.icon}
                  {item.label}
                </Button>
              ))}
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            {staff ? (
              <StaffMenu placement="sidebar" />
            ) : (
              <AccountMenu claims={claims} placement="sidebar" />
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      {variant === 'rail' ? <SidebarRail /> : null}
    </Sidebar>
  );
}
