import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { z } from 'zod';
import { catalogWords } from '@smartapp/core';
import type { NavItem } from '@smartapp/ui/lib/nav';
import { useProFeature } from '@/app/pro/features';
import { usePathTabs, type PathTab } from '@/app/tabs';

const CATALOG_TABS: readonly PathTab[] = [
  { id: 'items', label: catalogWords.tabItems, to: '/catalog' },
  { id: 'categories', label: catalogWords.tabCategories, to: '/catalog/categories' },
  { id: 'add-ons', label: catalogWords.tabAddOns, to: '/catalog/add-ons' },
  { id: 'variants', label: catalogWords.tabVariants, to: '/catalog/variants' },
  // PROTOTYPE of the Pro plan.
  { id: 'stock', label: 'Stock', to: '/catalog/stock' },
];

export function useCatalogTabs(): NavItem[] {
  const stock = useProFeature('stock');
  return usePathTabs(CATALOG_TABS).filter((tab) => tab.id !== 'stock' || stock);
}

// The Items list keeps its search, group, filter and open item in the address
// (/catalog?q=fries&filter=sold_out), so opening an item and coming back shows the list as the owner left it
// (decision T47).
export const CATALOG_FILTERS = ['all', 'sold_out', 'hidden', 'archived'] as const;
export type CatalogFilter = (typeof CATALOG_FILTERS)[number];
export const CatalogSearchSchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  filter: z.enum(CATALOG_FILTERS).optional().catch(undefined),
  // One category (T194).
  cat: z.string().min(1).max(64).optional().catch(undefined),
  // The item open beside the list, or over it on a phone (T194).
  item: z.string().min(1).max(64).optional().catch(undefined),
});

export type CatalogSearch = z.infer<typeof CatalogSearchSchema>;

export function useCatalogSearch(): CatalogSearch {
  const search = useSearch({ strict: false });
  return CatalogSearchSchema.parse({
    q: search.q,
    filter: search.filter,
    cat: search.cat,
    item: search.item,
  });
}

/** Changes some params and keeps the rest. `replace` for typing and filters, so Back stays useful. */
export function useSetCatalogSearch() {
  const navigate = useNavigate();
  return useCallback(
    (patch: Partial<CatalogSearch>, options: { replace?: boolean } = {}) => {
      void navigate({
        to: '/catalog',
        search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
        replace: options.replace ?? false,
      });
    },
    [navigate],
  );
}

// /catalog/new?from=<item id> opens the editor as an unsaved copy of that item (Duplicate).
export const NewItemSearchSchema = z.object({
  from: z.string().min(1).max(64).optional().catch(undefined),
  // "Add 'x'" from a search with no match starts the new item with that name.
  name: z.string().min(1).max(80).optional().catch(undefined),
});
