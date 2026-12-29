import type { ReactNode } from 'react';
import { PhoneIcon } from 'lucide-react';
import { directionsUrl, messengerUrl, words, type ShopContact } from '@smartapp/core';
import { BrandMark, type BrandMarkName } from './brand-mark';

// The shop's round contact tiles (c-icon-tile soft), shared by the storefront's Home card and Shop info
// sheet and by the dashboard's Settings preview (T156), so the preview can't drift from the real thing.
// Call and Share keep the shop's colour; Messenger, Google Maps and Facebook show their own round marks
// on a white circle (T206). All on one line: each tile takes an equal share of the width, and never less than
// its word, so five labels stay apart on a 320 px phone and in the preview (T229).

export const CONTACT_TILE_CLASS =
  'flex min-w-fit flex-1 flex-col items-center gap-1.5 rounded-xl py-1 text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** A tile in the shop's colour with a Lucide icon, and its label. */
export function ContactTile({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <>
      <span className="flex size-12 items-center justify-center rounded-full bg-shop-10-soft text-shop-10-soft-foreground *:size-5">
        {icon}
      </span>
      {label}
    </>
  );
}

/**
 * A tile with a brand's own round mark (T156) on a white circle the size of the shop-coloured tiles (T206),
 * and its label.
 */
export function BrandContactTile({ brand, label }: { brand: BrandMarkName; label: string }) {
  return (
    <>
      <span className="flex size-12 items-center justify-center rounded-full bg-on-scrim ring-1 ring-foreground/10">
        <BrandMark name={brand} className="size-6" />
      </span>
      {label}
    </>
  );
}

/**
 * Call, Message, Directions and Facebook, each only when the shop filled it in, then any extra tile (Share). The dashboard's
 * "Customers see" card puts them inside an `inert` box, so they open nothing there.
 */
export function ContactTiles({
  contact,
  children,
}: {
  contact: ShopContact;
  children?: ReactNode;
}) {
  const info = words.storefrontShell.info;
  const chat = messengerUrl(contact.messengerUsername);
  const directions = directionsUrl(contact);
  const page = contact.facebookUrl;

  const tile = (key: string, href: string, inner: ReactNode, external: boolean) => (
    <a
      key={key}
      href={href}
      className={CONTACT_TILE_CLASS}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {inner}
    </a>
  );

  return (
    <div className="flex justify-around gap-1">
      {contact.phone
        ? tile(
            'call',
            `tel:${contact.phone}`,
            <ContactTile icon={<PhoneIcon />} label={info.call} />,
            false,
          )
        : null}
      {chat
        ? tile('message', chat, <BrandContactTile brand="messenger" label={info.message} />, true)
        : null}
      {directions
        ? tile(
            'directions',
            directions,
            <BrandContactTile brand="google-maps" label={info.directions} />,
            true,
          )
        : null}
      {page
        ? tile('facebook', page, <BrandContactTile brand="facebook" label={info.facebook} />, true)
        : null}
      {children}
    </div>
  );
}
