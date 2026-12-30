import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRightIcon,
  CheckIcon,
  LockOpenIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptTextIcon,
  StampIcon,
  UserPlusIcon,
  WalletIcon,
  type LucideIcon,
  CoinsIcon,
} from 'lucide-react';
import {
  closesForOthers,
  daySlipWords,
  drawerWords,
  pointsWords,
  type Actor,
  type MyDrawer,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { rewardReady } from '@smartapp/ui/compositions/celebrate';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { cn } from 'cn';
import { ActorFace } from '@/app/activity/activity-row';
import { DaySlip } from '@/app/drawers/day-slip';
import { jobOf, useStaff } from '@/app/me';
import { useLock } from '@/app/shell/use-lock';
import { useStampCard } from '@smartapp/data';

const W = drawerWords;

export function Facts({ today }: { today: MyDrawer['today'] }) {
  const points = Boolean(useStampCard().data?.points);
  return (
    <ul className="flex w-full gap-2">
      <Fact icon={ReceiptTextIcon} value={today.orders} label={W.facts.orders(today.orders)} />
      <Fact
        icon={points ? CoinsIcon : StampIcon}
        value={today.stamps}
        label={points ? pointsWords.given(today.stamps) : W.facts.stamps(today.stamps)}
      />
      <Fact icon={UserPlusIcon} value={today.members} label={W.facts.members(today.members)} />
    </ul>
  );
}

function Fact({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl bg-muted/60 px-1 py-3 text-center">
      <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
      <span className="text-xl font-extrabold tabular-nums">{value.toLocaleString('en-PH')}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </li>
  );
}

/** How a count ended. */
export interface Counted {
  // The drawer it closed.
  id: string;
  exact: boolean;
  streak: number;
  // Whose drawer it was, and how to call them; `mine`: it was their own.
  whose: Actor;
  name: string;
  mine: boolean;
  // The same cash is the next drawer, and it is theirs.
  tookOver: boolean;
}

/** What the last count says. How much it was off, or which way, is for the owner's eyes. */
function resultText({ exact, streak, name, mine, tookOver }: Counted, owner: boolean) {
  const R = W.result;
  if (mine)
    return {
      title: exact ? R.exact : R.off,
      line: owner
        ? exact
          ? R.ownerExact
          : R.ownerOff
        : exact
          ? R.streak(streak, name)
          : R.thanks(name),
    };
  return {
    title: tookOver ? R.yours : R.othersClosed(name),
    line: owner && !exact ? R.ownerOff : exact ? R.othersExact(name) : R.othersOff,
  };
}

export function DrawerResultView({
  counted,
  today,
  onAgain,
}: {
  counted: Counted;
  today: MyDrawer['today'];
  // Back to the page: a new drawer, or the one just taken over.
  onAgain: () => void;
}) {
  const staff = useStaff();
  const lock = useLock();
  const { exact, tookOver, mine } = counted;
  const owner = staff === null || staff.person.role === 'owner';
  // The slip says how much it was off: for the owner and a manager only, like Team, Drawers.
  const seesSlip = closesForOthers(jobOf(staff));
  const [slip, setSlip] = React.useState(false);
  const text = resultText(counted, owner);
  React.useEffect(() => {
    if (exact) void rewardReady();
  }, [exact]);
  return (
    <section className="m-auto flex w-full max-w-md flex-col items-center gap-4 py-8 text-center">
      <span className="relative">
        <ActorFace actor={counted.whose} className="size-28" />
        <span
          aria-hidden="true"
          className={cn(
            'absolute -right-1 -bottom-1 flex size-11 items-center justify-center rounded-full ring-4 ring-background',
            exact ? 'bg-success text-success-foreground' : 'bg-foreground text-background',
          )}
        >
          {exact ? <DrawnCheckIcon className="size-6" /> : <CheckIcon className="size-6" />}
        </span>
      </span>
      <div role="status">
        <h2 className="text-3xl font-extrabold">{text.title}</h2>
        <p className="text-muted-foreground">{text.line}</p>
      </div>
      {mine ? <Facts today={today} /> : null}
      {tookOver ? (
        <Button
          nativeButton={false}
          render={<Link to="/orders/new" />}
          className="h-13 w-full gap-2 text-base font-bold"
        >
          <PlusIcon aria-hidden="true" />
          {W.newOrder}
        </Button>
      ) : staff?.device.kind === 'shared' ? (
        <Button
          className="h-13 w-full gap-2 text-base font-bold"
          onClick={() => lock({ page: '/' })}
        >
          <ArrowLeftRightIcon aria-hidden="true" />
          {W.next}
        </Button>
      ) : owner ? (
        <Button
          nativeButton={false}
          render={<Link to="/team/drawers" />}
          className="h-13 w-full gap-2 text-base font-bold"
        >
          <WalletIcon aria-hidden="true" />
          {W.seeAll}
        </Button>
      ) : null}
      {seesSlip ? (
        <>
          <Button
            variant="outline"
            className="h-13 w-full gap-2 text-base font-bold"
            onClick={() => setSlip(true)}
          >
            <PrinterIcon aria-hidden="true" />
            {daySlipWords.see}
          </Button>
          <DaySlip id={counted.id} open={slip} onClose={() => setSlip(false)} />
        </>
      ) : null}
      <Button variant="ghost" className="h-11 gap-1.5" onClick={onAgain}>
        {tookOver ? <WalletIcon aria-hidden="true" /> : <LockOpenIcon aria-hidden="true" />}
        {tookOver ? W.title : W.openAgain}
      </Button>
    </section>
  );
}
