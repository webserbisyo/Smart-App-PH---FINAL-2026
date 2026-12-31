import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon, ChevronRightIcon, PanelLeftIcon, SearchIcon } from 'lucide-react';
import { words } from '@smartapp/core';
import type { UserClaims } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { SidebarTrigger } from '@smartapp/ui/components/sidebar';
import type { FormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import type { usePageMeta } from '../page-meta.js';
import { useBackToParent, usePhoneBack } from '../back.js';
import { OfflineChip } from '../offline/offline-chip.js';
import { MyAvatar } from '../owner-avatar.js';
import type { NavItems } from '../use-nav-items.js';
import { useStaff } from '../me.js';
import { AccountMenu } from './account-menu.js';
import { StaffMenu } from './staff-menu.js';

/**
 * The top row (T192): the page's name, big, with the page's own tabs and tools beside it on tablets and
 * laptops (PageBar fills the slot). A phone keeps Find and the owner's picture on every main page; the
 * picture opens Your shop. A sub-page shows Back instead.
 */
export function TopBar({
  formFactor,
  page,
  claims,
  nav,
  onOpenMenu,
  onFind,
  slotRef,
  titleRef,
  actionsRef,
  titleFilled = false,
  admin = false,
}: {
  formFactor: FormFactor;
  page: ReturnType<typeof usePageMeta>;
  claims: UserClaims;
  // The pages a phone's dock has no room for, behind the face of someone of the team (T227).
  nav?: NavItems | undefined;
  onOpenMenu: () => void;
  onFind?: (() => void) | undefined;
  slotRef?: React.Ref<HTMLDivElement> | undefined;
  titleRef?: React.Ref<HTMLDivElement> | undefined;
  actionsRef?: React.Ref<HTMLDivElement> | undefined;
  titleFilled?: boolean | undefined;
  // Super Admin's own pages (T88): the account menu has no owner Account link, and no Find.
  admin?: boolean | undefined;
}) {
  const staff = useStaff();
  const onBack = useBackToParent(page.parent?.to);
  const onPhoneBack = usePhoneBack(page.parent?.to);
  if (formFactor === 'phone') {
    return (
      <header className="sticky top-0 z-20 flex min-h-15 items-center gap-1 border-b border-border frost px-2 pt-safe">
        {page.parent ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={words.shell.back}
            nativeButton={false}
            render={<Link to={page.parent.to} onClick={onPhoneBack} />}
          >
            <ArrowLeftIcon />
          </Button>
        ) : null}
        <p
          className={cn(
            'min-w-0 flex-1 truncate px-2 text-xl font-extrabold',
            titleFilled && 'sr-only',
          )}
        >
          {page.title}
        </p>
        {/* A page can say who it is about here instead (PhoneTitle, T192). */}
        <div ref={titleRef} className={cn('min-w-0 flex-1', !titleFilled && 'hidden')} />
        {admin ? (
          <>
            <div ref={actionsRef} className="flex items-center gap-1 empty:hidden" />
            {page.parent ? null : <AccountMenu claims={claims} placement="top-bar" admin />}
          </>
        ) : (
          <>
            <OfflineChip always={page.offlineSign} />
            {/* Find is on every main page: the dock's, and the ones under Your shop (Menu, Settings). */}
            {!page.parent || page.parent.to === '/more' ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={words.nav.findLabel}
                onClick={onFind}
              >
                <SearchIcon className="size-5" />
              </Button>
            ) : null}
            {/* The page's own button (PhoneActions, T194), before the face, which stays in its corner. */}
            <div ref={actionsRef} className="flex items-center gap-1 empty:hidden" />
            {page.parent ? null : staff ? (
              <StaffMenu
                staff={staff}
                placement="top-bar"
                more={nav?.board ? [nav.board, ...nav.more] : (nav?.more ?? [])}
              />
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="size-11 rounded-full"
                aria-label={words.nav.yourShop}
                nativeButton={false}
                render={<Link to="/more" preload="intent" />}
              >
                <MyAvatar fallbackName={claims.fullName ?? claims.email} className="size-9" />
              </Button>
            )}
          </>
        )}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-20 flex h-shell-header shrink-0 items-center gap-3 frost px-4 transition-all ease-linear motion-reduce:transition-none md:px-6 sidebar-collapsed:h-shell-header-collapsed">
      {formFactor === 'tablet' ? (
        <Button
          variant="ghost"
          size="icon-sm"
          className="-ml-2 pointer-coarse:size-11"
          aria-label={words.shell.toggleSidebar}
          onClick={onOpenMenu}
        >
          <PanelLeftIcon />
        </Button>
      ) : (
        <SidebarTrigger
          className="-ml-2 text-muted-foreground pointer-coarse:size-11"
          aria-label={words.shell.toggleSidebar}
        />
      )}
      <nav aria-label={page.title} className="flex min-w-0 shrink-0 items-center gap-1.5">
        {page.parent ? (
          <>
            <Link
              to={page.parent.to}
              onClick={onBack}
              className="rounded-md text-xl font-extrabold text-muted-foreground transition-colors duration-fast outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {page.parent.title}
            </Link>
            <ChevronRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
          </>
        ) : null}
        <p aria-current="page" className="truncate text-xl font-extrabold">
          {page.title}
        </p>
      </nav>
      <div ref={slotRef} className="flex min-w-0 flex-1 items-center gap-3" />
      {admin ? null : <OfflineChip always={page.offlineSign} />}
    </header>
  );
}
