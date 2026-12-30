import type * as React from 'react';
import {
  LockIcon,
  LogOutIcon,
  PlusIcon,
  QrCodeIcon,
  SmartphoneIcon,
  TabletIcon,
  TabletSmartphoneIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  callName,
  formatClock,
  teamWords,
  type Team,
  type TeamDevice,
  type TeamPerson,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { PageEmpty } from '@/app/page-state';
import { StaffFace, staffName } from '@/app/team/staff-face';
import { sinceText } from '@/app/team/when';

const W = teamWords.device;

/** The shop's tablets and the phones of its people, who is on each now, and logging one out when it is lost. */
export function Devices({
  team,
  now,
  onUseHere,
  onUseOther,
  onLogOut,
}: {
  team: Team;
  now: Date;
  onUseHere: () => void;
  onUseOther: () => void;
  onLogOut: (device: TeamDevice) => void;
}) {
  const names = team.people.map(staffName);
  return (
    <div className="flex flex-col gap-3 p-3.5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-bold">{W.title}</h2>
        <p className="text-sm text-muted-foreground">{W.line}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <AddTile icon={TabletIcon} title={W.useThis} line={W.useThisLine} onClick={onUseHere} />
        <AddTile icon={QrCodeIcon} title={W.useOther} line={W.useOtherLine} onClick={onUseOther} />
      </div>
      {team.devices.length === 0 ? (
        <PageEmpty
          icon={<TabletSmartphoneIcon />}
          title={W.none}
          description={W.noneLine}
          className="py-8 md:py-10"
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {team.devices.map((d, i) => {
            const on = team.people.find((p) => p.id === d.usedBy);
            return (
              <li
                key={d.id}
                className={cn(
                  staggerIn(i),
                  'flex items-center gap-3 rounded-2xl border bg-background p-3.5',
                )}
              >
                <DevicePicture device={d} on={on} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-bold">{d.name}</span>
                  <DeviceLine
                    device={d}
                    on={on ? callName(staffName(on), names) : null}
                    now={now}
                  />
                </span>
                <Button
                  variant="outline"
                  className="h-11 gap-1.5 font-semibold md:h-9"
                  onClick={() => onLogOut(d)}
                >
                  <LogOutIcon aria-hidden="true" />
                  {W.logOut}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const DEVICE_ICONS: Readonly<Record<TeamDevice['kind'], LucideIcon>> = {
  own: SmartphoneIcon,
  shared: TabletIcon,
};

/** The device with the face of who is on it in its corner. */
function DevicePicture({ device, on }: { device: TeamDevice; on: TeamPerson | undefined }) {
  const Icon = DEVICE_ICONS[device.kind];
  return (
    <span
      aria-hidden="true"
      className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
    >
      <Icon className="size-7" />
      {on ? (
        <StaffFace
          person={on}
          size="sm"
          badge={false}
          className="absolute -right-1.5 -bottom-1.5 ring-2 ring-background"
        />
      ) : null}
    </span>
  );
}

function DeviceLine({ device, on, now }: { device: TeamDevice; on: string | null; now: Date }) {
  const quiet = 'text-sm text-muted-foreground';
  if (device.waitingUntil)
    return <span className={quiet}>{W.waiting(formatClock(device.waitingUntil))}</span>;
  if (on)
    return (
      <span className="flex items-center gap-1.5 text-sm">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
        <span className="truncate font-semibold text-success-text">{W.usedBy(on)}</span>
      </span>
    );
  return (
    <span className={cn(quiet, 'flex items-center gap-1.5')}>
      <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate">
        {device.lastSeenAt
          ? `${W.locked} · ${W.seen(sinceText(device.lastSeenAt, now))}`
          : W.neverSeen}
      </span>
    </span>
  );
}

function AddTile({
  icon: Icon,
  title,
  line,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  onClick: () => void;
}): React.ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3.5 rounded-2xl border-2 border-dashed p-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary"
      >
        <Icon className="size-7" />
        <PlusIcon
          className="absolute -right-1 -bottom-1 size-5 rounded-full bg-primary p-0.5 text-primary-foreground"
          strokeWidth={3}
        />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold">{title}</span>
        <span className="text-sm text-muted-foreground">{line}</span>
      </span>
    </button>
  );
}
