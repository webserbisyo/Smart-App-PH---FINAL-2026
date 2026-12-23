'use client';

import { availabilityAt } from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { useLocationChoice } from '../location/components/use-location-choice';

/**
 * When stock is judged on this phone (T127): the booked time the customer picked in How and where when it
 * is still ahead, else now. The server judges it the same way (`availabilityAt` in the quote).
 */
export function useStockAt(slug: string, now: string | Date | null | undefined): Date {
  const { choice } = useLocationChoice(slug);
  return availabilityAt(choice.scheduledAt, now ?? new Date());
}

/**
 * The same time for a tap (the "+" on a menu card), read when the customer taps. Never read while the page is
 * drawn: the shop pages are built ahead on the server, and a clock read there stopped the build from drawing
 * the menu, so crawlers and slow phones got an empty skeleton (T213).
 */
export function useStockAtTap(slug: string): () => Date {
  const { choice } = useLocationChoice(slug);
  const now = useNow();
  return () => availabilityAt(choice.scheduledAt, now ?? new Date());
}
