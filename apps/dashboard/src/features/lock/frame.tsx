import * as React from 'react';
import { formatClock, formatManila, type MyShop } from '@smartapp/core';
import { useNow } from '@/app/orders/use-now';
import { ShopMark, ShopStatusLine } from '@/app/shell/shop-status';
import { shopFace, ShopContext } from '@/app/shop';

/** The lock screen's page (T227): the shop and the clock on top, one thing to do in the middle. */
export function LockFrame({
  shop,
  footer,
  children,
}: {
  shop: MyShop | null;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const now = useNow(10_000);
  const face = React.useMemo(() => (shop ? shopFace(shop) : null), [shop]);
  return (
    // The faces show each job the way this kind of shop calls it.
    <ShopContext value={face}>
      <div className="flex min-h-dvh flex-col bg-background pt-safe pb-safe">
        <header className="flex items-center gap-3 px-5 py-4 md:px-8 md:py-6">
          {face ? (
            <>
              <ShopMark shop={face} size="md" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-bold">{face.name}</span>
                <ShopStatusLine slug={face.slug} className="text-xs font-semibold" />
              </span>
            </>
          ) : (
            <span className="flex-1" />
          )}
          <span className="shrink-0 text-right">
            <time className="block text-2xl leading-none font-extrabold tabular-nums">
              {formatClock(now)}
            </time>
            <span className="text-xs text-muted-foreground">{formatManila(now, 'date')}</span>
          </span>
        </header>
        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-5 pb-6 md:gap-8">
          {children}
        </main>
        {footer ? (
          <footer className="flex justify-center px-5 pb-4 md:pb-6">{footer}</footer>
        ) : null}
      </div>
    </ShopContext>
  );
}
