import type * as React from 'react';
import { formatPeso, salesWords, type WeekView } from '@smartapp/core';
import {
  CircularProgress,
  CircularProgressIndicator,
  CircularProgressRange,
  CircularProgressTrack,
  CircularProgressValueText,
} from '@smartapp/ui/components/circular-progress';
import { cn } from 'cn';

const W = salesWords.goal;

/** This week's goal as a ring that fills, green once it is reached: big on Sales, small on Home (T233). */
export function GoalRing({
  view,
  size,
  thickness,
  children,
}: {
  view: WeekView;
  size: number;
  thickness: number;
  // What stands inside the ring.
  children: React.ReactNode;
}) {
  return (
    <CircularProgress
      value={view.percent}
      size={size}
      thickness={thickness}
      getValueText={() => W.aria(view.percent, formatPeso(view.goal))}
      aria-label={W.title}
      className="shrink-0"
    >
      <CircularProgressIndicator>
        <CircularProgressTrack className="text-muted" />
        <CircularProgressRange
          className={cn('duration-slow', view.toGo === 0 ? 'text-success' : 'text-chart-1')}
        />
      </CircularProgressIndicator>
      <CircularProgressValueText className="flex-col text-foreground">
        {children}
      </CircularProgressValueText>
    </CircularProgress>
  );
}
