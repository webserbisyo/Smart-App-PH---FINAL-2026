import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SerwistProvider } from '@serwist/turbopack/react';
import { words } from '@smartapp/core';
import { serwistDev, siteUrl } from '../env';
import './globals.css';

// Share pictures resolve against this build's own address (T213): the live site unless the build names
// another. Canonical links name the live address themselves (features/seo/site.ts).
export const metadata: Metadata = {
  metadataBase: siteUrl,
  applicationName: words.storefrontShell.platform.title,
  title: words.storefrontShell.platform.title,
  description: words.storefrontShell.platform.intro,
};

// docs/ux.md section 2: cover the notch, keep zoom, resize with the keyboard. Light mode only.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-PH">
      <body>
        {/* One service worker for every shop (T13). Off in `next dev` unless SERWIST_DEV=1. Pages are
            cached by the shop frame (Home, Menu, Orders, Rewards only) and nothing reloads by itself. */}
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV === 'development' && !serwistDev}
          cacheOnNavigation={false}
          reloadOnOnline={false}
        >
          {children}
        </SerwistProvider>
      </body>
    </html>
  );
}
