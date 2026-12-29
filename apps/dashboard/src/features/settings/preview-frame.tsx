import * as React from 'react';
import type { Storefront } from '@smartapp/core';
import { errorWords, settingsWords } from '@smartapp/core';
import { errorCodeOf, useStorefront } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useReducedMotion } from '@smartapp/ui/hooks/use-reduced-motion';
import { ShopLookTheme } from '@/app/shop-look';

// "Customers see" previews beside a settings form on laptops (decision T64). They draw the storefront's own
// parts (packages/ui/compositions, T229) from the unsaved draft, in the shop's own colours and fonts, so the
// owner sees a change before saving it and a preview can't drift from the shop.

/** Loads the shop as customers get it and puts its look around the preview. */
export function ShopPreviewFrame({
  slug,
  children,
}: {
  slug: string;
  children: (storefront: Storefront) => React.ReactNode;
}) {
  const query = useStorefront(slug);
  const sf = query.data?.storefront;
  if (sf) return <ShopLookTheme look={sf.look}>{children(sf)}</ShopLookTheme>;
  if (query.isError)
    return (
      <Card className="items-start gap-3 p-4">
        <p className="text-sm text-muted-foreground">{errorWords(errorCodeOf(query.error))}</p>
        <Button variant="outline" className="h-9" onClick={() => void query.refetch()}>
          {settingsWords.tryAgain}
        </Button>
      </Card>
    );
  return <Skeleton className="h-96 w-full rounded-2xl" />;
}

/**
 * A page longer than a phone's screen, scrolling in its own box. When `follow` names another part, or the
 * same part changed (`key`), the box moves there: the owner sees what they are editing without looking for it.
 */
export function PhoneScroll({
  follow,
  children,
}: {
  follow: { part: string; key: string } | null;
  children: React.ReactNode;
}) {
  const boxRef = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const part = follow?.part;
  const key = follow?.key;
  // Where it starts is where a customer starts: the top.
  const seen = React.useRef({ part, key });
  React.useEffect(() => {
    if (seen.current.part === part && seen.current.key === key) return;
    seen.current = { part, key };
    const view = boxRef.current?.querySelector<HTMLElement>('[data-slot="scroll-hint"]');
    const target = part ? view?.querySelector<HTMLElement>(`[data-preview-part="${part}"]`) : null;
    if (!view || !target) return;
    const top =
      target.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop;
    // The first parts belong to the top of the page, with the cover still in view.
    const y = top < view.clientHeight - target.clientHeight ? 0 : top - 16;
    view.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }, [part, key, reduced]);
  return (
    <div
      ref={boxRef}
      className="flex h-150 flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xs"
    >
      {/* At its end the wheel moves the page on: the preview never holds the owner. */}
      <ScrollHint className="overscroll-auto">{children}</ScrollHint>
    </div>
  );
}
