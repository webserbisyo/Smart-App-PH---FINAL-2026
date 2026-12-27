import type * as React from 'react';
import {
  ArrowRightIcon,
  BellRingIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  ImagePlusIcon,
  PaletteIcon,
  QrCodeIcon,
  StampIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { homeWords, type HomeSetupStepState, type SetupStep } from '@smartapp/core';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
  CircularProgressValueText,
} from '@smartapp/ui/components/circular-progress';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
  ItemDescription,
} from '@smartapp/ui/components/item';
import { cn } from 'cn';
import { CARD } from '@/app/home/home-card';

const W = homeWords.setup;

const ICON: Record<SetupStep, LucideIcon> = {
  items: ImagePlusIcon,
  look: PaletteIcon,
  hours: ClockIcon,
  payments: WalletIcon,
  stamp_card: StampIcon,
  alerts: BellRingIcon,
  first_order: QrCodeIcon,
};

function StepLink({
  step,
  ...props
}: { step: SetupStep } & Pick<React.ComponentProps<'a'>, 'className' | 'children'>) {
  switch (step) {
    case 'items':
      return <Link {...props} to="/catalog" />;
    case 'look':
      return <Link {...props} to="/editor" />;
    case 'hours':
      return <Link {...props} to="/settings/hours" />;
    case 'payments':
      return <Link {...props} to="/settings/payments" />;
    case 'stamp_card':
      return <Link {...props} to="/members/stamp-card" />;
    case 'alerts':
      return <Link {...props} to="/settings/notifications" />;
    case 'first_order':
      return <Link {...props} to="/orders" />;
  }
}

/**
 * The new-shop checklist (T69): a ring, then one tile per step that opens the right place. The next step is
 * blue and twice as wide, so there is one thing to tap and the seven steps fill every row.
 */
export function SetupCard({
  steps,
  activeItems,
}: {
  steps: readonly HomeSetupStepState[];
  activeItems: number;
}) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done)?.step;
  return (
    <section aria-labelledby="setup-title" className={cn(CARD, 'gap-4')}>
      <div className="flex items-center gap-4">
        <CircularProgress
          value={done}
          max={steps.length}
          size={64}
          thickness={6}
          getValueText={() => W.progress(done, steps.length)}
          aria-label={W.title}
          className="shrink-0"
        >
          <CircularProgressIndicator>
            <CircularProgressTrack className="text-muted" />
            <CircularProgressRange className="text-primary duration-slow" />
          </CircularProgressIndicator>
          <CircularProgressValueText
            aria-hidden="true"
            className="text-sm font-extrabold text-foreground tabular-nums"
          >
            {`${done}/${steps.length}`}
          </CircularProgressValueText>
        </CircularProgress>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="setup-title" className="text-base font-bold">
            {W.title}
          </h2>
          <p className="text-sm text-muted-foreground">{W.progress(done, steps.length)}</p>
        </div>
      </div>
      <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s) => {
          const Icon = ICON[s.step];
          const isNext = s.step === next;
          return (
            <li key={s.step} className={cn(isNext && 'order-first md:col-span-2')}>
              <Item
                variant="outline"
                className={cn(
                  'h-full min-h-16 flex-nowrap items-center',
                  s.done && 'bg-muted/40',
                  isNext && 'border-primary bg-primary-soft',
                )}
                render={<StepLink step={s.step} />}
              >
                <ItemMedia
                  className={cn(
                    'size-10 translate-y-0! self-center! rounded-xl',
                    s.done
                      ? 'bg-success-soft text-success-text'
                      : isNext
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-foreground',
                  )}
                >
                  {s.done ? (
                    <CheckIcon className="size-5" aria-label={W.doneAria} />
                  ) : (
                    <>
                      <Icon className="size-5" aria-hidden="true" />
                      <span className="sr-only">{W.todoAria}</span>
                    </>
                  )}
                </ItemMedia>
                <ItemContent>
                  <ItemTitle
                    className={cn(
                      'line-clamp-2',
                      s.done && 'text-muted-foreground',
                      isNext && 'font-bold',
                    )}
                  >
                    {W.steps[s.step].title}
                  </ItemTitle>
                  <ItemDescription className={cn(isNext && 'text-foreground')}>
                    {W.steps[s.step].hint(activeItems)}
                  </ItemDescription>
                </ItemContent>
                <ItemActions className="self-center">
                  {isNext ? (
                    <span className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground">
                      {W.next}
                      <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </span>
                  ) : (
                    <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </ItemActions>
              </Item>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
