import { CheckIcon } from 'lucide-react';
import { adminWords, goLiveWords } from '@smartapp/core';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@smartapp/ui/components/reui/stepper';

const R = adminWords.panel.road;

export type RoadStep = Exclude<keyof typeof R, 'title'>;
export const ROAD_STEPS = [
  'signed_up',
  'set_up',
  'asked',
  'live',
  'paying',
] as const satisfies readonly RoadStep[];

/**
 * Where a shop is (Shops A, T132): signed up, set up, asked, live, paying, on the ReUI Stepper. Read only:
 * the steps show progress, they are not buttons. Shared so /kit shows the real one.
 */
export function ShopRoad({ done }: { done: Readonly<Record<RoadStep, boolean>> }) {
  const next = ROAD_STEPS.findIndex((id) => !done[id]);
  return (
    <Stepper
      value={next === -1 ? ROAD_STEPS.length + 1 : next + 1}
      indicators={{ completed: <CheckIcon className="size-3.5" /> }}
      aria-label={R.title}
    >
      <StepperNav className="gap-1">
        {ROAD_STEPS.map((id, index) => (
          <StepperItem key={id} step={index + 1} completed={done[id]} className="flex-1">
            <StepperTrigger
              className="pointer-events-none flex-col gap-1.5"
              tabIndex={-1}
              aria-label={`${R[id]}: ${done[id] ? goLiveWords.doneAria : goLiveWords.todoAria}`}
            >
              <StepperIndicator className="state-completed:bg-success state-completed:text-success-foreground">
                {index + 1}
              </StepperIndicator>
              <StepperTitle className="text-center text-xs leading-tight">{R[id]}</StepperTitle>
            </StepperTrigger>
            {index < ROAD_STEPS.length - 1 ? (
              <StepperSeparator className="group-state-completed/step:bg-success" />
            ) : null}
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}
