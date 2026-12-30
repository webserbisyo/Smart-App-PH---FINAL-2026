'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { imageUrl, payQrWords } from '@smartapp/core';
import { PayQrCard, type PayQrCardProps } from '@smartapp/ui/compositions/pay-qr-card';

// The bigger QR loads only when someone taps it.
const QrViewer = dynamic(() => import('./qr-viewer').then((m) => m.QrViewer), { ssr: false });

const Q = payQrWords;

/** The address to show: a demo or saved QR at 640 px, or a picture the owner just added. */
export function qrSrc(ref: string): string | null {
  if (/^(blob:|data:|https?:\/\/)/.test(ref)) return ref;
  return imageUrl(ref, 640);
}

export interface PayQrProps extends Omit<PayQrCardProps, 'src' | 'onZoom' | 'phone'> {
  // The owner's QR (a media ref).
  readonly qr: string;
}

/** The shop's QR on checkout and on the receipt (T107). Tap the QR to see it bigger. */
export function PayQr({ qr, ...card }: PayQrProps) {
  const src = qrSrc(qr);
  const [zoom, setZoom] = useState(false);
  return (
    <>
      <PayQrCard {...card} src={src} onZoom={() => setZoom(true)} />
      {zoom && src ? (
        <QrViewer
          src={src}
          alt={Q.alt(card.method)}
          title={Q.biggerTitle}
          onClose={() => setZoom(false)}
        />
      ) : null}
    </>
  );
}
