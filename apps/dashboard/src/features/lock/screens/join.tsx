import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { CompassIcon, LinkIcon, StoreIcon, TabletSmartphoneIcon } from 'lucide-react';
import { doorWords, errorWords, isInApp, ownerAppWords, settingsWords } from '@smartapp/core';
import { errorCodeOf, useOpenDeviceLink, useSession } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { ownerAuth, staffDoor } from '@/app/data';
import { leaveSampleOwner, sampleOwnerHere } from '@/app/guards';
import { forgetShellSession } from '@/app/shell-session';
import { usePageTitle } from '@/app/use-page-title';
import { LockFrame } from '../frame.js';
import { LockNotice } from '../notice.js';
import { PasteLink } from '../paste-link.js';

const W = doorWords.link;
// Shorter than any code we make: a link that lost its end.
const CODE_MIN = 20;

/**
 * The owner's link or QR for a new tablet or someone's own phone (T227). It opens by itself, and again until someone
 * has logged in with it (T242). It asks first where an owner is logged in, because that owner is logged out here, and
 * inside Messenger or Facebook, whose own browser forgets the login.
 */
export function JoinScreen() {
  usePageTitle(W.opening);
  const navigate = useNavigate();
  const [code, setCode] = React.useState(() => window.location.hash.replace(/^#/, ''));
  const owner = useSession(ownerAuth);
  const open = useOpenDeviceLink(staffDoor);
  const [yes, setYes] = React.useState(false);
  const loggedIn = Boolean(owner.data) || sampleOwnerHere();
  const [stay, setStay] = React.useState(() => !isInApp(navigator.userAgent));
  const go = code.length >= CODE_MIN && stay && !owner.isPending && (!loggedIn || yes);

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

  if (code === '') return <PasteLink onCode={setCode} loggedIn={loggedIn} />;
  if (code.length < CODE_MIN || (open.isError && errorCodeOf(open.error) === 'link_ended'))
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
