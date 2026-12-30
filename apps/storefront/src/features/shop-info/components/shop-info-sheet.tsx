'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { XIcon } from 'lucide-react';
import { imageSources, words } from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { ShopInfoView } from '@smartapp/ui/compositions/shop-info-view';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { OpenState } from '../../shell/components/open-state';
import { useShop } from '../../shell/components/shop-context';
import { ShareTile } from './share-tile';

const W = words.storefrontShell.info;

/** The bar's `h-16`, in pixels. */
const BAR_HEIGHT = 64;

/**
 * The close button, always in reach, and once the shop's name has scrolled away a bar with the logo, name and
 * open state (founder, 2026-12-23), so a long page still says whose it is.
 */
function StickyTop({ nameRef }: { nameRef: RefObject<HTMLElement | null> }) {
  const { shop, setInfoOpen } = useShop();
  const { info, look } = shop.storefront;
  const [passed, setPassed] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Measured against the bar itself, so it is right however the page got there (My App jumps to a part).
    const check = () => {
      const name = nameRef.current?.getBoundingClientRect();
      const top = topRef.current?.getBoundingClientRect();
      if (name && top) setPassed(name.bottom < top.top + BAR_HEIGHT);
    };
    document.addEventListener('scroll', check, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', check, { capture: true });
  }, [nameRef]);

  return (
    <div ref={topRef} className="sticky top-0 z-10 h-0">
      <div
        data-shown={passed ? '' : undefined}
        aria-hidden="true"
        className="pointer-events-none flex h-16 items-center gap-3 border-b bg-popover pr-16 pl-4 opacity-0 transition-opacity duration-fast data-shown:opacity-100 motion-reduce:transition-none sm:pl-6"
      >
        <ShopLogo
          name={info.name}
          src={imageSources(info.logo)}
          shape={look.logoShape === 'circle' ? 'round' : 'square'}
          background={look.logoBackground}
        />
        <span className="min-w-0 flex-1 truncate font-heading text-base font-semibold">
          {info.name}
        </span>
        <OpenState />
      </div>
      <Button
        size="icon"
        aria-label={W.close}
        className="absolute top-2.5 right-3 size-11 rounded-full bg-scrim text-on-scrim hover:bg-scrim/90"
        onClick={() => setInfoOpen(false)}
      >
        <XIcon className="size-5" />
      </Button>
    </div>
  );
}

function ShopInfoBody() {
  const { shop, wrapPart } = useShop();
  const now = useNow();
  const nameRef = useRef<HTMLParagraphElement>(null);
  return (
    <>
      <StickyTop nameRef={nameRef} />
      <ShopInfoView
        storefront={shop.storefront}
        now={now}
        nameRef={nameRef}
        wrapPart={wrapPart}
        share={<ShareTile />}
      />
    </>
  );
}

/** Cover, contact, today, About, the week's hours, address and members in one sheet (R7, R26, T206). */
export function ShopInfoSheet() {
  const { infoOpen, setInfoOpen, previewBare } = useShop();
  return (
    <ResponsiveDialog
      open={infoOpen}
      onOpenChange={setInfoOpen}
      title={W.title}
      scroll
      bleed
      full={previewBare}
    >
      {infoOpen ? <ShopInfoBody /> : null}
    </ResponsiveDialog>
  );
}
