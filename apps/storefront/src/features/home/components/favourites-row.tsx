'use client';

import { words, type Catalog } from '@smartapp/core';
import { useFavourites } from '@smartapp/data';
import { ClientOnly } from '@smartapp/ui/components/client-only';
import { ProductRow } from './best-sellers-row';

export interface FavouritesRowProps {
  slug: string;
  catalog: Catalog;
  // The Editor's preview has no hearts of its own: it shows the first items instead (T207).
  example?: boolean | undefined;
}

// Saved items live on this phone only, so the row waits for the client and hides when empty.
function FavouritesRowContent({ slug, catalog, example = false }: FavouritesRowProps) {
  const favourites = useFavourites(slug);
  const active = catalog.items.filter((item) => item.status === 'active');
  const items = example ? active.slice(0, 4) : active.filter((item) => favourites.has(item.id));
  return (
    <ProductRow
      slug={slug}
      title={words.storefrontShell.home.favourites}
      items={items}
      catalog={catalog}
    />
  );
}

export function FavouritesRow(props: FavouritesRowProps) {
  return (
    <ClientOnly fallback={null}>
      <FavouritesRowContent {...props} />
    </ClientOnly>
  );
}
