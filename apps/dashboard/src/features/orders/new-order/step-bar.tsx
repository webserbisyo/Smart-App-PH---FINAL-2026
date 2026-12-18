import {
  BanknoteIcon,
  CalendarClockIcon,
  LayoutGridIcon,
  SaveIcon,
  ShoppingBasketIcon,
  type LucideIcon,
} from 'lucide-react';
import { newOrderWords } from '@smartapp/core';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@smartapp/ui/components/reui/stepper';
import { cn } from 'cn';
import { STEPS, type FinalStep, type Step } from './draft.js';

const W = newOrderWords;

const FINAL_ICON: Record<FinalStep, LucideIcon> = {
  charge: BanknoteIcon,
  schedule: CalendarClockIcon,
  save: SaveIcon,
};

export interface StepBarProps {
  step: Step;
  // What the last step is for this order: it follows the order type picked on the Cart.
  final: FinalStep;
  // Cart and the last step stay locked until the order has an item.
  canMove: boolean;
  // The small line under each step: "3 items", "₱418", "Walk-in".
  subs: Readonly<Record<Step, string>>;
  onStep: (step: Step) => void;
  className?: string | undefined;
}

/**
 * New order's steps (T185): Items, Cart, then Charge or Schedule. Built on the installed ReUI Stepper,
 * every step is a button, so the owner can go back to any step. The line between two steps fills with
 * blue as the order moves on (off for reduced motion), and the last step's icon and word follow the
 * order type.
 */
export function StepBar({ step, final, canMove, subs, onStep, className }: StepBarProps) {
  const at = STEPS.indexOf(step);
  const icons: Record<Step, LucideIcon> = {
    items: LayoutGridIcon,
    cart: ShoppingBasketIcon,
    final: FINAL_ICON[final],
  };
  const label = (s: Step) => (s === 'final' ? W.steps[final] : W.steps[s]);
  return (
    <Stepper
      value={at + 1}
      onValueChange={(value) => {
        const next = STEPS[value - 1];
        if (next && (canMove || next === 'items')) onStep(next);
      }}
      className={cn('w-full', className)}
    >
      <StepperNav aria-label={W.stepsLabel} className="items-start">
        {STEPS.map((s, i) => {
          const Icon = icons[s];
          const locked = !canMove && i > 0;
          const name = label(s);
          return (
            <StepperItem
              key={s}
              step={i + 1}
              completed={at > i}
              disabled={locked}
              className="relative items-start not-last:flex-1"
            >
              <StepperTrigger
                aria-label={
                  locked
                    ? W.stepLocked(name)
                    : at > i
                      ? W.stepDone(name)
                      : at === i
                        ? W.stepNow(name)
                        : W.stepGo(name)
                }
                className="group/trigger min-h-11 shrink-0 flex-col gap-1 rounded-xl px-1"
              >
                <StepperIndicator
                  className={cn(
                    'size-10 transition-all duration-base motion-reduce:transition-none',
                    at === i && 'ring-4 ring-primary/20',
                    at < i && 'bg-card text-muted-foreground ring-1 ring-border ring-inset',
                  )}
                >
                  <Icon
                    key={s === 'final' ? final : s}
                    aria-hidden="true"
                    className="animate-in fade-in-0 zoom-in-75 size-5 duration-base motion-reduce:animate-none"
                  />
                </StepperIndicator>
                <StepperTitle
                  className={cn(
                    'text-sm whitespace-nowrap',
                    at === i
                      ? 'font-bold text-foreground'
                      : at > i
                        ? 'font-semibold text-primary'
                        : 'font-medium text-muted-foreground',
                  )}
                >
                  {name}
                </StepperTitle>
                <span className="max-w-24 truncate text-xs font-medium text-muted-foreground tabular-nums">
                  {subs[s]}
                </span>
              </StepperTrigger>
              {i < STEPS.length - 1 ? (
                <StepperSeparator
                  className={cn(
                    'relative mx-1 mt-5 flex-1 overflow-hidden rounded-full',
                    'after:absolute after:inset-0 after:origin-left after:rounded-full after:bg-primary after:transition-transform after:duration-slow motion-reduce:after:transition-none',
                    at > i ? 'after:scale-x-100' : 'after:scale-x-0',
                  )}
                />
              ) : null}
            </StepperItem>
          );
        })}
      </StepperNav>
    </Stepper>
  );
}
