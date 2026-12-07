import type { ReactNode } from 'react';
import { PhoneIcon } from 'lucide-react';
import { directionsUrl, messengerUrl, words, type ShopContact } from '@smartapp/core';
import { IconTile } from '../components/reui/icon-tile';
import { BrandMark, type BrandMarkName } from './brand-mark';

// The shop's round contact tiles (c-icon-tile soft), shared by the storefront's Home card and Shop info
// sheet and by the dashboard's Settings preview (T156), so the preview can't drift from the real thing.
// Call and Hours keep the shop's colour; Messenger, Google Maps and Facebook show their own round marks
// in the brand's colour (option A).

export const CONTACT_TILE_CLASS =
  'flex min-w-16 flex-col items-center gap-1.5 rounded-xl py-1 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** A tile in the shop's colour with a Lucide icon, and its label. */
export function ContactTile({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <>
      <IconTile variant="soft" size="lg" radius="full" className="text-shop-10-text">
        {icon}
      </IconTile>
      {label}
    </>
  );
}

/**
 * A tile with a brand's own round mark (T156: the Simple Icons glyph, white on the brand's colour) at
 * the same 48 px as the shop-coloured tiles, and its label.
 */
export function BrandContactTile({ brand, label }: { brand: BrandMarkName; label: string }) {
  return (
    <>
      <BrandMark name={brand} className="size-12" />
      {label}
    </>
  );
}

/**
 * Call, Message, Directions and (in the Shop info sheet) Facebook, then any extra tile. The dashboard's
 * "Customers see" card puts them inside an `inert` box, so they open nothing there.
 */
export function ContactTiles({
  contact,
  facebook = false,
  children,
}: {
  contact: ShopContact;
  // The sheet shows Facebook; the Home card has the Hours tile there instead.
  facebook?: boolean | undefined;
  children?: ReactNode;
}) {
  const info = words.storefrontShell.info;
  const chat = messengerUrl(contact.messengerUsername);
  const directions = directionsUrl(contact);
  const page = facebook ? contact.facebookUrl : null;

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
    <div className="flex flex-wrap justify-around gap-2">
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
