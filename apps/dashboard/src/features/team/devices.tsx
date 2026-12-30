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
import { callName, teamWords, type Team, type TeamDevice, type TeamPerson } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { PageEmpty } from '@/app/page-state';
import { StaffFace, staffName } from '@/app/team/staff-face';
import { dayInLine, sinceText } from '@/app/team/when';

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
  const groups = (['shared', 'own'] as const).flatMap((kind) => {
    const devices = team.devices.filter((d) => d.kind === kind);
    return devices.length > 0 ? [{ kind, devices }] : [];
  });
  return (
    <div className="flex flex-col gap-5 p-3.5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-bold">{W.title}</h2>
          <p className="text-sm text-muted-foreground">{W.line}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <AddTile icon={TabletIcon} title={W.useThis} line={W.useThisLine} onClick={onUseHere} />
          <AddTile
            icon={QrCodeIcon}
            title={W.useOther}
            line={W.useOtherLine}
            onClick={onUseOther}
          />
        </div>
      </div>
      {groups.length === 0 ? (
        <PageEmpty
          icon={<TabletSmartphoneIcon />}
          title={W.none}
          description={W.noneLine}
          className="py-8 md:py-10"
        />
      ) : (
        groups.map(({ kind, devices }) => (
          <section key={kind} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              {W[kind]}
              <span className="tabular-nums">{devices.length}</span>
            </h3>
            <ul className="divide-y rounded-2xl border bg-background">
              {devices.map((d) => (
                <DeviceRow key={d.id} device={d} team={team} now={now} onLogOut={onLogOut} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function DeviceRow({
  device,
  team,
  now,
  onLogOut,
}: {
  device: TeamDevice;
  team: Team;
  now: Date;
  onLogOut: (device: TeamDevice) => void;
}) {
  const on = team.people.find((p) => p.id === device.usedBy);
  const whose = team.people.find((p) => p.id === device.staffId);
  return (
    <li className="flex items-center gap-3 py-2.5 pr-2 pl-3">
      <DevicePicture device={device} face={whose ?? on} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-bold">{device.name}</span>
        <DeviceLine
          device={device}
          on={on ? callName(staffName(on), team.people.map(staffName)) : null}
          now={now}
        />
      </span>
      <Button
        variant="ghost"
        aria-label={W.logOutOf(device.name)}
        className="h-11 min-w-11 gap-1.5 px-2 font-semibold text-muted-foreground md:h-9 md:px-3"
        onClick={() => onLogOut(device)}
      >
        <LogOutIcon aria-hidden="true" />
        <span className="hidden md:inline">{W.logOut}</span>
      </Button>
    </li>
  );
}

const DEVICE_ICONS: Readonly<Record<TeamDevice['kind'], LucideIcon>> = {
  own: SmartphoneIcon,
  shared: TabletIcon,
};

/** A phone shows whose it is; a shared tablet, the face of who is on it in its corner. */
function DevicePicture({ device, face }: { device: TeamDevice; face: TeamPerson | undefined }) {
  const Icon = DEVICE_ICONS[device.kind];
  if (device.kind === 'own' && face) return <StaffFace person={face} size="md" badge={false} />;
  return (
    <span
      aria-hidden="true"
      className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
    >
      <Icon className="size-6" />
      {face ? (
        <StaffFace
          person={face}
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
    return <span className={quiet}>{W.waiting(dayInLine(device.waitingUntil, now))}</span>;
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
      className="flex flex-col gap-2.5 rounded-2xl border-2 border-dashed p-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:gap-3.5"
    >
      <span
        aria-hidden="true"
        className="relative flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"
      >
        <Icon className="size-6" />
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
