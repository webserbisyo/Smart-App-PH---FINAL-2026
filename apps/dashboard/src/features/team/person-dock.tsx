import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  KeyRoundIcon,
  LogOutIcon,
  PencilIcon,
  QrCodeIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  UserCheckIcon,
  UserXIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  callName,
  formatClock,
  jobText,
  STAFF_JOBS,
  teamWords,
  type Team,
  type TeamDevice,
  type TeamPerson,
} from '@smartapp/core';
import { useActivity } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useShop } from '@/app/shop';
import { CanDo } from '@/app/team/can-do';
import { StaffFace, staffName } from '@/app/team/staff-face';
import { dayInLine, sinceText } from '@/app/team/when';
import { ActivityRow } from '@/app/activity/activity-row';
import { PersonLine } from './person-line.js';

const W = teamWords;
const LAST_THINGS = 4;

export interface PersonActions {
  onEdit: () => void;
  onNewPin: () => void;
  onMyPin: () => void;
  onTurnOff: () => void;
  onTurnOn: () => void;
  onLinkPhone: () => void;
  onLogOutDevice: (device: TeamDevice) => void;
}

/** One person: what their job can do, their PIN and phone, and what they did last. */
export function PersonDock({
  person,
  team,
  now,
  actions,
  onClose,
}: {
  person: TeamPerson;
  team: Team;
  now: Date;
  actions: PersonActions;
  onClose?: (() => void) | undefined;
}) {
  const { kind } = useShop();
  const owner = person.role === 'owner';
  const name = callName(staffName(person), team.people.map(staffName));
  const job = STAFF_JOBS.find((j) => j === person.role) ?? null;
  const phones = team.devices.filter((d) => d.staffId === person.id);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-3.5 border-b bg-muted/60 p-4">
        <StaffFace person={person} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-lg font-extrabold">{staffName(person)}</h2>
          <p className="text-sm font-semibold text-muted-foreground">
            {jobText(person.role, kind).name}
          </p>
          {owner ? null : <PersonLine person={person} now={now} className="text-sm" />}
        </div>
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-11 self-start"
            aria-label={W.close}
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <ScrollHint className="px-4">
        <div className="flex flex-col gap-5 py-4">
          {person.offAt ? null : (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-bold">{W.login}</h3>
              <PinCard person={person} now={now} actions={actions} />
              {owner ? null : <PhoneCard phones={phones} name={name} now={now} actions={actions} />}
            </section>
          )}
          {job === null ? null : (
            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-bold">{W.can(name)}</h3>
              <CanDo job={job} limit={team.limit} />
            </section>
          )}
          <LastThings person={person} now={now} />
        </div>
      </ScrollHint>
      {owner ? null : (
        <div className="flex shrink-0 gap-2 border-t p-3">
          {person.offAt ? (
            <Button className="h-11 flex-1 gap-1.5 font-bold" onClick={actions.onTurnOn}>
              <UserCheckIcon aria-hidden="true" />
              {W.turnOn}
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                className="h-11 flex-1 gap-1.5 font-bold"
                onClick={actions.onEdit}
              >
                <PencilIcon aria-hidden="true" />
                {W.edit}
              </Button>
              <Button
                variant="outline"
                className="h-11 flex-1 gap-1.5 font-bold text-destructive-text"
                onClick={actions.onTurnOff}
              >
                <UserXIcon aria-hidden="true" />
                {W.turnOff}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PinCard({
  person,
  now,
  actions,
}: {
  person: TeamPerson;
  now: Date;
  actions: PersonActions;
}) {
  const P = W.pin;
  const until = person.pinUntil ?? '';
  const mine = person.role === 'owner';
  const said = {
    none: P.none,
    starter: {
      title: P.starter.title,
      line: P.starter.line(dayInLine(until || now.toISOString(), now)),
    },
    ended: P.ended,
    own: mine ? P.mine : P.own,
    waiting: { title: P.waiting.title, line: P.waiting.line(formatClock(until || now)) },
    blocked: P.blocked,
  }[person.pin];
  return (
    <LoginCard
      icon={KeyRoundIcon}
      title={said.title}
      line={said.line}
      warn={person.pin === 'ended' || person.pin === 'blocked' || person.pin === 'waiting'}
      action={
        <Button
          variant={person.pin === 'none' ? 'default' : 'outline'}
          className="h-11 gap-1.5 font-bold md:h-9"
          onClick={mine ? actions.onMyPin : actions.onNewPin}
        >
          {mine ? <KeyRoundIcon aria-hidden="true" /> : <RefreshCwIcon aria-hidden="true" />}
          {mine ? (person.pin === 'none' ? W.setPin : W.changePin) : W.newPin}
        </Button>
      }
    />
  );
}

/** Their own phone, if the owner lets them use it: it opens only for them. */
function PhoneCard({
  phones,
  name,
  now,
  actions,
}: {
  phones: readonly TeamDevice[];
  name: string;
  now: Date;
  actions: PersonActions;
}) {
  if (phones.length === 0)
    return (
      <LoginCard
        icon={SmartphoneIcon}
        title={W.theirPhone}
        line={W.linkPhoneLine}
        action={
          <Button
            variant="outline"
            className="h-11 gap-1.5 font-bold md:h-9"
            onClick={actions.onLinkPhone}
          >
            <QrCodeIcon aria-hidden="true" />
            {W.linkPhone}
          </Button>
        }
      />
    );
  return phones.map((phone) => (
    <LoginCard
      key={phone.id}
      icon={SmartphoneIcon}
      title={W.phoneOf(name)}
      line={phoneLine(phone, now)}
      action={
        <Button
          variant="outline"
          className="h-11 gap-1.5 font-bold md:h-9"
          onClick={() => actions.onLogOutDevice(phone)}
        >
          <LogOutIcon aria-hidden="true" />
          {W.device.logOut}
        </Button>
      }
    />
  ));
}

function phoneLine(phone: TeamDevice, now: Date): string {
  if (phone.waitingUntil) return W.device.waiting(dayInLine(phone.waitingUntil, now));
  return phone.lastSeenAt ? W.device.seen(dayInLine(phone.lastSeenAt, now)) : W.device.neverSeen;
}

function LoginCard({
  icon: Icon,
  title,
  line,
  warn = false,
  action,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  warn?: boolean;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border p-3">
      <span
        aria-hidden="true"
        className={
          warn
            ? 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text'
            : 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground'
        }
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-32 flex-1 flex-col">
        <span className="text-sm font-bold">{title}</span>
        <span className="text-xs text-muted-foreground">{line}</span>
      </span>
      {action}
    </div>
  );
}

function LastThings({ person, now }: { person: TeamPerson; now: Date }) {
  const who = person.role === 'owner' ? 'owner' : person.id;
  const activity = useActivity('all', who);
  const lines = (activity.data?.pages[0]?.lines ?? []).slice(0, LAST_THINGS);
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">
          {person.role === 'owner' ? W.lastThingsYou : W.lastThings}
        </h3>
        {lines.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 h-11 gap-1 font-bold text-primary md:h-8"
            nativeButton={false}
            render={<Link to="/team/activity" search={{ who }} preload="intent" />}
          >
            {W.allActivity}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {activity.isPending ? (
        <div aria-hidden="true" className="flex flex-col gap-2 py-1">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">{W.nothingYet}</p>
      ) : (
        <ul className="-mx-3.5 divide-y">
          {lines.map((line) => (
            <ActivityRow key={line.id} line={line} when={sinceText(line.at, now)} face={false} />
          ))}
        </ul>
      )}
    </section>
  );
}
