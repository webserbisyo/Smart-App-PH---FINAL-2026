import { Link } from '@tanstack/react-router';
import { ArrowRightIcon, CheckIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@smartapp/ui/components/button';
import { Switch } from '@smartapp/ui/components/switch';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { PRO_FEATURES, type ProFeature } from '@/app/pro/features';
import { usePro } from '@/app/pro/store';
import { SettingsPage } from '../settings-ui.js';

/**
 * Settings › Pro features: the one place that lists what Pro adds. A part that is off is nowhere else in the
 * dashboard, so an owner turns on one thing at a time.
 */
export function ProFeaturesScreen() {
  const off = usePro((s) => s.off);
  const switchOn = usePro((s) => s.switchOn);
  const on = PRO_FEATURES.length - off.length;
  return (
    <SettingsPage id="pro" aside={<StarterCard />}>
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4 shadow-xs md:p-5">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground"
        >
          <SparklesIcon className="size-7" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-xl font-extrabold">
            {on} of {PRO_FEATURES.length} on
          </h2>
          <p className="text-sm text-muted-foreground">
            Turn on only what you need. What is off stays out of your menu.
          </p>
        </div>
      </section>
      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-1 2xl:grid-cols-2">
        {PRO_FEATURES.map((f, i) => (
          <li key={f.id} className={staggerIn(i)}>
            <FeatureCard
              feature={f}
              on={!off.includes(f.id)}
              onSwitch={(next) => switchOn(f.id, next)}
            />
          </li>
        ))}
      </ul>
    </SettingsPage>
  );
}

function FeatureCard({
  feature,
  on,
  onSwitch,
}: {
  feature: ProFeature;
  on: boolean;
  onSwitch: (on: boolean) => void;
}) {
  return (
    <section
      aria-label={feature.name}
      className={cn(
        'flex h-full flex-col gap-3 rounded-2xl border p-4 transition-colors duration-base',
        on ? 'bg-card shadow-xs' : 'border-dashed bg-muted/40',
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-12 shrink-0 items-center justify-center rounded-xl',
            on ? feature.tone : 'bg-muted text-muted-foreground',
          )}
        >
          <feature.icon className="size-6" />
        </span>
        <h3 className="min-w-0 flex-1 text-base leading-snug font-bold">{feature.name}</h3>
        <Switch checked={on} onCheckedChange={onSwitch} aria-label={feature.name} />
      </div>
      <p className="text-sm text-muted-foreground">{feature.line}</p>
      <div className="mt-auto flex min-h-11 items-center justify-between gap-2 border-t pt-2">
        <span className="text-sm text-muted-foreground">{on ? feature.where : 'Hidden'}</span>
        {on ? (
          <Button
            nativeButton={false}
            variant="ghost"
            className="h-11 gap-1.5 font-bold text-primary md:h-10"
            render={<Link to={feature.to} />}
          >
            Open
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </section>
  );
}

const KEPT = ['Your app', 'Orders and New order', 'Messages', 'Menu', 'Members and stamps', 'News'];

/** What does not change: the first question an owner asks before turning Pro on. */
function StarterCard() {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs">
      <h2 className="text-base font-bold">What stays the same</h2>
      <ul className="flex flex-col gap-2.5">
        {KEPT.map((k) => (
          <li key={k} className="flex items-center gap-2.5 text-sm font-medium">
            <span
              aria-hidden="true"
              className="flex size-6 items-center justify-center rounded-full bg-success-soft text-success-text"
            >
              <CheckIcon className="size-3.5" strokeWidth={3} />
            </span>
            {k}
          </li>
        ))}
      </ul>
      <p className="border-t pt-3 text-sm text-muted-foreground">
        Everything you use today stays where it is. Go back to Starter anytime and your records are
        kept.
      </p>
    </section>
  );
}
