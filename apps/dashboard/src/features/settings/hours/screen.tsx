import * as React from 'react';
import {
  closedTodayReason,
  dayTimes,
  hoursProblems,
  manilaDate,
  openState,
  openStateText,
  setDays,
  settingsWords,
  weekdayOf,
  type DayTimes,
  type HoursSettings,
  type OwnerSettings,
  type Weekday,
} from '@smartapp/core';
import { useNow, useSaveHours, useStorefront } from '@smartapp/data';
import { Card } from '@smartapp/ui/components/card';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { EyeIcon } from 'lucide-react';
import { useShop } from '@/app/shop';
import { useMediaQuery } from '@/app/use-media-query';
import { CardHead } from '../settings-row.js';
import { SaveBar, SettingsPage, WithSettings, useDraft, useSectionSave } from '../settings-ui.js';
import { DaysOffCard } from './days-off.js';
import { HoursEditor } from './editor.js';
import { WEEK, weekday } from '@/app/hours/week';
import { WeekCard } from './week-card.js';

const W = settingsWords.hours;

export function HoursSettingsScreen() {
  return <WithSettings>{(settings) => <HoursForm settings={settings} />}</WithSettings>;
}

/** What the panel holds: the days picked and the hours they get. */
interface Picked {
  days: Weekday[];
  times: DayTimes[];
  // These hours are already in the week: the next day tapped starts over.
  set: boolean;
}

/**
 * Settings › Hours (T204): the week at a glance with a bar per day, one panel that sets as many days as are
 * picked, and days off with the next holidays in one tap. The panel stands beside the week on a wide laptop
 * and opens over it anywhere smaller. Everything waits for Save.
 */
function HoursForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  const { draft, setDraft, dirty, reset } = useDraft<HoursSettings>(settings.hours);
  const saveHours = useSaveHours();
  const section = useSectionSave(settingsWords.sectionTitles.hours);
  const [opened] = React.useState(() => new Date().toISOString());
  const now = useNow() ?? opened;
  const today = manilaDate(now);
  const todayDay = weekday(weekdayOf(today));
  const phone = useFormFactor() === 'phone';
  const beside = useMediaQuery('(min-width: 1280px)');
  const [sheet, setSheet] = React.useState(false);
  const { hours } = draft;

  // A closed day starts from the hours of an open one, so opening it is one tap.
  const timesFor = (day: Weekday): DayTimes[] => {
    const own = dayTimes(hours, day);
    if (own.length > 0) return own;
    const like = WEEK.find((d) => hours.some((h) => h.day === d));
    return like === undefined ? [{ open: '09:00', close: '18:00' }] : dayTimes(hours, like);
  };
  const [picked, setPicked] = React.useState<Picked>(() => ({
    days: [todayDay],
    times: timesFor(todayDay),
    set: false,
  }));

  const pick = (day: Weekday) =>
    setPicked((p) => {
      if (p.set || p.days.length === 0) return { days: [day], times: timesFor(day), set: false };
      const days = p.days.includes(day) ? p.days.filter((d) => d !== day) : [...p.days, day];
      return { ...p, days: WEEK.filter((d) => days.includes(d)) };
    });

  const write = (times: DayTimes[]) => {
    setDraft((d) => ({ ...d, hours: setDays(d.hours, picked.days, times) }));
    setPicked((p) => ({ ...p, set: true }));
    setSheet(false);
  };

  const editor = {
    days: picked.days,
    times: picked.times,
    onDays: (days: Weekday[]) => setPicked((p) => ({ ...p, days, set: false })),
    onPick: pick,
    onTimes: (times: DayTimes[]) => setPicked((p) => ({ ...p, times, set: false })),
    onSet: () => write(picked.times),
    onClose: () => write([]),
  };

  const problems = hoursProblems(hours);
  const status = <OpenNow slug={shop.slug} hours={draft} now={now} phone={phone} />;

  return (
    <SettingsPage
      id="hours"
      aside={
        beside ? (
          <>
            <Card className="gap-0 overflow-hidden py-0">
              <CardHead title={W.change} className="px-4 pt-4 pb-3" />
              <HoursEditor {...editor} look="card" />
            </Card>
            {status}
          </>
        ) : phone ? null : (
          status
        )
      }
    >
      {phone ? status : null}
      <WeekCard
        hours={hours}
        problems={problems}
        today={todayDay}
        picked={beside ? picked.days : []}
        phone={phone}
        onDay={(day) => {
          if (beside) {
            pick(day);
            return;
          }
          setPicked({ days: [day], times: timesFor(day), set: false });
          setSheet(true);
        }}
        onOpenDay={(day, open) =>
          setDraft((d) => ({ ...d, hours: setDays(d.hours, [day], open ? timesFor(day) : []) }))
        }
        onMany={
          beside
            ? undefined
            : () => {
                setPicked((p) => ({ days: [], times: p.times, set: false }));
                setSheet(true);
              }
        }
      />
      <DaysOffCard
        slug={shop.slug}
        hours={hours}
        closures={draft.closures}
        saved={settings.hours.closures}
        today={today}
        phone={phone}
        onChange={(closures) => setDraft((d) => ({ ...d, closures }))}
      />
      {beside ? null : (
        <ResponsiveDialog open={sheet} onOpenChange={setSheet} title={W.change} scroll>
          <HoursEditor {...editor} look="sheet" />
        </ResponsiveDialog>
      )}
      <SaveBar
        dirty={dirty}
        valid={problems.size === 0}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
        }}
        onSave={() => void section.save(() => saveHours.mutateAsync(draft))}
      />
    </SettingsPage>
  );
}

/** What customers read right now, from the hours on this page and Busy or Pause from Orders. */
function OpenNow({
  slug,
  hours,
  now,
  phone,
}: {
  slug: string;
  hours: HoursSettings;
  now: string;
  phone: boolean;
}) {
  const sf = useStorefront(slug).data?.storefront;
  if (!sf) return null;
  const shop = { ...sf, ...hours };
  const state = openState(shop, now);
  const dot =
    state.paused || state.state === 'closed'
      ? 'bg-muted-foreground'
      : state.state === 'busy'
        ? 'bg-warning'
        : 'bg-success';
  return (
    <Card className="gap-2 p-4">
      {phone ? null : (
        <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <EyeIcon className="size-4" aria-hidden="true" />
          {settingsWords.customersSee}
        </p>
      )}
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', dot)} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-bold text-foreground" aria-live="polite">
            {openStateText(state, now, closedTodayReason(shop, now))}
          </p>
          <p className="text-sm text-muted-foreground">{phone ? W.seeLinePhone : W.seeLine}</p>
        </div>
      </div>
    </Card>
  );
}
