import { CheckIcon, ChevronRightIcon, HourglassIcon, RocketIcon } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  canAskToGoLive,
  errorWords,
  formatManila,
  goLiveWords,
  type OnboardingStep,
  type OwnerOnboarding,
  type OwnerStep,
} from '@smartapp/core';
import { errorCodeOf, useAskToGoLive, useTrialDays } from '@smartapp/data';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '@smartapp/ui/components/item';
import { Status, StatusLabel } from '@smartapp/ui/components/status';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { env } from '@/app/env';
import { useChangeLink } from '@/app/shell/change-link';
import { useShop } from '@/app/shop';
import { ShopLinkRow, useMayChangeLink } from '@/app/shop-link-line';
import { useOnlineStatus } from '@/app/use-online-status';
import { CARD } from '@/app/home/home-card';

const W = goLiveWords;

function StepLink({
  step,
  ...props
}: { step: OnboardingStep['step'] | OwnerStep['step'] | 'facebook' } & Pick<
  React.ComponentProps<'a'>,
  'className' | 'children'
>) {
  switch (step) {
    case 'items':
      return <Link {...props} to="/catalog" />;
    case 'look':
      return <Link {...props} to="/editor" />;
    case 'hours':
      return <Link {...props} to="/settings/hours" />;
    case 'payments':
      return <Link {...props} to="/settings/payments" />;
    case 'name':
    case 'password':
      return <Link {...props} to="/settings/account" />;
    case 'city':
    case 'facebook':
      return <Link {...props} to="/settings/shop" />;
  }
}

function Row({
  step,
  title,
  note,
  done,
}: {
  step: React.ComponentProps<typeof StepLink>['step'];
  title: string;
  note?: string;
  done: boolean;
}) {
  return (
    <Item
      variant="outline"
      className={cn('min-h-12 bg-card', done && 'bg-muted/40')}
      render={<StepLink step={step} />}
    >
      <ItemMedia
        className={cn(
          'size-7 rounded-full border-2',
          done
            ? 'border-success bg-success text-success-foreground'
            : 'border-dashed border-border',
        )}
      >
        {done ? (
          <CheckIcon className="size-4" aria-label={W.doneAria} />
        ) : (
          <span className="sr-only">{W.todoAria}</span>
        )}
      </ItemMedia>
      <ItemContent>
        <ItemTitle className={cn(done && 'text-muted-foreground line-through')}>{title}</ItemTitle>
      </ItemContent>
      <ItemActions>
        {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
        <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
      </ItemActions>
    </Item>
  );
}

/**
 * Going live (decision T89): a new shop sets up at once, then asks; the founder checks it and turns the
 * link on. The free days start then, not at sign-up.
 */
export function GoLiveCard({ onboarding }: { onboarding: OwnerOnboarding }) {
  // The free trial days from Super Admin › Setup (T261).
  const trialDays = useTrialDays();
  const shop = useShop();
  const changeLink = useChangeLink();
  const mayChangeLink = useMayChangeLink();
  const ask = useAskToGoLive();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  // The owner's name, city and password come first (T249): they are the quickest.
  const rows = [
    ...onboarding.ownerSteps.map((s) => ({ ...s, title: W.ownerSteps[s.step] })),
    ...onboarding.steps.map((s) => ({ ...s, title: W.steps[s.step] })),
  ];
  const done = rows.filter((s) => s.done).length;
  const asked = onboarding.stage === 'asked';
  const ready = canAskToGoLive(onboarding.stage, onboarding.steps, onboarding.ownerSteps);

  return (
    <section
      aria-labelledby="go-live-title"
      className={cn(CARD, 'gap-4 border-primary/30 bg-primary/5')}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <RocketIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="go-live-title" className="text-base font-bold">
              {W.title}
            </h2>
            {asked ? (
              <Status className="border-warning/40 bg-warning-soft text-warning-text">
                <StatusLabel className="flex items-center gap-1">
                  <HourglassIcon className="size-3.5" aria-hidden="true" />
                  {W.waiting}
                </StatusLabel>
              </Status>
            ) : (
              <span className="text-sm text-muted-foreground tabular-nums">
                {W.progress(done, rows.length)}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {asked && onboarding.askedAt
              ? W.asked(formatManila(onboarding.askedAt, 'datetime'))
              : W.settingUp}
          </p>
        </div>
      </div>
      {mayChangeLink ? <ShopLinkRow slug={shop.slug} onChange={changeLink} /> : null}
      {asked ? null : (
        <ol className="grid gap-2 sm:grid-cols-2">
          {rows.map((s) => (
            <li key={s.step} className="flex flex-col">
              <Row step={s.step} title={s.title} done={s.done} />
              {s.step === 'items' && !s.done ? (
                <p className="px-1 pt-1.5 pb-1 text-sm text-muted-foreground">
                  {W.menuPhoto}{' '}
                  <a
                    href={env.VITE_MESSENGER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-my-3 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
                  >
                    {W.menuPhotoLink}
                  </a>
                </p>
              ) : null}
            </li>
          ))}
          <li className="flex flex-col">
            <Row step="facebook" title={W.facebook} note={W.optional} done={onboarding.facebook} />
          </li>
        </ol>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{W.trialNote(trialDays)}</p>
        {asked ? null : (
          <AsyncButton
            status={action.status}
            busyLabel={W.asking}
            doneLabel={W.ask}
            disabled={!online || !ready}
            className="h-11 font-semibold md:h-9"
            onClick={() =>
              void action
                .run(async () => {
                  await ask.mutateAsync();
                  notify({ title: W.sent, tone: 'success' });
                })
                .catch((err: unknown) =>
                  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                )
            }
          >
            <RocketIcon aria-hidden="true" />
            {W.ask}
          </AsyncButton>
        )}
      </div>
    </section>
  );
}
