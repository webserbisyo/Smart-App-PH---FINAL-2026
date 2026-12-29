import type * as React from 'react';
import { Scroller } from '@smartapp/ui/components/scroller';
import { cn } from 'cn';
import { useScrollerRecheck } from '../hooks/use-scroller-recheck';

export interface ScrollHintProps {
  children: React.ReactNode;
  // Classes for the scrolling box (padding, gaps).
  className?: string | undefined;
}

/**
 * A scrolling body that says it scrolls (T77, T191): the installed DiceUI Scroller fades the edge where
 * more is hidden. In the dashboard a mouse also gets a thin bar drawn over the edge (lib/quiet-scrollbars).
 * useScrollerRecheck keeps the fade right when content grows.
 */
export function ScrollHint({ children, className }: ScrollHintProps) {
  const ref = useScrollerRecheck<HTMLDivElement>();
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Scroller
        ref={ref}
        data-slot="scroll-hint"
        size={32}
        className={cn('scrollbar-fine min-h-0 flex-1 overscroll-contain', className)}
      >
        <div className="min-w-0">{children}</div>
      </Scroller>
    </div>
  );
}
