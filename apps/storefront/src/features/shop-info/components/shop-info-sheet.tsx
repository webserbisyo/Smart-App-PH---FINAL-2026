'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Clock3Icon,
  NavigationIcon,
  ShoppingBagIcon,
  StampIcon,
  WalletIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  directionsUrl,
  imageSources,
  manilaDate,
  MEMBERS_PILL_MIN,
  orderTypesText,
  todayHoursText,
  waysToPayText,
  words,
} from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button, buttonVariants } from '@smartapp/ui/components/button';
import { Separator } from '@smartapp/ui/components/separator';
import { ContactTiles } from '@smartapp/ui/compositions/contact-tiles';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { cn } from '@smartapp/ui/lib/utils';
import { OpenState } from '../../shell/components/open-state';
import { useShop } from '../../shell/components/shop-context';
import { HoursList } from './hours-list';
import { MembersPill } from './members-pill';
import { ShareTile } from './share-tile';
import { ShopHead } from './shop-head';

const W = words.storefrontShell.info;
const HOME = words.storefrontShell.home;

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="font-heading text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex min-h-8 items-center gap-3">
      <Icon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** What a customer asks first: open today, how to get it, how to pay, what the stamps win. */
function Facts() {
  const { shop } = useShop();
  const now = useNow();
  const sf = shop.storefront;
  const types = orderTypesText(sf.orderTypes);
  const card = sf.stampCard;
  return (
    <ul className="flex flex-col text-sm">
      {now ? (
        <Fact icon={Clock3Icon}>{W.todayHours(todayHoursText(sf, manilaDate(now)))}</Fact>
      ) : null}
      {types ? <Fact icon={ShoppingBagIcon}>{types}</Fact> : null}
      <Fact icon={WalletIcon}>{waysToPayText(sf.payments)}</Fact>
      {card.status === 'on' ? (
        <Fact icon={StampIcon}>
          {HOME.stampCard.guestTitle(card.rule.stampsNeeded, card.reward.title)}
        </Fact>
      ) : null}
    </ul>
  );
}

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
  const { slug, shop, wrapPart } = useShop();
  const [aboutOpen, setAboutOpen] = useState(false);
  const nameRef = useRef<HTMLParagraphElement>(null);
  const sf = shop.storefront;
  const about = sf.look.sections.about ? (sf.info.about?.trim() ?? '') : '';
  const { contact } = sf.info;
  const directions = directionsUrl(contact);

  return (
    <>
      <StickyTop nameRef={nameRef} />
      {wrapPart('cover', <ShopHead storefront={sf} size="sheet" />)}
      <div className="flex flex-col gap-5 px-4 pb-7 sm:px-6">
        <div>
          <div className="flex min-h-11 items-center justify-end pl-28">
            <OpenState />
          </div>
          <p ref={nameRef} className="font-heading text-2xl leading-tight font-bold">
            {sf.info.name}
          </p>
          {sf.info.tagline ? (
            <p className="mt-1 text-sm text-muted-foreground">{sf.info.tagline}</p>
          ) : null}
        </div>

        {wrapPart(
          'contact',
          <ContactTiles contact={contact}>
            <ShareTile />
          </ContactTiles>,
        )}
        <Facts />
        <Separator />

        {about
          ? wrapPart(
              'about',
              <SheetSection title={W.about}>
                <p
                  className={cn(
                    'text-sm leading-relaxed whitespace-pre-line',
                    !aboutOpen && 'line-clamp-3',
                  )}
                >
                  {about}
                </p>
                {about.length > 160 ? (
                  <Button
                    variant="link"
                    className="h-11 self-start p-0"
                    onClick={() => setAboutOpen((v) => !v)}
                  >
                    {aboutOpen ? HOME.showLess : HOME.showMore}
                  </Button>
                ) : null}
              </SheetSection>,
            )
          : null}

        {wrapPart(
          'hours',
          <SheetSection title={W.hours}>
            <HoursList storefront={sf} />
          </SheetSection>,
        )}

        {contact.showAddress && contact.address
          ? wrapPart(
              'contact',
              <SheetSection title={HOME.address}>
                <p className="text-sm">{contact.address}</p>
                {contact.pickupNote ? (
                  <p className="text-sm text-muted-foreground">{contact.pickupNote}</p>
                ) : null}
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {directions ? (
                    <a
                      href={directions}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: 'outline' }),
                        'h-11 rounded-full px-4',
                      )}
                    >
                      <NavigationIcon aria-hidden="true" />
                      {W.directions}
                    </a>
                  ) : null}
                  <CopyButton
                    value={contact.address}
                    label={W.copyAddress}
                    className="h-11 rounded-full px-4"
                  />
                </div>
              </SheetSection>,
            )
          : null}

        {sf.membersCount >= MEMBERS_PILL_MIN ? (
          <>
            <Separator />
            <MembersPill slug={slug} count={sf.membersCount} plain />
          </>
        ) : null}
      </div>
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
