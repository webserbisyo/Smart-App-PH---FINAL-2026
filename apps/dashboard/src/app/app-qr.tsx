import { useState } from 'react';
import { PRINT_INK } from '@smartapp/core/rules/order-summary';
import { QRCodeOverlay } from '@smartapp/ui/components/qr-code';
import { qrSvgDataUrl } from '@smartapp/ui/lib/qr-svg';
import { cn } from '@smartapp/ui/lib/utils';
import { storefrontUrl } from './shop-link.js';

/**
 * The App QR's centre picture (T170): the shop's own app icon, the one customers get on their home screen,
 * so the App QR and the menu QR look different at a glance. A code with a picture in it uses error
 * correction H (it still reads with 30 % covered); the icon covers about a fifth of the width.
 */
export const APP_QR_LEVEL = 'H';

/** The shop's drawn app icon (its logo, or its initials on its colour), served by the storefront. */
export function appIconUrl(slug: string): string {
  return `${storefrontUrl(slug)}/icon/icon-512.png`;
}

/**
 * The icon over the middle of an on-screen or printed QR. Size it to about a fifth of the code. The storefront
 * serves it once the shop is live; until then (or offline) the code stays whole, never a broken picture (T263).
 */
export function AppQrIcon({ src, className }: { src: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return null;
  return (
    <QRCodeOverlay className={cn('rounded-lg bg-paper p-0.5', className)}>
      <img
        src={src}
        alt=""
        className="size-full rounded-md object-cover"
        onError={() => setFailed(src)}
      />
    </QRCodeOverlay>
  );
}

async function loadImage(src: string, crossOrigin: boolean): Promise<HTMLImageElement> {
  const img = new Image();
  if (crossOrigin) img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  return img;
}

// The saved picture: the code with a quiet margin, the icon on a white rounded square in the middle.
const SIDE = 1024;
const MARGIN = 64;
const ICON_SHARE = 0.2;

/**
 * The App QR as a PNG with its icon drawn in (T170). The installed QR's own Save only has the code, so the
 * picture is drawn here. If the icon can't be read (no internet), the code is saved without it: at level H
 * it reads the same.
 */
export async function appQrPicture(link: string, iconSrc: string): Promise<Blob> {
  const code = SIDE - MARGIN * 2;
  const [qr, icon] = await Promise.all([
    qrSvgDataUrl(link, PRINT_INK.black, PRINT_INK.white, { level: APP_QR_LEVEL, width: code }).then(
      (src) => loadImage(src, false),
    ),
    loadImage(iconSrc, true).catch(() => null),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');
  ctx.fillStyle = PRINT_INK.white;
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.drawImage(qr, MARGIN, MARGIN, code, code);
  if (icon) {
    const box = Math.round(code * ICON_SHARE);
    const pad = Math.round(box * 0.06);
    const at = Math.round((SIDE - box) / 2);
    ctx.fillStyle = PRINT_INK.white;
    ctx.beginPath();
    ctx.roundRect(at, at, box, box, Math.round(box * 0.18));
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(at + pad, at + pad, box - pad * 2, box - pad * 2, Math.round(box * 0.14));
    ctx.clip();
    ctx.drawImage(icon, at + pad, at + pad, box - pad * 2, box - pad * 2);
    ctx.restore();
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas_unavailable'))),
      'image/png',
    ),
  );
}
