'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { EditorSection, PreviewPage, PublicShop } from '@smartapp/core';
import { useStorefront } from '@smartapp/data';

interface ShopContextValue {
  slug: string;
  shop: PublicShop;
  basketOpen: boolean;
  setBasketOpen: (open: boolean) => void;
  // The Shop info sheet (redesign R7), opened from the top bar logo and the Home info card.
  infoOpen: boolean;
  setInfoOpen: (open: boolean) => void;
  // The search box in the top bar, from 1024 px (T251).
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  // The Editor's preview (decision T72): the shop is the owner's draft, links stay on the page.
  preview: boolean;
  // The page the Editor's preview shows (T78), so the dock lights the right tab.
  previewPage: PreviewPage | null;
  // The Editor's frame around a part of the Shop info sheet, so it can be tapped (T206). Elsewhere: no frame.
  wrapPart: PartWrap;
  // The Editor's sheet covers most of a phone: the preview then drops the top bar and the dock.
  previewBare: boolean;
}

export type PartWrap = (section: EditorSection, node: ReactNode) => ReactNode;
const noFrame: PartWrap = (_section, node) => node;

const ShopContext = createContext<ShopContextValue | null>(null);

/**
 * The shop for this page (fresh from the query, else what the server read), the basket drawer and Shop
 * info sheet state. The Editor's preview passes the draft as `initialShop` and keeps it.
 */
export function ShopProvider({
  initialShop,
  preview = false,
  previewPage = null,
  previewBare = false,
  wrapPart = noFrame,
  children,
}: {
  initialShop: PublicShop;
  preview?: boolean | undefined;
  previewPage?: PreviewPage | null | undefined;
  previewBare?: boolean | undefined;
  wrapPart?: PartWrap | undefined;
  children: ReactNode;
}) {
  const slug = initialShop.storefront.slug;
  const fresh = useStorefront(slug).data;
  const shop = preview ? initialShop : (fresh ?? initialShop);
  const [basketOpen, setBasketOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <ShopContext
      value={{
        slug,
        shop,
        basketOpen,
        setBasketOpen,
        infoOpen,
        setInfoOpen,
        searchOpen,
        setSearchOpen,
        preview,
        previewPage,
        previewBare,
        wrapPart,
      }}
    >
      {children}
    </ShopContext>
  );
}

/** The shop, or null outside a shop's frame (the Not found page of an unknown slug). */
export function useOptionalShop(): ShopContextValue | null {
  return useContext(ShopContext);
}

export function useShop(): ShopContextValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error('useShop needs a <ShopProvider> above it');
  return value;
}
