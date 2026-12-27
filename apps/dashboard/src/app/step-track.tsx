import type { LucideIcon } from 'lucide-react';
import { CheckIcon } from 'lucide-react';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
} from '@smartapp/ui/components/reui/stepper';
import { cn } from 'cn';

export interface TrackStep {
  icon: LucideIcon;
  label: string;
}

/** Where you are in a short task: two or three icons with one word each, always in view. */
export function StepTrack({ steps, at }: { steps: readonly TrackStep[]; at: number }) {
  return (
    <Stepper value={at + 1} indicators={{}} className="mx-auto w-full max-w-sm">
      <StepperNav>
        {steps.map((step, i) => {
          const Icon = i < at ? CheckIcon : step.icon;
          return (
            <StepperItem key={step.label} step={i + 1} completed={i < at} className="relative">
              <div className="flex flex-col items-center gap-1">
                <StepperIndicator className={cn('size-9', i === at && 'ring-2 ring-primary/30')}>
                  <span
                    className={cn(
                      'flex size-9 items-center justify-center rounded-full',
                      i < at && 'bg-success-soft text-success-text',
                      i === at && 'bg-primary text-primary-foreground',
                      i > at && 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4.5" strokeWidth={2.5} />
                  </span>
                </StepperIndicator>
                <StepperTitle
                  className={cn(
                    'text-xs whitespace-nowrap',
                    i === at ? 'font-bold' : 'text-muted-foreground',
                  )}
                >
                  {step.label}
                </StepperTitle>
              </div>
              {i < steps.length - 1 ? (
                <StepperSeparator className={cn('mx-2 mb-5 flex-1', i < at && 'bg-success')} />
              ) : null}
            </StepperItem>
          );
        })}
      </StepperNav>
    </Stepper>
  );
}
