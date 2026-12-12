'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { DownloadIcon } from 'lucide-react';
import { welcomeStampOffered, words } from '@smartapp/core';
import { useMyAccount } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { cn } from '@smartapp/ui/lib/utils';
import { useShop } from '../../shell/components/shop-context';
import { promptInstall, useInstallGuide } from '../install-store';

const W = words.storefrontShell;

/**
 * The top bar's install icon (T161), for everyone who has not added the shop yet, guests included. When the
 * browser's own Install pop-up is ready (Android Chrome, Samsung, desktop Chrome) a tap opens it; anywhere else
 * (iPhone, Messenger's browser, a pop-up already turned down) it opens Get the app with this phone's steps.
 * The top bar loads it once the page is idle, so it stays out of the first JavaScript (T31); it grows the
 * right-hand icons leftwards, so nothing the customer sees moves. Hidden in the installed app, and on a
 * computer until the pop-up is ready. A mint dot says the shop gives a welcome stamp this customer can get.
 */
export function InstallButton({
  tip: Tip,
}: {
  // The top bar's hover tip for a mouse (R49), so the icon is named like its neighbours.
  tip: ComponentType<{ label: string; children: ReactNode }>;
}) {
  const { slug, shop } = useShop();
  const guide = useInstallGuide();
  const account = useMyAccount(slug);
  const [opening, setOpening] = useState(false);
  if (guide === 'installed') return null;

  // A member who already had the welcome stamp gets no promise; the dot waits until we know who it is.
  const stamp =
    welcomeStampOffered(shop.storefront.stampCard) &&
    account.isSuccess &&
    (account.data === null || account.data.welcomeWaiting);
  const label = stamp ? W.getAppStamp : W.getApp;
  const className = cn(
    'relative size-11 rounded-full standalone:hidden',
    guide === 'prompt' ? null : 'lg:hidden',
  );
  const face = (
    <>
      <DownloadIcon aria-hidden="true" className="size-5" />
      {stamp ? (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-member ring-2 ring-shop-60"
        />
      ) : null}
    </>
  );

  return (
    <Tip label={label}>
      {guide === 'prompt' ? (
        <Button
          id="install-button"
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          disabled={opening}
          onClick={() => {
            setOpening(true);
            void promptInstall().finally(() => setOpening(false));
          }}
        >
          {face}
        </Button>
      ) : (
        <Button
          id="install-button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          nativeButton={false}
          // No preload: it fetched Get the app on every page and slowed the menu's item sheet (T161b).
          render={<Link href={`/${slug}/app`} prefetch={false} />}
        >
          {face}
        </Button>
      )}
    </Tip>
  );
}
