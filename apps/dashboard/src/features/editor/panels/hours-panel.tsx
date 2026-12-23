import * as React from 'react';
import { ChevronRightIcon, CoffeeIcon, XIcon } from 'lucide-react';
import {
  addBreak,
  closedTodayReason,
  dayTimes,
  editorWords,
  errorWords,
  formatClock,
  hoursProblems,
  manilaDate,
  openState,
  openStateText,
  setDays,
  settingsWords,
  weekdayName,
  weekdayOf,
  type DayTimes,
  type HoursSettings,
  type PublicShop,
  type Weekday,
} from '@smartapp/core';
import { errorCodeOf, useNow, useOwnerSettings, useSaveHours } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { Switch } from '@smartapp/ui/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { TimeField } from '@/app/hours/time-field';
import { WEEK, dayName, timesText, weekday } from '@/app/hours/week';
import { useOnlineStatus } from '@/app/use-online-status';
import { PanelBody, PanelHeading } from './panel-body.js';
import { MoreLink, PanelSaveButton, PanelWaiting, usePanelSave } from './panel-save.js';
import type { LiveHost, PanelProps } from '../panel-types.js';
import { useLiveEdit } from './use-live-edit.js';

const W = editorWords.hours;
const H = settingsWords.hours;
const MAX_TIMES = 4;

/** The opening hours, changed here and live on Save (T208). Holidays and other days off stay in Settings. */
export function HoursPanel({ shop, phone, live }: PanelProps) {
  const settings = useOwnerSettings();
  if (!settings.data)
    return <PanelWaiting failed={settings.isError} onRetry={() => void settings.refetch()} />;
  return <HoursFields saved={settings.data.hours} shop={shop} phone={phone} live={live} />;
}

function HoursFields({
  saved,
  shop,
  phone,
  live,
}: {
  saved: HoursSettings;
  shop: PublicShop | undefined;
  phone: boolean;
  live: LiveHost;
}) {
  const [opened] = React.useState(() => new Date().toISOString());
  const now = useNow() ?? opened;
  const today = manilaDate(now);
  const todayDay = weekday(weekdayOf(today));
  const saveHours = useSaveHours();
  const panel = usePanelSave('hours');
  const setRef = React.useRef<HTMLElement>(null);
  // Null while nothing is changed, so the panel follows what is saved.
  const [changed, setChanged] = React.useState<HoursSettings['hours'] | null>(null);
  const hours = changed ?? saved.hours;
  const dirty = changed !== null && !sameWeek(changed, saved.hours);

  // A closed day starts from the hours of an open one, so opening it is one tap.
  const timesFor = (day: Weekday): DayTimes[] => {
    const own = dayTimes(hours, day);
    if (own.length > 0) return own;
    const like = WEEK.find((d) => hours.some((h) => h.day === d));
    return like === undefined ? [{ open: '09:00', close: '18:00' }] : dayTimes(hours, like);
  };
  const [picked, setPicked] = React.useState<{ days: Weekday[]; times: DayTimes[] }>(() => ({
    days: [todayDay],
    times: timesFor(todayDay),
  }));
  const { days, times } = picked;

  const write = (next: DayTimes[]) => {
    setPicked((p) => ({ ...p, times: next }));
    if (days.length > 0) setChanged(setDays(hours, days, next));
  };
  const update = (index: number, patch: Partial<DayTimes>) =>
    write(times.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  const only = (day: Weekday) => {
    setPicked({ days: [day], times: timesFor(day) });
    setRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const openDay = (day: Weekday, open: boolean) => {
    const next = open ? timesFor(day) : [];
    setChanged(setDays(hours, [day], next));
    if (open && days.length === 1 && days[0] === day) setPicked({ days, times: next });
  };

  const problems = hoursProblems(hours);
  const mine = hoursProblems(times.map((t) => ({ day: 0, ...t })));
  // A day picked after the times were set keeps its own hours until the owner says so.
  const differ = days.some((day) => timesText(dayTimes(hours, day)) !== timesText(times));
  const withBreak = times.length < MAX_TIMES ? addBreak(times) : null;

  const save = async () => {
    if (problems.size > 0) return false;
    const next = { hours, closures: saved.closures };
    const ok = await panel.save(() => saveHours.mutateAsync(next));
    if (ok) {
      live.saved(next);
      setChanged(null);
    }
    return ok;
  };
  useLiveEdit(live, { part: 'hours', dirty, live: problems.size > 0 ? null : { hours }, save });

  return (
    <PanelBody
      footer={
        <>
          {phone ? (
            <Button
              variant="outline"
              className="h-12 flex-1 rounded-xl px-2 font-semibold"
              disabled={days.length === 0}
              onClick={() => setChanged(setDays(hours, days, []))}
            >
              {W.closeDays}
            </Button>
          ) : (
            <MoreLink to="/settings/hours">{W.settings}</MoreLink>
          )}
          <PanelSaveButton
            status={panel.status}
            disabled={!dirty || problems.size > 0}
            wide={phone}
            onSave={() => void save()}
          >
            {W.save}
          </PanelSaveButton>
        </>
      }
    >
      <TodayBox saved={saved} shop={shop} now={now} live={live} />

      <section ref={setRef} className="flex scroll-mt-4 flex-col gap-4">
        <PanelHeading note={W.setHelp}>{W.set}</PanelHeading>
        <ToggleGroup
          multiple
          value={days.map(String)}
          onValueChange={(value) => {
            const day = WEEK.find((d) => days.includes(d) !== value.includes(String(d)));
            if (day === undefined) return;
            if (days.length === 0) setPicked({ days: [day], times: timesFor(day) });
            else {
              const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
              setPicked({ days: WEEK.filter((d) => next.includes(d)), times });
            }
          }}
          aria-label={H.whichDays}
          className="grid w-full grid-cols-7 gap-1.5"
        >
          {WEEK.map((day) => (
            <ToggleGroupItem
              key={day}
              value={String(day)}
              aria-label={dayName(day)}
              className="h-11 min-w-0 rounded-xl border border-border bg-card px-0 text-sm font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {weekdayName(day)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {times.map((t, index) => {
          const problem = mine.get(index);
          return (
            <div key={index} className="flex flex-col gap-2">
              {index > 0 ? (
                <Button
                  variant="ghost"
                  className="h-11 self-start px-2 font-semibold text-muted-foreground md:h-9"
                  onClick={() => {
                    // Taking a break out joins the hours on both sides of it.
                    const before = times[index - 1];
                    if (!before) return;
                    write([
                      ...times.slice(0, index - 1),
                      { open: before.open, close: t.close },
                      ...times.slice(index + 1),
                    ]);
                  }}
                >
                  <XIcon aria-hidden />
                  {H.removeBreak}
                </Button>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <TimeBox
                  label={index > 0 ? H.opensAgain : H.opens}
                  value={t.open}
                  invalid={problem !== undefined}
                  onChange={(open) => update(index, { open })}
                />
                <TimeBox
                  label={H.closes}
                  value={t.close}
                  isClose
                  invalid={problem !== undefined}
                  onChange={(close) => update(index, { close })}
                />
              </div>
              {problem ? (
                <p role="alert" className="text-sm font-medium text-destructive-text">
                  {H.problems[problem]}
                </p>
              ) : null}
            </div>
          );
        })}
        {differ ? (
          <Button
            variant="outline"
            className="h-11 rounded-xl font-semibold"
            disabled={mine.size > 0}
            onClick={() => setChanged(setDays(hours, days, times))}
          >
            <span className="truncate">
              {days.length === WEEK.length
                ? H.setEveryDay
                : H.setFor(days.map((d) => weekdayName(d)).join(', '))}
            </span>
          </Button>
        ) : null}
        {withBreak ? (
          <Button
            variant="ghost"
            className="-my-2 h-11 self-start px-1 font-semibold text-primary hover:text-primary"
            disabled={days.length === 0}
            onClick={() => write(withBreak)}
          >
            <CoffeeIcon aria-hidden />
            {H.addBreak}
          </Button>
        ) : null}
      </section>

      <ul className="flex flex-col gap-0.5 border-t pt-3" aria-label={H.card}>
        {WEEK.map((day) => {
          const own = dayTimes(hours, day);
          const name = dayName(day);
          const text = timesText(own);
          const problem = hours
            .map((h, i) => (h.day === day ? problems.get(i) : undefined))
            .find((p) => p !== undefined);
          return (
            <li
              key={day}
              className={cn('-mx-2 rounded-xl px-2', days.includes(day) && 'bg-primary-soft')}
            >
              <div className="flex min-h-12 items-center gap-3">
                <Switch
                  checked={own.length > 0}
                  aria-label={W.dayOpen(name)}
                  onCheckedChange={(open) => openDay(day, open)}
                />
                <button
                  type="button"
                  aria-label={W.pickDay(name, text)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => only(day)}
                >
                  <span className={cn('shrink-0', day === todayDay ? 'font-bold' : 'font-medium')}>
                    {name}
                  </span>
                  {day === todayDay ? (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold text-primary',
                        days.includes(day) ? 'bg-card' : 'bg-primary-soft',
                      )}
                    >
                      {H.today}
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      'min-w-0 flex-1 text-right font-medium tabular-nums',
                      own.length === 0 && 'text-muted-foreground',
                    )}
                  >
                    {text}
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </div>
              {problem ? (
                <p role="alert" className="pb-2 text-sm font-medium text-destructive-text">
                  {H.problems[problem]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{H.lateHint}</p>
      {phone ? <MoreLink to="/settings/hours">{W.settings}</MoreLink> : null}
    </PanelBody>
  );
}

const sameWeek = (a: HoursSettings['hours'], b: HoursSettings['hours']) =>
  WEEK.every((day) => timesText(dayTimes(a, day)) === timesText(dayTimes(b, day)));

function TimeBox({
  label,
  ...field
}: {
  label: string;
  value: string;
  isClose?: boolean;
  invalid: boolean;
  onChange: (clock: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {/* The time field reads the label out itself. */}
      <span aria-hidden className="text-sm font-medium">
        {label}
      </span>
      <TimeField label={label} wide {...field} />
    </div>
  );
}

/** One tap for "we're closed today", live at once and with Undo; tomorrow is normal again by itself. */
function TodayBox({
  saved,
  shop,
  now,
  live,
}: {
  saved: HoursSettings;
  shop: PublicShop | undefined;
  now: string;
  live: LiveHost;
}) {
  const saveHours = useSaveHours();
  const online = useOnlineStatus();
  const today = manilaDate(now);
  const closed = saved.closures.some((c) => c.date === today);
  const opensToday = dayTimes(saved.hours, weekday(weekdayOf(today))).length > 0;
  if (!shop) return null;
  const sf = { ...shop.storefront, ...saved };
  const state = openState(sf, now);
  const title =
    closed && !state.paused
      ? W.closedNow
      : state.state === 'open' && state.closesAt
        ? W.openNow(formatClock(state.closesAt))
        : openStateText(state, now, closedTodayReason(sf, now));

  const put = async (closures: HoursSettings['closures'], done: string, undo: boolean) => {
    try {
      const next = { hours: saved.hours, closures };
      await saveHours.mutateAsync(next);
      live.saved({ closures });
      notify({
        title: done,
        tone: 'success',
        ...(undo
          ? {
              action: {
                label: W.undo,
                onClick: () =>
                  void put(saved.closures, closed ? W.closedToast : W.openedToast, false),
              },
            }
          : {}),
      });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/70 px-3.5 py-2.5">
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-sm font-bold">{title}</p>
        {opensToday || closed ? (
          <p className="text-sm text-muted-foreground">{W.closeSub}</p>
        ) : null}
      </div>
      {opensToday || closed ? (
        <Button
          variant="outline"
          className="h-11 shrink-0 rounded-xl bg-card px-3.5 font-semibold md:h-10"
          disabled={!online || saveHours.isPending}
          onClick={() =>
            void (closed
              ? put(
                  saved.closures.filter((c) => c.date !== today),
                  W.openedToast,
                  true,
                )
              : put(
                  [...saved.closures, { date: today, reason: null }].sort((a, b) =>
                    a.date.localeCompare(b.date),
                  ),
                  W.closedToast,
                  true,
                ))
          }
        >
          {saveHours.isPending ? <Spinner /> : null}
          {closed ? W.open : W.close}
        </Button>
      ) : null}
    </div>
  );
}
