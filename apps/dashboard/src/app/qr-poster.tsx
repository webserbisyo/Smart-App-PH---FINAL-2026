import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  settingsWords,
  shareWords,
  type ImageSources,
  type ShopLook as ShopLookValue,
} from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { cn } from 'cn';
import { APP_QR_LEVEL, AppQrIcon } from './app-qr.js';
import { ShopLookTheme } from './shop-look.js';

const W = settingsWords.shop;
// The QR draws on a canvas first; the dialog waits for it (the same wait as an order ticket).
const QR_WAIT_MS = 2000;

// 'qr' prints the code alone (T147), from Share my shop: no name, no words, nothing to cut around.
export type PosterSize = 'a4' | 'a6' | 'qr';

/**
 * The shop poster says Scan to order; the app poster (T161) says Scan to get our app, and promises the welcome
 * stamp only while the shop's card gives one.
 */
export interface PosterWords {
  readonly app: boolean;
  readonly stamp: boolean;
}
const SHOP_POSTER: PosterWords = { app: false, stamp: false };

/** The shop's colours and logo on its posters (T204); without them a poster is black on white paper. */
export interface PosterLook {
  readonly look: ShopLookValue;
  readonly logo: ImageSources | null;
}

/** The sheet's colour: the order poster in the shop's own colour, the app poster in its dark ink. */
export const posterSheet = (app: boolean): string =>
  app ? 'bg-paper-foreground text-paper' : 'bg-shop-10 text-shop-10-foreground';

/**
 * The shop's QR poster (T118 task 9.2). In the shop's colours since T204, the QR always black on white so
 * any phone reads it. A4 for a wall, A6 for the counter; globals.css picks the paper size from `data-size`.
 */
function Poster({
  size,
  name,
  link,
  kind,
  icon,
  shop,
}: {
  size: PosterSize;
  name: string;
  link: string;
  kind: PosterWords;
  icon: string | undefined;
  shop: PosterLook | undefined;
}) {
  // The App QR carries the shop's app icon in its middle, at error correction H (T170).
  const level = icon ? APP_QR_LEVEL : 'M';
  if (size === 'qr') {
    return (
      <div
        data-slot="print-poster"
        data-size={size}
        className="hidden flex-col items-center justify-center print:flex"
      >
        <QRCode value={link} size={1024} level={level}>
          <QRCodeSvg className="size-80! *:size-full" />
          {icon ? <AppQrIcon src={icon} className="size-16" /> : null}
        </QRCode>
      </div>
    );
  }
  const big = size === 'a4';
  const lines = (
    <>
      {shop?.logo ? (
        <ShopLogo name={name} src={shop.logo} size="lg" className={big ? 'size-28' : 'size-12'} />
      ) : null}
      <p className={big ? 'text-5xl font-extrabold' : 'text-2xl font-extrabold'}>{name}</p>
      <p className={big ? 'text-3xl font-semibold' : 'text-lg font-semibold'}>
        {kind.app ? shareWords.appPosterScan : W.posterScan}
      </p>
      <QRCode value={link} size={big ? 1024 : 512} level={level}>
        <div
          className={cn('relative bg-paper', shop && (big ? 'rounded-3xl p-6' : 'rounded-xl p-3'))}
        >
          <QRCodeSvg className={big ? 'size-96! *:size-full' : 'size-44! *:size-full'} />
          {icon ? <AppQrIcon src={icon} className={big ? 'size-20' : 'size-9'} /> : null}
        </div>
      </QRCode>
      <p className={big ? 'text-2xl' : 'text-sm'}>
        {kind.app
          ? kind.stamp
            ? shareWords.appPosterStamp
            : shareWords.appPosterPlain
          : W.posterJoin}
      </p>
      <p className={big ? 'text-lg' : 'text-xs'}>
        {W.posterOr} <span className="font-semibold">{link.replace(/^https?:\/\//, '')}</span>
      </p>
      <p className={big ? 'text-sm' : 'text-xs'}>{W.posterBy}</p>
    </>
  );
  const stack = 'flex-col items-center justify-center text-center';
  if (!shop)
    return (
      <div
        data-slot="print-poster"
        data-size={size}
        className={cn('hidden gap-6 print:flex', stack)}
      >
        {lines}
      </div>
    );
  return (
    <div data-slot="print-poster" data-size={size} data-look="shop" className="hidden print:block">
      <ShopLookTheme look={shop.look}>
        <div
          data-slot="poster-sheet"
          className={cn('flex', big ? 'gap-6' : 'gap-3', stack, posterSheet(kind.app))}
        >
          {lines}
        </div>
      </ShopLookTheme>
    </div>
  );
}

function PrintPoster({
  size,
  name,
  link,
  kind,
  icon,
  shop,
  onDone,
}: {
  size: PosterSize;
  name: string;
  link: string;
  kind: PosterWords;
  icon: string | undefined;
  shop: PosterLook | undefined;
  onDone: () => void;
}) {
  React.useEffect(() => {
    window.addEventListener('afterprint', onDone, { once: true });
    const id = window.setTimeout(() => window.print(), QR_WAIT_MS);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', onDone);
    };
  }, [onDone]);
  return <Poster size={size} name={name} link={link} kind={kind} icon={icon} shop={shop} />;
}

/** Prints the poster through the browser's print dialog; `node` goes anywhere in the page. */
export function useQrPoster(
  name: string,
  link: string,
  kind: PosterWords = SHOP_POSTER,
  // The App QR's centre icon (T170).
  icon?: string | undefined,
  // The shop's colours and logo (T204), once they are loaded.
  shop?: PosterLook | undefined,
) {
  const [job, setJob] = React.useState<{ size: PosterSize; n: number } | null>(null);
  const print = React.useCallback((size: PosterSize) => {
    setJob((prev) => ({ size, n: (prev?.n ?? 0) + 1 }));
  }, []);
  const done = React.useCallback(() => setJob(null), []);
  const node =
    job && typeof document !== 'undefined'
      ? createPortal(
          <PrintPoster
            key={job.n}
            size={job.size}
            name={name}
            link={link}
            kind={kind}
            icon={icon}
            shop={shop}
            onDone={done}
          />,
          document.body,
        )
      : null;
  return { print, printing: job !== null, node };
}
