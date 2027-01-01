import * as React from 'react';
import { CheckIcon } from 'lucide-react';
import { formatPeso, STARTER_PRICE_MONTHLY, signupWords, words } from '@smartapp/core';
import { useTrackEvent, type UserClaims, useTrialDays } from '@smartapp/data';
import { Link } from '@tanstack/react-router';
import { env } from '@/app/env';
import { captureAttribution, newEventId, pixelTrack, readFbp, startPixel } from '@/app/meta-pixel';
import { usePageTitle } from '@/app/use-page-title';
import { signupDraftFor } from '../signup-draft.js';
import { SignupForm } from '../signup-form.js';

const W = signupWords;
const HEAD_LINK =
  'inline-flex min-h-11 items-center text-base font-bold whitespace-nowrap underline underline-offset-4';

/**
 * The sign-up page (decision T249; T89 and T108 before it): the logo and Log in on our blue, the shop's own name
 * as it is typed, and the short form in one card, the same on every screen size. The Meta Pixel loads here only
 * (T90).
 */
export function SignupScreen({ finishing = null }: { finishing?: UserClaims | null }) {
  // The free trial days from Super Admin › Setup (T261).
  const trialDays = useTrialDays();
  usePageTitle(W.pageTitle);
  const [attribution] = React.useState(() => captureAttribution(window.location.search));
  const track = useTrackEvent();
  const counted = React.useRef(false);

  const send = (name: 'PageView' | 'Contact') => {
    const eventId = newEventId(name);
    pixelTrack(name, eventId);
    track.mutate(
      {
        name,
        eventId,
        fbp: readFbp(),
        fbc: attribution.fbc,
        pageUrl: window.location.href.split('#')[0] ?? window.location.href,
        source: attribution.source,
      },
      { onError: () => undefined },
    );
  };

  // Once per visit: the pixel starts and the page view goes to both sides with one id.
  const onOpen = React.useEffectEvent(() => {
    if (counted.current) return;
    counted.current = true;
    startPixel(finishing?.isAdmin ?? false);
    send('PageView');
  });
  React.useEffect(() => onOpen(), []);

  // Signed in: on arrival with no shop yet, or once the email code is typed here (T135).
  const [signedInAs, setSignedInAs] = React.useState<string | null>(finishing?.email ?? null);
  const [shopName, setShopName] = React.useState(
    () => signupDraftFor(finishing?.email ?? null)?.shopName ?? '',
  );

  return (
    <main className="flex min-h-dvh flex-col bg-primary-soft dark:bg-background">
      <div className="bg-primary px-4 pt-safe pb-28 text-primary-foreground">
        <div className="mx-auto flex max-w-140 items-center justify-between gap-3 py-2.5">
          <span className="inline-flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-tight whitespace-nowrap">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-foreground p-1">
              <img
                src="/brand/smartappph-mark-96.webp"
                alt=""
                width={96}
                height={96}
                decoding="async"
                className="size-full object-contain"
              />
            </span>
            {words.appName}
          </span>
          {/* Signed in without a shop: Log in would only bring them back here, so the link logs out. */}
          {signedInAs ? (
            <Link to="/logout" className={HEAD_LINK} title={W.signedInAs(signedInAs)}>
              {W.logOut}
            </Link>
          ) : (
            <Link to="/login" className={HEAD_LINK}>
              {W.logIn}
            </Link>
          )}
        </div>
        <div className="mx-auto flex max-w-120 flex-col gap-1 px-1 pt-3">
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words sm:text-3xl">
            {shopName.trim() || W.yourApp}
          </h1>
          <p className="text-base font-semibold">
            {W.priceLine(trialDays, formatPeso(STARTER_PRICE_MONTHLY))}
          </p>
        </div>
      </div>
      <div className="mx-auto -mt-23 w-full max-w-127 px-4 pb-safe">
        <SignupForm
          attribution={attribution}
          onShopName={setShopName}
          onSignedIn={setSignedInAs}
          finishing={finishing}
        />
        <ul className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-foreground sm:gap-x-5 sm:text-base">
          {W.trust.map((line) => (
            <li key={line} className="flex items-center gap-1">
              <CheckIcon className="size-4 text-success-text" strokeWidth={3} aria-hidden="true" />
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-2 pb-6 text-center text-base text-foreground">
          {W.needHelp}{' '}
          <a
            href={env.VITE_MESSENGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            onClick={() => send('Contact')}
          >
            {W.messenger}
          </a>
        </p>
      </div>
    </main>
  );
}
