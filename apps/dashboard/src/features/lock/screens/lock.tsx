import * as React from 'react';
import { Link, Navigate, useRouter } from '@tanstack/react-router';
import { LockIcon, LogInIcon, SmartphoneIcon, StoreIcon, UsersIcon } from 'lucide-react';
import {
  callName,
  doorWords,
  errorWords,
  settingsWords,
  type StaffDoorOf,
  type StaffFaceData,
} from '@smartapp/core';
import {
  errorCodeOf,
  staffDoorKey,
  useMyDrawer,
  useQueryClient,
  useStaffDoor,
  type StaffDoorClient,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { staffDoor } from '@/app/data';
import { leaveSampleOwner, openWith } from '@/app/guards';
import { asksFirstCount } from '@/app/drawers/first-count';
import { JOB_HOME } from '@/app/job-pages';
import { lockWanted, pageAfterLock, setLockWanted } from '@/app/lock';
import { jobOf, staffOf } from '@/app/me';
import { forgetAnyOfflineLogin } from '@/app/offline/cold-start';
import { chimeIfOn } from '@/app/orders/use-order-sound';
import { PageError } from '@/app/page-state';
import { staffName } from '@/app/team/staff-face';
import { usePageTitle } from '@/app/use-page-title';
import { Faces } from '../faces.js';
import { LockFrame } from '../frame.js';
import { LockNotice } from '../notice.js';
import { PersonFrame, PickPin, PinStep } from '../person-step.js';

const W = doorWords;
const CHECK_SHOWS_MS = 450;
const DRAWER_WAIT_MS = 1_800;

// Opening this page always locks first; only then does it ask who may come in. Asked again until the API says yes,
// so a lock tapped with no signal still holds.
const lockedDoor: StaffDoorClient = {
  ...staffDoor,
  door: async () => {
    if (!lockWanted()) return staffDoor.door();
    const door = await staffDoor.lock();
    // With no team device there is nothing to lock: an owner who types the address stays logged in.
    if (door.state !== 'none') {
      leaveSampleOwner();
      await forgetAnyOfflineLogin().catch(() => undefined);
    }
    setLockWanted(false);
    return door;
  },
};

/** Who's here? The faces of the team on their shared tablet or own phone, and their PIN (T227). */
export function LockScreen({ out }: { out: boolean }) {
  usePageTitle(W.who);
  const queryClient = useQueryClient();
  // Nothing the last person read stays in this tab.
  React.useEffect(() => {
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== staffDoorKey[0] });
  }, [queryClient]);
  const door = useStaffDoor(lockedDoor);
  const [pickedId, setPickedId] = React.useState<string | null>(null);
  useNewOrderChime(door.data?.state === 'locked' ? door.data.newOrders : undefined);

  const toFaces = () => {
    setPickedId(null);
    setLockWanted(true);
    void door.refetch();
  };

  if (door.isPending) return <Waiting />;
  if (door.isError && !door.data)
    return (
      <LockFrame shop={null} footer={<EmailLogin />}>
        <PageError
          title={W.cantOpen}
          message={errorWords(errorCodeOf(door.error))}
          retryLabel={settingsWords.tryAgain}
          onRetry={() => void door.refetch()}
        />
      </LockFrame>
    );

  const now = door.data;
  switch (now.state) {
    case 'none':
      if (!now.unlinked && !out) return <Navigate to="/" replace />;
      return (
        <LockFrame shop={null}>
          <LockNotice
            icon={SmartphoneIcon}
            title={W.unlinked.title}
            body={W.unlinked.body}
            action={<EmailLogin main />}
          />
        </LockFrame>
      );
    case 'paused':
      return (
        <LockFrame shop={now.shop}>
          <LockNotice
            icon={StoreIcon}
            title={W.paused.title(now.shop.name)}
            body={W.paused.body}
            action={<EmailLogin main />}
          />
        </LockFrame>
      );
    case 'in':
      return <Entering door={now} />;
    case 'setup':
      return (
        <LockFrame shop={now.shop}>
          <PickPin person={now.person} name={nameOf(now.person)} onBack={toFaces} />
        </LockFrame>
      );
    case 'locked': {
      const { people, device } = now;
      // Someone's own phone has one face, so it goes straight to the PIN.
      const only = device.kind === 'own' ? people[0] : undefined;
      const picked = only ?? people.find((p) => p.id === pickedId);
      if (people.length === 0)
        return (
          <LockFrame shop={now.shop}>
            <LockNotice
              icon={UsersIcon}
              title={W.nobody.title}
              body={W.nobody.body}
              action={<EmailLogin main />}
            />
          </LockFrame>
        );
      return (
        <LockFrame shop={now.shop} footer={picked && !only ? null : <EmailLogin />}>
          {picked ? (
            <PinStep
              key={picked.id}
              person={picked}
              name={callName(staffName(picked), people.map(staffName))}
              onBack={only ? undefined : () => setPickedId(null)}
            />
          ) : (
            <Faces door={now} onPick={(person) => setPickedId(person.id)} />
          )}
        </LockFrame>
      );
    }
  }
}

const nameOf = (person: StaffFaceData) => callName(staffName(person), []);

/** The PIN was right: a check over the face, then their page. */
function Entering({ door }: { door: StaffDoorOf<'in'> }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const page = pageAfterLock(staffOf(door));
  // A cashier who starts fresh counts the cash first (T232); a slow answer never keeps them at the door.
  const starts = jobOf(staffOf(door)) === 'cashier' && page === JOB_HOME.cashier;
  const drawer = useMyDrawer({ enabled: starts });
  const known = !starts || drawer.isFetched;
  React.useEffect(() => {
    const timer = window.setTimeout(
      () => {
        openWith(door);
        // The next lock starts from a fresh answer, never from this one.
        queryClient.removeQueries({ queryKey: staffDoorKey });
        const first = starts && drawer.data && asksFirstCount(drawer.data);
        router.history.replace(first ? '/drawer' : page);
      },
      known ? CHECK_SHOWS_MS : DRAWER_WAIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [door, router, queryClient, page, starts, known, drawer.data]);
  const name = nameOf(door.person);
  return (
    <LockFrame shop={door.shop}>
      <PersonFrame person={door.person} name={name} title={W.hi(name)} done />
    </LockFrame>
  );
}

/** A locked tablet still rings: more orders than a moment ago. */
function useNewOrderChime(count: number | undefined): void {
  const before = React.useRef<number | undefined>(undefined);
  React.useEffect(() => {
    if (count === undefined) return;
    if (before.current !== undefined && count > before.current) chimeIfOn();
    before.current = count;
  }, [count]);
}

export function EmailLogin({ main = false }: { main?: boolean }) {
  return (
    <Button
      variant={main ? 'default' : 'ghost'}
      className={
        main ? 'h-12 w-full gap-2 text-base font-bold' : 'h-11 gap-2 text-muted-foreground'
      }
      nativeButton={false}
      render={<Link to="/login" />}
    >
      <LogInIcon aria-hidden="true" />
      {W.owner}
    </Button>
  );
}

function Waiting() {
  return (
    <LockFrame shop={null}>
      <span className="sr-only" role="status">
        {W.checking}
      </span>
      <LockIcon aria-hidden="true" className="size-8 text-muted-foreground" />
      <div aria-hidden="true" className="flex flex-wrap justify-center gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 w-36 rounded-3xl md:w-44" />
        ))}
      </div>
    </LockFrame>
  );
}
