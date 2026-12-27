import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  CheckCheckIcon,
  ChevronRightIcon,
  EyeIcon,
  HandIcon,
  IdCardIcon,
  PlusIcon,
  QrCodeIcon,
  RadioIcon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react';
import { startWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty } from '@/app/page-state';
import { AskCard } from '@/app/pro/ask-card';
import { DrawerRow } from '@/app/pro/drawer-row';
import { LogRow } from '@/app/pro/log-look';
import { STAFF_MAX, type StaffPerson } from '@/app/pro/people';
import { RoleTag, StaffFace } from '@/app/pro/staff-face';
import { usePro } from '@/app/pro/store';
import { Tiles, type Tile } from '@/app/pro/tiles';
import { useMe, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { StartPage } from '@/app/start-page';
import { useShop } from '@/app/shop';
import { useMediaQuery } from '@/app/use-media-query';
import { AddPerson } from '../add-person.js';
import { PersonDock } from '../person-dock.js';
import { useSetTeamSearch, useTeamSearch, type TeamShow } from '../search.js';
import { ShiftBar } from '../shift-bar.js';
import { useTeamTabs } from '../tabs.js';

/**
 * Team (the same shape as Members): who is on now, everyone, what waits for a yes and what to look at. The
 * picked person stays open beside the list on a wide laptop.
 */
export function TeamPeopleScreen() {
  const shop = useShop();
  const tabs = useTeamTabs();
  const me = useMe();
  const people = usePeople();
  const now = useNow(30_000);
  const wide = useMediaQuery('(min-width: 1280px)');
  const search = useTeamSearch();
  const setSearch = useSetTeamSearch();
  const asks = usePro((s) => s.asks).filter((a) => a.state === 'waiting');
  const all = usePro((s) => s.log);
  const log = all.filter((l) => l.look);
  const drawers = usePro((s) => s.drawers).filter((d) => !d.looked);
  const [adding, setAdding] = React.useState(false);

  const staff = people.filter((p) => p.role !== 'owner');
  const on = staff.filter((p) => p.shift?.on);
  const show = search.show ?? 'all';
  const rows = show === 'on' ? on : staff;
  const listed = show === 'all' || show === 'on';
  const open = staff.find((p) => p.id === search.person) ?? (wide ? rows[0] : undefined);
  const [last, setLast] = React.useState(open);
  if (open && open !== last) setLast(open);
  const free = STAFF_MAX - staff.length;
  const mayAdd = me.role === 'owner' && free > 0;
  const nowHour = now.getHours() + now.getMinutes() / 60;

  const tiles: Tile<TeamShow>[] = [
    {
      id: 'all',
      icon: UsersIcon,
      tone: 'bg-primary text-primary-foreground',
      label: 'Everyone',
      value: `${staff.length} of ${STAFF_MAX}`,
    },
    {
      id: 'on',
      icon: RadioIcon,
      tone: 'bg-success-soft text-success-text',
      label: 'On now',
      value: String(on.length),
    },
    {
      id: 'waiting',
      icon: HandIcon,
      tone: 'bg-warning-soft text-warning-text',
      label: 'Your yes',
      value: String(asks.length),
    },
    {
      id: 'look',
      icon: EyeIcon,
      tone: 'bg-muted text-muted-foreground',
      label: 'To look at',
      value: String(log.length + drawers.length),
    },
  ];

  const row = (p: StaffPerson, i: number) => (
    <li key={p.id} className={staggerIn(i)}>
      <button
        type="button"
        aria-current={wide && open?.id === p.id ? 'true' : undefined}
        onClick={() => setSearch({ person: p.id })}
        className="flex w-full items-center gap-3.5 px-3.5 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-current:bg-primary-soft"
      >
        <StaffFace person={p} size="lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-base font-bold">{p.name}</span>
          <RoleTag person={p} kind={shop.kind} />
          {p.shift?.on ? (
            <span className="flex items-center gap-1.5 text-xs">
              <span aria-hidden="true" className="size-2 rounded-full bg-success" />
              <span className="shrink-0 font-semibold text-success-text">On now</span>
              <span className="truncate text-muted-foreground">· {p.where}</span>
            </span>
          ) : (
            <span className="truncate text-xs text-muted-foreground">{p.where}</span>
          )}
        </span>
        {p.shift ? (
          <ShiftBar
            {...p.shift}
            nowHour={nowHour}
            className="hidden w-52 shrink-0 md:flex 2xl:w-72"
          />
        ) : null}
        <span className="flex w-16 shrink-0 flex-col items-end">
          {p.shift?.on ? (
            <>
              <span className="text-lg leading-tight font-extrabold tabular-nums">{p.orders}</span>
              <span className="text-xs text-muted-foreground">
                {p.role === 'kitchen' ? 'made' : 'orders'}
              </span>
            </>
          ) : null}
        </span>
        {wide ? null : (
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        )}
      </button>
    </li>
  );

  let body: React.ReactNode;
  if (listed) {
    body = (
      <>
        <ul className="divide-y">{rows.map(row)}</ul>
        {show === 'all' && mayAdd ? (
          <div className="border-t p-3.5">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex w-full items-center gap-3.5 rounded-2xl border-2 border-dashed p-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className="flex size-14 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
              >
                <PlusIcon className="size-6" />
              </span>
              <span className="flex flex-col">
                <span className="text-base font-bold">Add a person</span>
                <span className="text-sm text-muted-foreground">
                  {free} {free === 1 ? 'login' : 'logins'} left in Pro
                </span>
              </span>
            </button>
          </div>
        ) : null}
      </>
    );
  } else if (show === 'waiting') {
    body =
      asks.length === 0 ? (
        <PageEmpty
          icon={<CheckCheckIcon />}
          title="Nobody is waiting"
          description="When someone wants to give money back or a big discount, it shows here and on your phone."
        />
      ) : (
        <ul className="grid gap-3 p-3.5 lg:grid-cols-2">
          {asks.map((a) => (
            <li key={a.id} className="rounded-2xl border p-3.5">
              <AskCard ask={a} now={now.getTime()} />
            </li>
          ))}
        </ul>
      );
  } else {
    body =
      log.length + drawers.length === 0 ? (
        <PageEmpty
          icon={<CheckCheckIcon />}
          title="All clear"
          description="No short drawers and nothing unusual."
        />
      ) : (
        <ul className="divide-y">
          {drawers.map((d) => (
            <DrawerRow key={d.id} drawer={d} people={people} />
          ))}
          {log.map((l) => (
            <li key={l.id} className="px-3.5">
              <ul>
                <LogRow line={l} people={people} now={now.getTime()} />
              </ul>
            </li>
          ))}
        </ul>
      );
  }

  return (
    <div className={cn('flex flex-col', wide ? 'h-pane' : 'min-h-full pb-24 md:pb-8')}>
      <PageHead
        title="Team"
        tabs={tabs}
        actions={
          mayAdd && staff.length > 0 ? (
            <Button
              className="h-11 gap-2 font-bold max-md:hidden md:h-10"
              onClick={() => setAdding(true)}
            >
              <UserPlusIcon aria-hidden="true" />
              Add a person
            </Button>
          ) : undefined
        }
      />
      <main className={cn('flex flex-1 gap-4 px-4 pt-3 md:px-6', wide && 'min-h-0 pb-4')}>
        {staff.length === 0 ? (
          <TeamStart onAdd={() => setAdding(true)} />
        ) : (
          <>
            <div className={cn('flex min-w-0 flex-1 flex-col gap-3', wide && 'min-h-0')}>
              <Tiles
                tiles={tiles}
                value={show}
                onChange={(id) =>
                  setSearch({ show: id === 'all' ? undefined : id, person: undefined })
                }
                label="Show"
              />
              <section
                aria-label="Team"
                className={cn(
                  'overflow-hidden rounded-2xl border bg-card shadow-xs',
                  wide && !listed && 'flex min-h-0 flex-1 flex-col',
                )}
              >
                {wide && !listed ? <ScrollHint>{body}</ScrollHint> : body}
              </section>
              {listed ? (
                <section
                  aria-labelledby="just-now"
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-card shadow-xs',
                    wide && 'flex min-h-36 flex-1 flex-col',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 px-3.5 pt-3">
                    <h2 id="just-now" className="text-base font-bold">
                      Just now
                    </h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="-my-1.5 -mr-2 h-11 gap-1 font-bold text-primary md:h-8"
                      nativeButton={false}
                      render={<Link to="/team/activity" preload="intent" />}
                    >
                      All activity
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                  </div>
                  <ScrollHint className="px-3.5">
                    <ul className="divide-y">
                      {all.slice(0, 6).map((l) => (
                        <LogRow
                          key={l.id}
                          line={{ ...l, look: false }}
                          people={people}
                          now={now.getTime()}
                        />
                      ))}
                    </ul>
                  </ScrollHint>
                </section>
              ) : null}
            </div>
            {wide ? (
              <aside
                aria-label="The picked person"
                className="flex w-96 shrink-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs 2xl:w-104"
              >
                {open ? (
                  <PersonDock key={open.id} person={open} people={people} now={now.getTime()} />
                ) : null}
              </aside>
            ) : null}
          </>
        )}
      </main>
      {wide ? null : (
        <ResponsiveSheet
          open={open !== undefined}
          onOpenChange={(o) => (o ? undefined : setSearch({ person: undefined }))}
          title={last?.name ?? 'Person'}
        >
          {last ? (
            <PersonDock
              key={last.id}
              person={last}
              people={people}
              now={now.getTime()}
              onClose={() => setSearch({ person: undefined })}
            />
          ) : null}
        </ResponsiveSheet>
      )}
      <AddPerson
        open={adding}
        onOpenChange={setAdding}
        kind={shop.kind}
        onAdded={(id) => (wide ? setSearch({ person: id }) : undefined)}
      />
    </div>
  );
}

const START_ICONS = [IdCardIcon, QrCodeIcon, EyeIcon] as const;

/** Nobody on the team yet: what adding someone means, and the button. */
function TeamStart({ onAdd }: { onAdd: () => void }) {
  const W = startWords.team;
  return (
    <StartPage
      picture="team"
      page="Team"
      title={W.title}
      body={W.body}
      steps={W.steps}
      icons={START_ICONS}
      action={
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
            {W.jobs}
          </Button>
        </>
      }
    />
  );
}
