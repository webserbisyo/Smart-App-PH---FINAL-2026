'use client';

import Link from 'next/link';
import { artPath, vocab, words, type ShopKind } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { EmptyState } from '@smartapp/ui/compositions/empty-state';

/** Nothing to check out: one way back to the menu. Loads only when shown (T173, JS budget). */
export default function CheckoutEmpty({ slug, kind }: { slug: string; kind: ShopKind }) {
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col pt-2 pb-24">
      <EmptyState
        id="checkout-empty"
        art={artPath('basket_empty')}
        title={words.basket.empty}
        description={words.basket.emptyHint}
        action={
          <Button
            nativeButton={false}
            render={<Link href={`/${slug}/menu`} />}
            className="h-11 rounded-full bg-shop-10 px-6 text-shop-10-foreground hover:bg-shop-10-hover"
          >
            {words.basket.browse(vocab(kind).catalog)}
          </Button>
        }
      />
    </div>
  );
}
