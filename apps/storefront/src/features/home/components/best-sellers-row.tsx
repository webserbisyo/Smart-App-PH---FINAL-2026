'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { getBestSellerItems, words, type Catalog, type Item } from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { MenuProductCard } from '../../menu/components/menu-product-card';

export interface ProductRowProps {
  slug: string;
  title: string;
  items: readonly Item[];
  catalog: Catalog;
}

/** Which way a sideways row can still move, and a move of about one row of cards. */
function useRowArrows() {
  const ref = useRef<HTMLDivElement>(null);
  const [can, setCan] = useState({ back: false, on: false });

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const read = () => {
      const back = row.scrollLeft > 1;
      const on = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      setCan((now) => (now.back === back && now.on === on ? now : { back, on }));
    };
    const observer = new ResizeObserver(read);
    observer.observe(row);
    row.addEventListener('scroll', read, { passive: true });
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', read);
    };
  }, []);

  const move = (way: 1 | -1) => {
    const row = ref.current;
    if (!row) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: way * row.clientWidth * 0.8, behavior: calm ? 'auto' : 'smooth' });
  };
  return { ref, can, move };
}

/** A titled row of the shared product card (C5); a card opens the item on the Menu. */
export function ProductRow({ slug, title, items, catalog }: ProductRowProps) {
  const router = useRouter();
  const now = useNow();
  const { ref, can, move } = useRowArrows();
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-9 items-center justify-between gap-3 max-lg:min-h-0">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {/* A mouse can't swipe (T251): arrows from 1024 px, only when there is more to see. */}
        {can.back || can.on ? (
          <div className="hidden gap-2 lg:flex">
            <Button
              variant="outline"
              size="icon"
              className="size-9 rounded-full bg-card"
              aria-label={words.storefrontShell.home.rowBack(title)}
              disabled={!can.back}
              onClick={() => move(-1)}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-9 rounded-full bg-card"
              aria-label={words.storefrontShell.home.rowOn(title)}
              disabled={!can.on}
              onClick={() => move(1)}
            >
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>
      <Scroller ref={ref} orientation="horizontal" className="-mx-4 scrollbar-row w-auto px-4">
        <div className="flex gap-3 pb-2">
          {items.map((item) => (
            <MenuProductCard
              key={item.id}
              item={item}
              catalog={catalog}
              now={now}
              onOpen={(id) => router.push(`/${slug}/menu?item=${id}`, { scroll: false })}
              sizes="160px"
              className="w-40 shrink-0"
            />
          ))}
        </div>
      </Scroller>
    </section>
  );
}

export interface BestSellersRowProps {
  slug: string;
  catalog: Catalog;
}

export function BestSellersRow({ slug, catalog }: BestSellersRowProps) {
  const items = getBestSellerItems(catalog.items.filter((item) => item.status === 'active'));
  return (
    <ProductRow
      slug={slug}
      title={words.storefrontShell.home.bestSellers}
      items={items}
      catalog={catalog}
    />
  );
}
