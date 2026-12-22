import { membersWords } from '@smartapp/core';

/** "less than a minute" or "1 minute" for the double-stamp question (D2). */
export function agoLabel(at: string, now: Date): string {
  return now.getTime() - new Date(at).getTime() < 60_000
    ? membersWords.recent.lessThanMinute
    : membersWords.recent.oneMinute;
}
