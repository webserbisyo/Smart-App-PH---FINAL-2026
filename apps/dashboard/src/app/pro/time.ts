import { formatClock } from '@smartapp/core';

/** "Now", "6 min ago", then the clock. */
export function whenText(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'Now';
  if (minutes < 60) return `${minutes} min ago`;
  return formatClock(new Date(at));
}

/** "10 AM" from a clock hour. */
export function hourText(hour: number): string {
  if (hour === 12) return '12 NN';
  return hour < 12 ? `${hour} AM` : `${hour - 12} PM`;
}
