import * as React from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { LinkIcon, StoreIcon, TabletSmartphoneIcon } from 'lucide-react';
import { doorWords, errorWords, settingsWords } from '@smartapp/core';
import { errorCodeOf, useOpenDeviceLink, useSession } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ownerAuth, staffDoor } from '@/app/data';
import { leaveSampleOwner, sampleOwnerHere } from '@/app/guards';
import { forgetShellSession } from '@/app/shell-session';
import { usePageTitle } from '@/app/use-page-title';
import { LockFrame } from '../frame.js';
import { LockNotice } from '../notice.js';

const W = doorWords.link;
// Shorter than any code we make: a link that lost its end.
const CODE_MIN = 20;

/**
 * The owner's link or QR for a new tablet or someone's own phone (T227). It opens once, by itself. On a browser
 * where an owner is logged in it asks first, because that owner is logged out here.
 */
export function JoinScreen() {
  usePageTitle(W.opening);
  const navigate = useNavigate();
  const [code] = React.useState(() => window.location.hash.replace(/^#/, ''));
  const owner = useSession(ownerAuth);
  const open = useOpenDeviceLink(staffDoor);
  const [yes, setYes] = React.useState(false);
  const loggedIn = Boolean(owner.data) || sampleOwnerHere();
  const go = code.length >= CODE_MIN && !owner.isPending && (!loggedIn || yes);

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
      },
    );
  }, [go, isIdle, mutate, code, navigate]);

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
