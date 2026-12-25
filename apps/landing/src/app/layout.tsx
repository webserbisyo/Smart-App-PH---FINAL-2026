import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { seoWords } from '@smartapp/core/seo.js';
import { cn } from '@smartapp/ui/lib/utils';
import { isLive, landingUrl } from '../env';
import { archivo, caveat, fraunces, text } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(landingUrl),
  applicationName: seoWords.platformName,
  ...(isLive ? {} : { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-PH"
      className={cn(
        'scroll-pt-19 motion-safe:scroll-smooth',
        archivo.variable,
        text.variable,
        caveat.variable,
        fraunces.variable,
      )}
    >
      <body className="overflow-x-clip bg-land-red font-land land-text text-land-ink antialiased">
        {children}
      </body>
    </html>
  );
}
