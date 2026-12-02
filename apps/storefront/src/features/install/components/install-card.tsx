'use client';

import Link from 'next/link';
import { ChevronRightIcon, XIcon } from 'lucide-react';
import { artPath, getAppWords, words } from '@smartapp/core';
import { useInstallDismissed, useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { installCardVisible } from '../install-rules';
import { useInstallGuide } from '../install-store';
import { InstallGuide } from './install-guide';

const W = words.install;

/**
 * Add the shop to the home screen (T13, T141), shown after an order: the steps for this phone (the browser's
 * Install pop-up, iPhone Safari 26 or older, Chrome on iPhone, Samsung Internet, or "open in your browser"),
 * and a link to Get the app. Hidden when installed, on a computer, and for 30 days after Hide this; Get the
 * app and Account › Get the app still show the steps.
 */
export function InstallCard({ slug, shopName }: { slug: string; shopName: string }) {
  const guide = useInstallGuide();
  const now = useNow();
  const { dismissedAt, dismiss } = useInstallDismissed(slug);
  const visible = installCardVisible({ guide, dismissedAt, now });
  if (!visible) return null;

  return (
    <section
      id="install-card"
      aria-labelledby="install-card-title"
      className="relative flex flex-col gap-4 rounded-3xl bg-info-soft p-5 text-info-soft-foreground sm:p-6 print:hidden"
    >
      <div className="flex items-center gap-3 pr-9">
        <img
          src={artPath('install')}
          alt=""
          width={48}
          height={48}
          loading="lazy"
          className="size-12 shrink-0 object-contain"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="install-card-title" className="text-base font-semibold text-balance">
            {W.title(shopName)}
          </h2>
          <p className="text-sm opacity-90">{W.text}</p>
        </div>
      </div>

      <div className="rounded-2xl bg-card p-4 text-card-foreground">
        <InstallGuide guide={guide} shopName={shopName} />
      </div>
      <Link
        href={`/${slug}/app`}
        className="flex min-h-11 items-center gap-1 self-start text-sm font-semibold underline-offset-4 hover:underline"
      >
        {getAppWords.title}
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </Link>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => dismiss(new Date())}
        aria-label={W.dismiss}
        className="absolute top-2 right-2 size-11 rounded-full"
      >
        <XIcon aria-hidden="true" className="size-5" />
      </Button>
    </section>
  );
}
