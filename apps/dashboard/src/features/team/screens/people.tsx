import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  EyeIcon,
  IdCardIcon,
  KeyRoundIcon,
  PlusIcon,
  RadioIcon,
  TabletIcon,
  TabletSmartphoneIcon,
  TriangleAlertIcon,
  UserPlusIcon,
  UsersIcon,
  UserXIcon,
} from 'lucide-react';
import {
  callName,
  errorWords,
  settingsWords,
  STAFF_MAX,
  teamWords,
  type Team,
  type TeamDevice,
  type TeamPerson,
} from '@smartapp/core';
import {
  errorCodeOf,
  useActivity,
  useNewPin,
  useTeam,
  useTurnOffPerson,
  useTurnOnPerson,
  useUnlinkDevice,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { Tiles, type Tile } from '@/app/number-tiles';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { PageHead } from '@/app/shell/page-bar';
import { StartPage } from '@/app/start-page';
import { JobTag, StaffFace, staffName } from '@/app/team/staff-face';
import { sinceText } from '@/app/team/when';
import { useMediaQuery } from '@/app/use-media-query';
import { ActivityRow, EveryoneContext } from '@/app/activity/activity-row';
import { Confirm, type Question } from '../confirm.js';
import { Devices } from '../devices.js';
import { PersonDock, type PersonActions } from '../person-dock.js';
import { PersonLine } from '../person-line.js';
import { ProOnly } from '@/app/pro/pro-only';
import { useTeamSearch, type TeamShow } from '../search.js';
import { useTeamTabs } from '../tabs.js';
import { TeamDialog, type TeamFlow } from '../team-dialog.js';

const W = teamWords;
const JUST_NOW = 6;
const START_ICONS = [UserPlusIcon, IdCardIcon, EyeIcon] as const;

/**
 * Team (T227, the same shape as Members): everyone who can log in, who is on now, and the devices. The picked
 * person stays open beside the list on a wide laptop.
 */
export function TeamPeopleScreen() {
  const waiting = (
    <Page>
      <ListSkeleton />
    </Page>
  );
  return (
    <ProOnly waiting={waiting}>
      <People waiting={waiting} />
    </ProOnly>
  );
}

function People({ waiting }: { waiting: React.ReactNode }) {
  const team = useTeam();
  if (team.isPending) return waiting;
  if (!team.data)
    return (
      <Page>
        <PageError
          title={W.errorTitle}
          message={errorWords(errorCodeOf(team.error))}
          retryLabel={settingsWords.tryAgain}
          onRetry={() => void team.refetch()}
        />
      </Page>
    );
  return <TeamView team={team.data} />;
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead title={W.title} tabs={useTeamTabs()} tabsLabel={W.title} />
      <main className="flex flex-1 flex-col gap-3 px-4 pt-3 md:px-6">{children}</main>
    </div>
  );
}

function TeamView({ team }: { team: Team }) {
  const tabs = useTeamTabs();
  const now = useNow(30_000);
  const wide = useMediaQuery('(min-width: 1280px)');
  const [search, setSearch] = useTeamSearch();
  const [flow, setFlow] = React.useState<TeamFlow | null>(null);
  const [ask, setAsk] = React.useState<Question | null>(null);
  const actionsFor = useActions(team, setFlow, setAsk);

  const active = team.people.filter((p) => !p.offAt);
  const staff = active.filter((p) => p.role !== 'owner');
  const off = team.people.filter((p) => p.offAt);
  const on = active.filter((p) => p.onNow);
  const free = STAFF_MAX - staff.length;
  const fresh = staff.length === 0 && off.length === 0 && team.devices.length === 0;
  const mayAdd = team.pinsReady && free > 0;

  // "Off" goes away with the last person in it.
  const show = search.show === 'off' && off.length === 0 ? 'all' : (search.show ?? 'all');
  const rows = show === 'on' ? on : show === 'off' ? off : active;
  const listed = show !== 'devices';
  const open =
    team.people.find((p) => p.id === search.person) ??
    (wide && listed ? (rows.find((p) => p.role !== 'owner') ?? rows[0]) : undefined);
  const [last, setLast] = React.useState(open);
  if (open && open !== last) setLast(open);

  const tiles: Tile<TeamShow>[] = [
    {
      id: 'all',
      icon: UsersIcon,
      tone: 'bg-primary text-primary-foreground',
      label: W.everyone,
      value: W.ofMax(staff.length, STAFF_MAX),
    },
    {
      id: 'on',
      icon: RadioIcon,
      tone: 'bg-success-soft text-success-text',
      label: W.onNow,
      value: String(on.length),
    },
    {
      id: 'devices',
      icon: TabletSmartphoneIcon,
      tone: 'bg-info-soft text-info-text',
      label: W.devices,
      value: String(team.devices.length),
    },
    ...(off.length > 0
      ? [
          {
            id: 'off' as const,
            icon: UserXIcon,
            tone: 'bg-muted text-muted-foreground',
            label: W.offTitle,
            value: String(off.length),
          },
        ]
      : []),
  ];

  const names = active.map(staffName);
  const dock = (person: TeamPerson, onClose?: () => void) => (
    <PersonDock
      key={person.id}
      person={person}
      team={team}
      now={now}
      actions={actionsFor(person)}
      onClose={onClose}
    />
  );

  const list = (
    <>
      {rows.length === 0 ? (
        <PageEmpty icon={<RadioIcon />} title={W.nobodyOn.title} description={W.nobodyOn.body} />
      ) : (
        <ul className="divide-y">
          {rows.map((p, i) => (
            <PersonRow
              key={p.id}
              person={p}
              now={now}
              picked={wide && open?.id === p.id}
              chevron={!wide}
              className={staggerIn(i)}
              onPick={() => setSearch({ person: p.id })}
            />
          ))}
        </ul>
      )}
      {show === 'all' && mayAdd ? (
        <div className="border-t p-3.5">
          <button
            type="button"
            onClick={() => setFlow({ kind: 'add' })}
            className="flex w-full items-center gap-3.5 rounded-2xl border-2 border-dashed p-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
            >
              <PlusIcon className="size-6" />
            </span>
            <span className="flex flex-col">
              <span className="text-base font-bold">{W.add}</span>
              <span className="text-sm text-muted-foreground">{W.left(free)}</span>
            </span>
          </button>
        </div>
      ) : null}
      {show === 'all' && free <= 0 ? (
        <p className="border-t px-3.5 py-3 text-sm text-muted-foreground">{W.full}</p>
      ) : null}
    </>
  );

  return (
    <EveryoneContext value={names}>
      <div className={cn('flex flex-col', wide && !fresh ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
        <PageHead
          title={W.title}
          tabs={tabs}
          tabsLabel={W.title}
          actions={
            mayAdd && !fresh ? (
              <Button
                className="h-11 gap-2 font-bold max-md:hidden md:h-10"
                onClick={() => setFlow({ kind: 'add' })}
              >
                <UserPlusIcon aria-hidden="true" />
                {W.add}
              </Button>
            ) : undefined
          }
        />
        <main
          className={cn('flex flex-1 gap-4 px-4 pt-3 md:px-6', wide && !fresh && 'min-h-0 pb-4')}
        >
          {fresh ? (
            <TeamStart ready={team.pinsReady} onAdd={() => setFlow({ kind: 'add' })} />
          ) : (
            <>
              <div className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0')}>
                {team.pinsReady ? null : <PinsOff />}
                <Tiles
                  tiles={tiles}
                  value={show}
                  onChange={(id) =>
                    setSearch({ show: id === 'all' ? undefined : id, person: undefined })
                  }
                  label={W.showAria}
                />
                {show === 'all' && team.devices.length === 0 ? (
                  <NoDevice onSetUp={() => setSearch({ show: 'devices', person: undefined })} />
                ) : null}
                <section
                  aria-label={show === 'devices' ? W.devices : W.title}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-card shadow-xs',
                    wide && 'flex min-h-48 flex-col',
                  )}
                >
                  <MaybeScroll on={wide}>
                    {listed ? (
                      list
                    ) : (
                      <Devices
                        team={team}
                        now={now}
                        onUseHere={() => setFlow({ kind: 'use-here' })}
                        onUseOther={() => setFlow({ kind: 'use-other' })}
                        onLogOut={(device) => actionsFor(null).onLogOutDevice(device)}
                      />
                    )}
                  </MaybeScroll>
                </section>
                {listed ? <JustNow now={now} wide={wide} /> : null}
              </div>
              {wide && listed ? (
                <aside
                  aria-label={W.picked}
                  className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
                >
                  {open ? dock(open) : null}
                </aside>
              ) : null}
            </>
          )}
        </main>
        {wide ? null : (
          <ResponsiveSheet
            open={open !== undefined}
            onOpenChange={(o) => (o ? undefined : setSearch({ person: undefined }))}
            title={last ? staffName(last) : W.picked}
          >
            {last ? dock(last, () => setSearch({ person: undefined })) : null}
          </ResponsiveSheet>
        )}
        <TeamDialog
          flow={flow}
          team={team}
          onFlow={setFlow}
          onPick={(id) => (wide ? setSearch({ show: undefined, person: id }) : undefined)}
        />
        <Confirm ask={ask} onClose={() => setAsk(null)} />
      </div>
    </EveryoneContext>
  );
}

/** What the buttons on a person and on a device do. Whatever logs someone out asks first. */
function useActions(
  team: Team,
  setFlow: (flow: TeamFlow) => void,
  setAsk: (ask: Question) => void,
): (person: TeamPerson | null) => PersonActions {
  const newPin = useNewPin();
  const turnOff = useTurnOffPerson();
  const turnOn = useTurnOnPerson();
  const unlink = useUnlinkDevice();
  const names = team.people.filter((p) => !p.offAt).map(staffName);
  return (person) => {
    const id = person?.id ?? '';
    const name = person ? callName(staffName(person), names) : '';
    const face = person ? <StaffFace person={person} size="lg" badge={false} /> : null;
    const failed = (error: unknown) =>
      notify({ title: errorWords(errorCodeOf(error)), tone: 'error' });
    const makePin = async () => {
      const made = await newPin.mutateAsync({ id });
      setFlow({ kind: 'pin', made });
    };
    return {
      onEdit: () => (person ? setFlow({ kind: 'edit', person }) : undefined),
      onMyPin: () => setFlow({ kind: 'my-pin' }),
      onLinkPhone: () => (person ? setFlow({ kind: 'phone', person }) : undefined),
      onNewPin: () => {
        // Nothing to lose while the old PIN opens nothing.
        if (person?.pin === 'ended' || person?.pin === 'blocked') makePin().catch(failed);
        else
          setAsk({
            title: W.newPinConfirm.title(name),
            line: W.newPinConfirm.line,
            button: W.newPinConfirm.button,
            picture: face,
            run: makePin,
          });
      },
      onTurnOff: () =>
        setAsk({
          title: W.turnOffConfirm.title(name),
          line: W.turnOffConfirm.line,
          button: W.turnOffConfirm.button,
          picture: face,
          destructive: true,
          run: async () => {
            await turnOff.mutateAsync({ id });
            notify({ title: W.turnedOff(name), tone: 'success' });
          },
        }),
      onTurnOn: () =>
        turnOn.mutate(
          { id },
          { onSuccess: (made) => setFlow({ kind: 'pin', made }), onError: failed },
        ),
      onLogOutDevice: (device: TeamDevice) =>
        setAsk({
          title: W.device.logOutConfirm.title(device.name),
          line: W.device.logOutConfirm.line,
          button: W.device.logOutConfirm.button,
          destructive: true,
          run: async () => {
            await unlink.mutateAsync({ id: device.id });
            notify({ title: W.device.loggedOut(device.name), tone: 'success' });
          },
        }),
    };
  };
}

function PersonRow({
  person,
  now,
  picked,
  chevron,
  className,
  onPick,
}: {
  person: TeamPerson;
  now: Date;
  picked: boolean;
  chevron: boolean;
  className: string;
  onPick: () => void;
}) {
  const owner = person.role === 'owner';
  return (
    <li className={className}>
      <button
        type="button"
        aria-current={picked ? 'true' : undefined}
        onClick={onPick}
        className="flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-current:bg-primary-soft"
      >
        <StaffFace person={person} size="lg" className={cn(person.offAt && 'opacity-60')} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-base font-bold">{staffName(person)}</span>
            {owner ? (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                {W.you}
              </span>
            ) : null}
          </span>
          <JobTag job={person.role} />
          {owner && !person.onNow ? null : (
            <PersonLine person={person} now={now} className="text-xs" />
          )}
          {/* Beside the name there is no room for it on a phone. */}
          <PinTag person={person} className="mt-0.5 self-start sm:hidden" />
        </span>
        <PinTag person={person} className="max-sm:hidden" />
        {chevron ? (
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        ) : null}
      </button>
    </li>
  );
}

/** Only when the owner has something to do about it. */
function PinTag({ person, className }: { person: TeamPerson; className: string }) {
  if (person.offAt || person.pin === 'own' || person.pin === 'none') return null;
  const alarm = person.pin !== 'starter';
  return (
    <span
      className={cn(
        'flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
        alarm ? 'bg-warning-soft text-warning-text' : 'bg-info-soft text-info-text',
        className,
      )}
    >
      <KeyRoundIcon aria-hidden="true" className="size-3.5" />
      {W.pinTag[person.pin]}
    </span>
  );
}

function JustNow({ now, wide }: { now: Date; wide: boolean }) {
  const activity = useActivity('all');
  const lines = (activity.data?.pages[0]?.lines ?? []).slice(0, JUST_NOW);
  if (lines.length === 0) return null;
  return (
    <section
      aria-labelledby="just-now"
      className={cn(
        'overflow-hidden rounded-2xl border bg-card shadow-xs',
        wide && 'flex min-h-36 flex-1 flex-col',
      )}
    >
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3">
        <h2 id="just-now" className="text-base font-bold">
          {W.justNow}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          className="-my-1.5 -mr-2 h-11 gap-1 font-bold text-primary md:h-8"
          nativeButton={false}
          render={<Link to="/team/activity" preload="intent" />}
        >
          {W.allActivity}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
      <MaybeScroll on={wide}>
        <ul className="divide-y">
          {lines.map((line) => (
            <ActivityRow key={line.id} line={line} when={sinceText(line.at, now)} />
          ))}
        </ul>
      </MaybeScroll>
    </section>
  );
}

/** A tablet is what makes the faces useful, so the first one is offered in the list itself. */
function NoDevice({ onSetUp }: { onSetUp: () => void }) {
  return (
    <section className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-primary/20 bg-primary-soft p-3.5">
      <span
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground"
      >
        <TabletIcon className="size-6" />
      </span>
      <span className="flex min-w-48 flex-1 flex-col">
        <span className="font-bold">{W.device.none}</span>
        <span className="text-sm text-muted-foreground">{W.device.noneLine}</span>
      </span>
      <Button className="h-11 font-bold max-sm:w-full md:h-10" onClick={onSetUp}>
        {W.device.setUp}
      </Button>
    </section>
  );
}

function PinsOff() {
  return (
    <Notice tone="warning" icon={<TriangleAlertIcon aria-hidden="true" />}>
      <span className="font-bold">{W.pinsOff.title}</span> {W.pinsOff.body}
    </Notice>
  );
}

function MaybeScroll({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <ScrollHint>{children}</ScrollHint> : children;
}

/** Nobody on the team yet: what adding someone means, and the button. */
function TeamStart({ ready, onAdd }: { ready: boolean; onAdd: () => void }) {
  return (
    <StartPage
      picture="team"
      page={W.title}
      title={W.start.title}
      body={W.start.body}
      steps={W.start.steps}
      icons={START_ICONS}
      action={
        ready ? (
          <>
            <Button className="h-11 gap-2 font-bold" onClick={onAdd}>
              <UserPlusIcon aria-hidden="true" />
              {W.add}
            </Button>
            <Button
              variant="outline"
              className="h-11 font-bold"
              nativeButton={false}
              render={<Link to="/team/jobs" />}
            >
              {W.start.jobs}
            </Button>
          </>
        ) : (
          <PinsOff />
        )
      }
    />
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2.5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-18 rounded-2xl" />
        ))}
      </div>
      <div className="divide-y rounded-2xl border bg-card px-3.5 shadow-xs">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3.5 py-3">
            <Skeleton className="size-16 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
