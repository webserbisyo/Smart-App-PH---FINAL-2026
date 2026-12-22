import { BellIcon, BellOffIcon } from 'lucide-react';
import { ordersWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@smartapp/ui/components/tooltip';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { useSharedOrderSound } from './order-sound.js';

const W = ordersWords.toolbar;

/** Turns the chime on or off and says so. */
export function useToggleSound(): { on: boolean; toggle: () => void } {
  const { soundEnabled, enableSound, disableSound } = useSharedOrderSound();
  return {
    on: soundEnabled,
    toggle: () => {
      if (soundEnabled) disableSound();
      else enableSound();
      notify({ title: soundEnabled ? W.soundTurnedOff : W.soundTurnedOn, tone: 'info' });
    },
  };
}

/** The bell beside Busy on tablets and laptops; phones have the switch on Your shop. */
export function SoundButton({ className }: { className?: string | undefined }) {
  const { on, toggle } = useToggleSound();
  const Icon = on ? BellIcon : BellOffIcon;
  const label = on ? W.soundOn : W.soundOff;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-pressed={on}
            aria-label={label}
            onClick={toggle}
            className={cn(
              'relative size-9 pointer-coarse:size-11',
              !on && 'text-muted-foreground',
              className,
            )}
          >
            <Icon />
            {on ? null : (
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-warning" />
            )}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
