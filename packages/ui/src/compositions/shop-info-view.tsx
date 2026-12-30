'use client';

import { useState, type ReactNode, type Ref } from 'react';
import {
  Clock3Icon,
  NavigationIcon,
  ShoppingBagIcon,
  StampIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  directionsUrl,
  manilaDate,
  MEMBERS_PILL_MIN,
  orderTypesText,
  todayHoursText,
  waysToPayText,
  words,
  type EditorSection,
  type Storefront,
} from '@smartapp/core';
import { Button, buttonVariants } from '@smartapp/ui/components/button';
import { Separator } from '@smartapp/ui/components/separator';
import { cn } from 'cn';
import { ContactTiles } from './contact-tiles';
import { CopyButton } from './copy-button';
import { HoursList } from './hours-list';
import { MembersPill } from './members-pill';
import { OpenStateChip } from './open-state-chip';
import { ShopHead } from './shop-head';

const W = words.storefrontShell.info;
const HOME = words.storefrontShell.home;

/** The places in the sheet a Settings row changes; `data-preview-part` marks them, so a preview can go there. */
export type ShopInfoPart = 'name' | 'contact' | 'about' | 'hours' | 'address';

function SheetSection({
  title,
  part,
  children,
}: {
  title: string;
  part: ShopInfoPart;
  children: ReactNode;
}) {
  return (
    <section data-preview-part={part} className="flex flex-col gap-1.5">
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
function Facts({ storefront: sf, now }: { storefront: Storefront; now: string | null }) {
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

const noFrame = (_section: EditorSection, node: ReactNode) => node;

/**
 * Everything in the Shop info sheet (R7, R26, T206): cover, name, contact, today, About, the week's hours,
 * address and members. One part for the storefront's sheet and the dashboard's Settings › Shop preview
 * (T229), so the preview can never differ from what customers open. It holds no data of its own: the
 * storefront hands in the live shop, Settings the shop with its unsaved changes.
 */
export function ShopInfoView({
  storefront: sf,
  now,
  share,
  nameRef,
  wrapPart = noFrame,
  origin,
  preview = false,
}: {
  storefront: Storefront;
  // The shop's clock; null while it loads.
  now: string | null;
  // The Share tile: it opens the phone's share sheet on the storefront and is a picture in Settings.
  share?: ReactNode;
  // The storefront's bar watches the name scroll away.
  nameRef?: Ref<HTMLParagraphElement> | undefined;
  // My App's frame around a part, so it can be tapped (T206).
  wrapPart?: ((section: EditorSection, node: ReactNode) => ReactNode) | undefined;
  // Where sample pictures live when this is not the storefront itself.
  origin?: string | undefined;
  // A phone's sheet in a narrow column of a wide screen: no wide-screen sizes.
  preview?: boolean | undefined;
}) {
  const [aboutOpen, setAboutOpen] = useState(false);
  const about = sf.look.sections.about ? (sf.info.about?.trim() ?? '') : '';
  const { contact } = sf.info;
  const directions = directionsUrl(contact);

  return (
    <>
      {wrapPart(
        'cover',
        <ShopHead storefront={sf} size={preview ? 'preview' : 'sheet'} origin={origin} />,
      )}
      <div className={cn('flex flex-col gap-5 px-4 pb-7', !preview && 'sm:px-6')}>
        <div data-preview-part={'name' satisfies ShopInfoPart}>
          <div className="flex min-h-11 items-center justify-end pl-28">
            <OpenStateChip storefront={sf} now={now} />
          </div>
          <p ref={nameRef} className="font-heading text-2xl leading-tight font-bold break-words">
            {sf.info.name}
          </p>
          {sf.info.tagline ? (
            <p className="mt-1 text-sm text-muted-foreground">{sf.info.tagline}</p>
          ) : null}
        </div>

        {wrapPart(
          'contact',
          <div data-preview-part={'contact' satisfies ShopInfoPart}>
            <ContactTiles contact={contact}>{share}</ContactTiles>
          </div>,
        )}
        <Facts storefront={sf} now={now} />
        <Separator />

        {about
          ? wrapPart(
              'about',
              <SheetSection title={W.about} part="about">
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
          <SheetSection title={W.hours} part="hours">
            <HoursList storefront={sf} now={now} />
          </SheetSection>,
        )}

        {contact.showAddress && contact.address
          ? wrapPart(
              'contact',
              <SheetSection title={HOME.address} part="address">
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
            <MembersPill slug={sf.slug} count={sf.membersCount} origin={origin} plain />
          </>
        ) : null}
      </div>
    </>
  );
}
