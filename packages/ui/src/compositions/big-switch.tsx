import type { ComponentProps } from 'react';
import { cn } from 'cn';
import { Switch } from '@smartapp/ui/components/switch';

/**
 * The installed Switch at a size a thumb can read and hit (T194), for lists where the switch is the row's
 * one action. The box around it holds the 44 px touch target, so rows keep their height.
 */
export function BigSwitch({ className, ...props }: ComponentProps<typeof Switch>) {
  return (
    <span
      data-slot="big-switch"
      className={cn('inline-flex h-11 w-12 shrink-0 items-center justify-center', className)}
    >
      <Switch className="scale-140" {...props} />
    </span>
  );
}
