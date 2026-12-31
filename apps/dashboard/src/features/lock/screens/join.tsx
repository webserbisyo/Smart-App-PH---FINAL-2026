import * as React from 'react';
import { Link, Navigate, useNavigate } from '@tanstack/react-router';
import {
  CompassIcon,
  LinkIcon,
  SmartphoneIcon,
  StoreIcon,
  TabletSmartphoneIcon,
} from 'lucide-react';
import {
  doorWords,
  errorWords,
  isInApp,
  ownerAppWords,
  settingsWords,
  teamCodeOf,
  teamCodeText,
  teamLinkCode,
} from '@smartapp/core';
import { errorCodeOf, useOpenDeviceLink, useSession } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { ownerAuth, staffDoor } from '@/app/data';
import { leaveSampleOwner, sampleOwnerHere } from '@/app/guards';
import { InstallGuideSteps } from '@/app/install-guide';
import { isStandalone, useInstallGuide } from '@/app/install';
import { forgetShellSession } from '@/app/shell-session';
import { usePageTitle } from '@/app/use-page-title';
import { LockFrame } from '../frame.js';
import { LockNotice } from '../notice.js';

const W = doorWords.link;
// On an iPhone these browsers can add the app; the app keeps its own login (T255).
const IPHONE_ADDS = new Set(['ios_safari', 'ios_old', 'ios_chrome']);

/**
 * The owner's link or QR for a new tablet or someone's own phone (T227). It opens by itself, and again until someone
 * has logged in with it (T242). It asks first where an owner is logged in, because that owner is logged out here, and
 * inside Messenger or Facebook, whose own browser forgets the login.
 */
export function JoinScreen() {
  usePageTitle(W.opening);
  const navigate = useNavigate();
  const [code] = React.useState(() => teamLinkCode(window.location.hash.replace(/^#/, '')) ?? '');
  const teamCode = teamCodeOf(code);
  const guide = useInstallGuide();
  // An iPhone in its browser, with a short code: first the app, where the code goes. They may stay here instead.
  const [here, setHere] = React.useState(
    () => !teamCode || isStandalone() || !IPHONE_ADDS.has(guide),
  );
  const owner = useSession(ownerAuth);
  const open = useOpenDeviceLink(staffDoor);
  const [yes, setYes] = React.useState(false);
  const loggedIn = Boolean(owner.data) || sampleOwnerHere();
  const [stay, setStay] = React.useState(() => !isInApp(navigator.userAgent));
  const go = code !== '' && here && stay && !owner.isPending && (!loggedIn || yes);

  const { mutate, isIdle } = open;
  React.useEffect(() => {
    if (!go || !isIdle) return;
    mutate(
      { code },
      {
        onSuccess: () => {
          leaveSampleOwner();
          forgetShellSession();
          void navigate({ to: '/lock', replace: true });
        },
        onError: (error) => {
          // The same link again on the phone it already let in: it just opens.
          if (loggedIn || errorCodeOf(error) !== 'link_ended') return;
          staffDoor.door().then(
            (door) => {
              if (door.state !== 'none') void navigate({ to: '/lock', replace: true });
            },
            () => undefined,
          );
        },
      },
    );
  }, [go, isIdle, mutate, code, navigate, loggedIn]);

  if (code === '' && window.location.hash === '' && !loggedIn)
    return <Navigate to="/login" search={{ side: 'team' }} replace />;
  if (code === '' || (open.isError && errorCodeOf(open.error) === 'link_ended'))
    return (
      <LockFrame shop={null}>
        <LockNotice
          icon={LinkIcon}
          title={W.endedTitle}
          body={W.endedBody}
          action={
            <Button
              className="h-12 w-full text-base font-bold"
              nativeButton={false}
              render={<Link to="/" />}
            >
              {loggedIn ? W.home : W.login}
            </Button>
          }
        />
      </LockFrame>
    );
  if (open.isError)
    return (
      <LockFrame shop={null}>
        <LockNotice
          icon={LinkIcon}
          title={W.failed}
          body={errorWords(errorCodeOf(open.error))}
          action={
            <Button className="h-12 w-full text-base font-bold" onClick={() => open.reset()}>
              {settingsWords.tryAgain}
            </Button>
          }
        />
      </LockFrame>
    );
  if (!stay)
    return (
      <LockFrame shop={null}>
        <LockNotice
          icon={CompassIcon}
          title={ownerAppWords.add.inAppTitle}
          body={W.inApp}
          action={
            <>
              <CopyButton
                value={window.location.href}
                label={W.inAppCopy}
                variant="default"
                className="h-12 w-full text-base font-bold"
              />
              <Button
                variant="outline"
                className="h-12 w-full text-base font-bold"
                onClick={() => setStay(true)}
              >
                {W.inAppStay}
              </Button>
            </>
          }
        />
      </LockFrame>
    );
  if (!here && teamCode)
    return (
      <LockFrame shop={null}>
        <LockNotice
          icon={SmartphoneIcon}
          title={W.appTitle}
          body={W.appBody}
          action={
            <div className="flex flex-col gap-4 text-left">
              <InstallGuideSteps guide={guide} />
              <div className="flex flex-col items-center gap-3 rounded-2xl bg-muted p-4 text-center">
                <p className="text-sm font-semibold text-balance">{W.appThen}</p>
                <p className="font-mono text-3xl font-extrabold tracking-widest">
                  {teamCodeText(teamCode)}
                </p>
                <CopyButton
                  value={teamCodeText(teamCode)}
                  label={W.appCopy}
                  variant="default"
                  className="h-12 w-full text-base font-bold"
                />
              </div>
              <Button
                variant="outline"
                className="h-12 w-full text-base font-bold"
                onClick={() => setHere(true)}
              >
                {W.appHere}
              </Button>
            </div>
          }
        />
      </LockFrame>
    );
  if (!owner.isPending && loggedIn && !yes)
    return (
      <LockFrame shop={null}>
        <LockNotice
          icon={StoreIcon}
          title={W.ownerTitle}
          body={W.ownerBody}
          action={
            <>
              <Button className="h-12 w-full text-base font-bold" onClick={() => setYes(true)}>
                {W.ownerUse}
              </Button>
              <Button
                variant="outline"
                className="h-12 w-full text-base font-bold"
                nativeButton={false}
                render={<Link to="/" />}
              >
                {W.ownerStay}
              </Button>
            </>
          }
        />
      </LockFrame>
    );
  return (
    <LockFrame shop={null}>
      <span
        aria-hidden="true"
        className="flex size-20 items-center justify-center rounded-3xl bg-primary-soft text-primary"
      >
        <TabletSmartphoneIcon className="size-10" />
      </span>
      <p role="status" className="flex items-center gap-2 text-lg font-bold">
        <Spinner aria-hidden="true" />
        {W.opening}
      </p>
    </LockFrame>
  );
}
