import { PauseIcon, PlayIcon } from 'lucide-react';
import { cn } from '@smartapp/ui/lib/utils';

export function PlayButton({
  on,
  play,
  pause,
  onClick,
  className,
  'data-part': part,
}: {
  on: boolean;
  play: string;
  pause: string;
  onClick: () => void;
  className?: string;
  'data-part'?: string;
}) {
  const Icon = on ? PauseIcon : PlayIcon;
  return (
    <button
      type="button"
      aria-label={on ? pause : play}
      onClick={onClick}
      data-part={part}
      className={cn('land-play', className)}
    >
      <Icon aria-hidden="true" className="size-4.5 fill-current" />
    </button>
  );
}
