import * as React from 'react';
import { Navigate } from '@tanstack/react-router';
import { HourglassIcon, UndoDotIcon } from 'lucide-react';
import { errorWords, proWords, settingsWords, type Plan } from '@smartapp/core';
import { errorCodeOf, usePlan, useSetPlanNext } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { PageError } from '@/app/page-state';
import { PRO_FEATURES, PRO_GROUPS, type ProFeatureId } from '@/app/pro/features';
import { PageHead } from '@/app/shell/page-bar';
import { useSupport } from '@/app/support';
import { SupportLockedNotice } from '@/app/support-locked';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { dayLabel } from '../status.js';
import { SettingsSkeleton } from '../settings-ui.js';
import { BackToStarter } from './back-to-starter.js';
import { MoveToPro } from './move-to-pro.js';
import { FeatureDetail, FeatureRow, InBoth, PlanTile } from './parts.js';

const W = proWords;

/**
 * Settings › Starter and Pro (T225): both plans on one page. On Starter its one button moves up; on Pro each part
 * opens its page and the way back is at the end. A shop that can't move to Pro never sees this page.
 */
export function StarterAndProScreen() {
  const plan = usePlan();
  if (plan.isPending) return <SettingsSkeleton />;
  if (plan.isError || !plan.data)
    return (
      <PageError
        title={settingsWords.plan.errorTitle}
        message={errorWords(errorCodeOf(plan.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={() => void plan.refetch()}
      />
    );
  if (!plan.data.proOpen || !plan.data.prices) return <Navigate to="/settings/plan" replace />;
  return <PlansView plan={plan.data} prices={plan.data.prices} />;
}

function PlansView({ plan, prices }: { plan: Plan; prices: NonNullable<Plan['prices']> }) {
  const laptop = useFormFactor() === 'desktop';
  const wide = useMediaQuery('(min-width: 1440px)') && laptop;
  // The founder helping in the shop sees the page but never pays or changes the plan (T91).
  const helping = useSupport() !== null;
  const online = useOnlineStatus();
  const [picked, setPicked] = React.useState<ProFeatureId | null>(null);
  const [paying, setPaying] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const pro = plan.name !== 'starter';
  const shown = PRO_FEATURES.find((f) => f.id === picked) ?? (wide ? PRO_FEATURES[0] : undefined);
  const movingUp = plan.pending !== null && plan.pending.tier !== 'starter' && !pro;
  const up =
    plan.move && !helping
      ? () => {
          setPicked(null);
          setPaying(true);
        }
      : null;

  const main = (
    <>
      <SupportLockedNotice />
      <div className="grid gap-3 @md:grid-cols-2">
        <PlanTile plan={plan} tier="starter" price={prices.starter} />
        <PlanTile plan={plan} tier="pro" price={prices.pro} onMove={up} />
      </div>
      {movingUp ? <MovingUp /> : null}
      {plan.next ? <MovingDown plan={plan} next={plan.next} locked={helping || !online} /> : null}
      {PRO_GROUPS.map((group) => {
        const parts = PRO_FEATURES.filter((f) => f.group === group);
        if (parts.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`pro-${group}`} className="flex flex-col gap-2">
            <h2 id={`pro-${group}`} className="text-base font-extrabold">
              {W.groups[group]}
            </h2>
            <ul className="grid gap-2 @lg:grid-cols-2">
              {parts.map((f) => (
                <li key={f.id}>
                  <FeatureRow
                    feature={f}
                    pro={pro}
                    on={wide && shown?.id === f.id}
                    onPick={() => setPicked(f.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <InBoth />
      {pro && !plan.next && !plan.pending && !helping ? (
        <Button
          variant="ghost"
          className="h-11 self-start px-2 font-semibold text-muted-foreground"
          onClick={() => setLeaving(true)}
        >
          {W.goBack}
        </Button>
      ) : null}
    </>
  );
  const detail = shown ? (
    <FeatureDetail key={shown.id} feature={shown} pro={pro} waiting={movingUp} onMove={up} />
  ) : null;

  return (
    <>
      {wide ? (
        <div className="flex min-h-0 flex-1 gap-5 px-6 pb-5">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ScrollHint className="p-px">
              <div className="@container flex flex-col gap-5">{main}</div>
            </ScrollHint>
          </main>
          <aside
            aria-label={W.aboutAria}
            className="flex max-h-full w-5/12 max-w-md shrink-0 flex-col self-start overflow-hidden rounded-2xl border bg-card shadow-xs"
          >
            {detail}
          </aside>
        </div>
      ) : (
        <div className="flex min-h-full flex-col pb-32 md:pb-24">
          {laptop ? null : <PageHead title={W.title} />}
          <main className="@container flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pt-3 md:px-6">
            {main}
          </main>
          <ResponsiveSheet
            open={picked !== null}
            onOpenChange={(open) => (open ? undefined : setPicked(null))}
            title={shown?.name ?? W.title}
          >
            {detail}
          </ResponsiveSheet>
        </div>
      )}
      <MoveToPro plan={plan} open={paying} onOpenChange={setPaying} />
      <BackToStarter plan={plan} price={prices.starter} open={leaving} onOpenChange={setLeaving} />
    </>
  );
}

const BAR =
  'flex items-center gap-3 rounded-2xl border border-warning/50 bg-warning-soft p-4 text-warning-text max-sm:flex-wrap';

/** While we check the payment for Pro: Starter keeps working. */
function MovingUp() {
  return (
    <section role="status" className={BAR}>
      <HourglassIcon aria-hidden="true" className="size-6 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-base font-extrabold">{W.checking.title}</p>
        <p>{W.checking.line}</p>
      </div>
    </section>
  );
}

/** On the way back to Starter: from which day, and Keep Pro until Starter days are paid for. */
function MovingDown({
  plan,
  next,
  locked,
}: {
  plan: Plan;
  next: NonNullable<Plan['next']>;
  locked: boolean;
}) {
  const set = useSetPlanNext();
  const action = useAsyncAction();
  const paid = plan.pending !== null || (plan.paidUntil !== null && plan.paidUntil >= next.from);
  return (
    <section role="status" className={BAR}>
      <UndoDotIcon aria-hidden="true" className="size-6 shrink-0" />
      <div className="min-w-0 flex-1 basis-3/4 text-sm sm:basis-0">
        <p className="text-base font-extrabold tabular-nums">
          {W.leaving.title(dayLabel(next.from))}
        </p>
        <p>{paid ? W.leaving.paidLine : W.leaving.line}</p>
      </div>
      {paid ? null : (
        <AsyncButton
          variant="outline"
          status={action.status}
          busyLabel={W.leaving.keep}
          doneLabel={W.leaving.keep}
          disabled={locked}
          className="h-11 font-bold text-foreground max-sm:w-full"
          onClick={() =>
            void action
              .run(async () => {
                await set.mutateAsync({ tier: 'pro' });
                notify({ title: W.leaving.kept, tone: 'success' });
              })
              .catch((err: unknown) =>
                notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
              )
          }
        >
          {W.leaving.keep}
        </AsyncButton>
      )}
    </section>
  );
}
