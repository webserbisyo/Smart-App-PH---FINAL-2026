import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  GemIcon,
  HourglassIcon,
  MessageCircleIcon,
  NewspaperIcon,
  ReceiptTextIcon,
  RocketIcon,
  ShoppingBagIcon,
  SparklesIcon,
  StampIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, planTimeLeft, type Plan } from '@smartapp/core';
import { usePlan } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { PageError } from '@/app/page-state';
import {
  featurePicture,
  PRO_FEATURES,
  PRO_GROUPS,
  type ProFeature,
  type ProFeatureId,
} from '@/app/pro/features';
import { openPlan } from '@/app/pro/fresh';
import { usePro } from '@/app/pro/store';
import { PRO_ON, usePeople } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { useMediaQuery } from '@/app/use-media-query';
import { dayLabel } from '../status.js';
import { SettingsSkeleton } from '../settings-ui.js';
import { BackToStarter } from './back-to-starter.js';
import { MoveToPro, PRO_PRICE, useMoveBill } from './move-to-pro.js';

/**
 * Settings › Starter and Pro: both plans on one page, the same in both. Pro's parts stand in four groups, each
 * with its real page as the picture. On Starter the one button moves up; on Pro each part opens its page.
 */
export function PlansScreen() {
  const plan = usePlan();
  if (plan.isPending) return <SettingsSkeleton />;
  if (plan.isError || !plan.data)
    return (
      <PageError
        title="We can't open your plan"
        message="Check your internet, then try again."
        retryLabel="Try again"
        onRetry={() => void plan.refetch()}
      />
    );
  return <PlansView plan={plan.data} />;
}

function PlansView({ plan }: { plan: Plan }) {
  const laptop = useFormFactor() === 'desktop';
  const wide = useMediaQuery('(min-width: 1440px)') && laptop;
  const moving = usePro((s) => s.moving);
  const [picked, setPicked] = React.useState<ProFeatureId | null>(null);
  const [paying, setPaying] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const shown = PRO_FEATURES.find((f) => f.id === (picked ?? 'team'));
  const up = () => {
    setPicked(null);
    setPaying(true);
  };

  const main = (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <PlanTile plan={plan} pro={false} />
        <PlanTile plan={plan} pro onMove={up} />
      </div>
      {moving === 'up' ? <MovingUp /> : null}
      {moving === 'down' ? <MovingDown plan={plan} /> : null}
      {PRO_GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`group-${g.id}`} className="flex flex-col gap-2">
          <h2 id={`group-${g.id}`} className="text-base font-extrabold">
            {g.title}
          </h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {PRO_FEATURES.filter((f) => f.group === g.id).map((f) => (
              <li key={f.id}>
                <FeatureRow
                  feature={f}
                  on={wide && shown?.id === f.id}
                  onPick={() => setPicked(f.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <InBoth />
      {PRO_ON && moving !== 'down' ? (
        <Button
          variant="ghost"
          className="h-11 self-start px-2 font-semibold text-muted-foreground"
          onClick={() => setLeaving(true)}
        >
          Go back to Starter
        </Button>
      ) : null}
    </>
  );

  return (
    <>
      {wide ? (
        <div className="flex min-h-0 flex-1 gap-5 px-6 pb-5">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ScrollHint className="p-px">
              <div className="flex flex-col gap-5">{main}</div>
            </ScrollHint>
          </main>
          <aside
            aria-label="About this part"
            className="flex max-h-full w-5/12 max-w-md shrink-0 flex-col self-start overflow-hidden rounded-2xl border bg-card shadow-xs"
          >
            {shown ? <FeatureDetail key={shown.id} feature={shown} onMove={up} /> : null}
          </aside>
        </div>
      ) : (
        <div
          className={cn('flex min-h-full flex-col', PRO_ON ? 'pb-32 md:pb-24' : 'pb-52 md:pb-32')}
        >
          {laptop ? null : <PageHead title="Starter and Pro" />}
          <main className="flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pt-3 md:px-6">
            {main}
          </main>
          <ResponsiveSheet
            open={picked !== null}
            onOpenChange={(o) => (o ? undefined : setPicked(null))}
            title={shown?.name ?? 'Pro'}
          >
            {shown ? <FeatureDetail feature={shown} onMove={up} /> : null}
          </ResponsiveSheet>
        </div>
      )}
      <MoveToPro plan={plan} open={paying} onOpenChange={setPaying} />
      <BackToStarter plan={plan} open={leaving} onOpenChange={setLeaving} />
    </>
  );
}

/** One plan: its price, who it is for, and whether it is yours. */
function PlanTile({
  plan,
  pro,
  onMove,
}: {
  plan: Plan;
  pro: boolean;
  onMove?: (() => void) | undefined;
}) {
  const moving = usePro((s) => s.moving);
  const bill = useMoveBill(plan);
  const yours = pro === PRO_ON;
  const Icon = pro ? SparklesIcon : GemIcon;
  const until = plan.paidUntil ? dayLabel(plan.paidUntil) : null;
  return (
    <section
      aria-label={pro ? 'Pro' : 'Starter'}
      className={cn(
        'flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs',
        yours && 'border-primary',
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl',
            pro ? 'bg-primary text-primary-foreground' : 'bg-primary-soft text-primary',
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-lg leading-tight font-extrabold">{pro ? 'Pro' : 'Starter'}</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatPeso(pro ? PRO_PRICE : 39_900)} a month
          </p>
        </div>
      </div>
      <p className="text-sm">
        {pro
          ? 'For shops with a team. Everything in Starter, plus 8 tools to trust, count and grow.'
          : 'For one owner. Your own app, orders, messages and a stamp card.'}
      </p>
      {pro && !PRO_ON ? (
        moving === 'up' ? null : (
          <Button className="mt-auto h-12 gap-2 text-base font-bold" onClick={onMove}>
            Move to Pro
            <span className="font-semibold tabular-nums opacity-85">
              · {formatPeso(bill.today)} today
            </span>
          </Button>
        )
      ) : yours ? (
        <p className="mt-auto flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground tabular-nums">
          <Badge className="h-6.5 gap-1 bg-success-soft px-2.5 font-bold text-success-text">
            <CheckIcon aria-hidden="true" />
            Your plan
          </Badge>
          {until ? `Paid until ${until}` : null}
        </p>
      ) : null}
    </section>
  );
}

function FeatureRow({
  feature,
  on,
  onPick,
}: {
  feature: ProFeature;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        'flex h-full min-h-20 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-xs transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring',
        on && 'border-primary bg-primary-soft hover:bg-primary-soft',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', feature.tone)}
      >
        <feature.icon className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 text-sm font-bold">
          {feature.name}
          {PRO_ON ? null : (
            <span className="rounded-md bg-primary-soft px-1.5 text-xs font-bold text-primary">
              Pro
            </span>
          )}
        </span>
        <FeatureLine feature={feature} />
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** On Pro the line says where the shop stands ("4 of 5 people"); otherwise what the part is for. */
function FeatureLine({ feature }: { feature: ProFeature }) {
  const staff = usePeople().length - 1;
  const line =
    PRO_ON && feature.id === 'team'
      ? staff === 0
        ? 'Add your first person'
        : `${staff} of 5 people`
      : feature.line;
  return <span className="text-sm text-muted-foreground">{line}</span>;
}

/** One part up close: the real page, three lines on what it does, and the one button that fits the plan. */
function FeatureDetail({ feature, onMove }: { feature: ProFeature; onMove: () => void }) {
  const moving = usePro((s) => s.moving);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScrollHint className="p-4">
        <div className="flex flex-col gap-4">
          <div className={cn('overflow-hidden rounded-2xl p-4 pb-0', feature.tone)}>
            <img
              src={featurePicture(feature.id)}
              alt={`The ${feature.name} page`}
              width={880}
              height={800}
              className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 block h-auto w-full rounded-t-xl border border-b-0 shadow-md"
            />
          </div>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-xl',
                feature.tone,
              )}
            >
              <feature.icon className="size-5.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg leading-tight font-extrabold">{feature.name}</h3>
              <p className="text-sm text-muted-foreground">{feature.where}</p>
            </div>
          </div>
          <ul className="flex flex-col gap-3">
            {feature.points.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-sm font-medium">
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text"
                >
                  <CheckIcon className="size-3.5" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </ScrollHint>
      <div className="shrink-0 border-t p-4 max-md:pb-safe">
        {PRO_ON ? (
          <Button
            nativeButton={false}
            className="h-12 w-full gap-2 text-base font-bold"
            render={<Link to={feature.to} />}
          >
            {feature.open}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button
            className="h-12 w-full gap-2 text-base font-bold"
            disabled={moving === 'up'}
            onClick={onMove}
          >
            <SparklesIcon aria-hidden="true" />
            {moving === 'up' ? 'Opens when your payment is checked' : 'Move to Pro'}
          </Button>
        )}
      </div>
    </div>
  );
}

const BOTH: readonly { icon: LucideIcon; label: string }[] = [
  { icon: RocketIcon, label: 'Your own app' },
  { icon: ShoppingBagIcon, label: 'Walk-in, pickup, delivery' },
  { icon: ReceiptTextIcon, label: 'Orders and New order' },
  { icon: UtensilsIcon, label: 'Menu' },
  { icon: MessageCircleIcon, label: 'Messages' },
  { icon: StampIcon, label: 'Members and stamps' },
  { icon: NewspaperIcon, label: 'News' },
];

function InBoth() {
  return (
    <section aria-labelledby="in-both" className="flex flex-col gap-2">
      <h2 id="in-both" className="text-base font-extrabold">
        In both plans
      </h2>
      <ul className="flex flex-wrap gap-2">
        {BOTH.map((b) => (
          <li
            key={b.label}
            className="flex items-center gap-2 rounded-xl bg-muted/70 px-3 py-2 text-sm font-semibold"
          >
            <b.icon aria-hidden="true" className="size-4 text-muted-foreground" />
            {b.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** While we check the payment for Pro: Starter keeps working. */
function MovingUp() {
  return (
    <section
      role="status"
      className="flex items-center gap-3 rounded-2xl border border-warning/50 bg-warning-soft p-4 text-warning-text max-sm:flex-wrap"
    >
      <HourglassIcon aria-hidden="true" className="size-6 shrink-0" />
      <div className="min-w-0 flex-1 basis-3/4 text-sm sm:basis-0">
        <p className="text-base font-extrabold">We are checking your payment</p>
        <p>Usually the same day. Starter keeps working, and Pro opens by itself.</p>
      </div>
      {/* Only in the prototype: what happens once Smart App PH says yes. */}
      <Button
        variant="outline"
        className="h-11 border-dashed font-bold text-foreground max-sm:w-full"
        onClick={() => openPlan(true, '/?welcome=pro')}
      >
        Preview: it is approved
      </Button>
    </section>
  );
}

function MovingDown({ plan }: { plan: Plan }) {
  const setMoving = usePro((s) => s.setMoving);
  const until = planTimeLeft(plan, new Date().toISOString())?.until;
  return (
    <section
      role="status"
      className="flex items-center gap-3 rounded-2xl border border-warning/50 bg-warning-soft p-4 text-warning-text max-sm:flex-wrap"
    >
      <GemIcon aria-hidden="true" className="size-6 shrink-0" />
      <div className="min-w-0 flex-1 basis-3/4 text-sm sm:basis-0">
        <p className="text-base font-extrabold">
          Starter from {until ? dayLabel(until) : 'your next payment'}
        </p>
        <p>Pro stays open until then. Nothing is deleted.</p>
      </div>
      <Button
        variant="outline"
        className="h-11 font-bold text-foreground max-sm:w-full"
        onClick={() => setMoving('no')}
      >
        Keep Pro
      </Button>
    </section>
  );
}
