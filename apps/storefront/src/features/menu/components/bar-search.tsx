'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { vocab, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { useShop } from '../../shell/components/shop-context';
import { buildMenuSearch, parseMenuParams } from '../url-state';
import { MenuSearch } from './menu-search';

/**
 * The top bar's search box from 1024 px (T251), loaded when it is first opened. On the menu it filters as you
 * type, like the phone's box; on any other page the words wait for Enter, which opens the menu with them.
 */
export function BarSearch() {
  const { slug, shop, preview, setSearchOpen } = useShop();
  const router = useRouter();
  const pathname = usePathname();
  const params = parseMenuParams(useSearchParams());
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const menu = `/${slug}/menu`;
  const onMenu = pathname === menu;

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, []);

  const change = (q: string) => {
    if (preview) return;
    if (!onMenu) {
      setDraft(q);
      return;
    }
    startTransition(() =>
      router.replace(`${menu}${buildMenuSearch(params, { q })}`, { scroll: false }),
    );
  };

  const close = () => {
    if (onMenu && params.q) change('');
    setSearchOpen(false);
  };

  return (
    <form
      ref={formRef}
      role="search"
      className="flex w-full max-w-lg items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        const q = draft.trim();
        if (preview || onMenu || !q) return;
        setDraft('');
        router.push(`${menu}${buildMenuSearch(params, { q, item: null })}`);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <MenuSearch
        id="bar-search"
        placeholder={words.storefrontShell.menu.searchPlaceholder(
          vocab(shop.storefront.info.kind).catalog,
        )}
        value={onMenu ? params.q : draft}
        onChange={change}
        isPending={isPending}
      />
      <Button
        type="button"
        variant="ghost"
        className="h-11 rounded-full px-4"
        aria-label={words.storefrontShell.menu.closeSearch}
        onClick={close}
      >
        {words.storefrontShell.menu.closeSearchShort}
      </Button>
    </form>
  );
}
