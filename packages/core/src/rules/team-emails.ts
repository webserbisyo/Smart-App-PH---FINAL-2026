// Team login links by email (T244). All shops share one small number of emails a day, and login codes come first.
import { EMAIL_DAILY_LIMIT } from './platform.js';
import { manilaDate } from './time.js';

export const TEAM_EMAILS = {
  personDay: 3,
  shopDay: 10,
  waitSeconds: 60,
  // The day's last emails are for login codes only.
  keepForCodes: 30,
} as const;

export interface TeamEmailFacts {
  // The shop's emails of the last day, in any order.
  sent: readonly { staffId: string; at: string }[];
  // What all shops sent today, login codes too.
  sentByAll: number;
}

/** Why this person can't get one now, or null when it may go. */
export function teamEmailProblem(
  staffId: string,
  { sent, sentByAll }: TeamEmailFacts,
  now: Date,
): 'email_wait' | 'email_limit' | null {
  const { today, theirs } = countToday(staffId, sent, now);
  if (theirs >= TEAM_EMAILS.personDay || today >= TEAM_EMAILS.shopDay) return 'email_limit';
  if (sentByAll >= EMAIL_DAILY_LIMIT - TEAM_EMAILS.keepForCodes) return 'email_limit';
  const wait = now.getTime() - TEAM_EMAILS.waitSeconds * 1000;
  return sent.some((s) => s.staffId === staffId && Date.parse(s.at) > wait) ? 'email_wait' : null;
}

/** When the next one may go, right after one went out now. Null: no more today. */
export function nextTeamEmailAt(
  staffId: string,
  sentBefore: TeamEmailFacts['sent'],
  now: Date,
): string | null {
  const { today, theirs } = countToday(staffId, sentBefore, now);
  if (theirs + 1 >= TEAM_EMAILS.personDay || today + 1 >= TEAM_EMAILS.shopDay) return null;
  return new Date(now.getTime() + TEAM_EMAILS.waitSeconds * 1000).toISOString();
}

function countToday(staffId: string, sent: TeamEmailFacts['sent'], now: Date) {
  const day = manilaDate(now);
  const today = sent.filter((s) => manilaDate(new Date(s.at)) === day);
  return { today: today.length, theirs: today.filter((s) => s.staffId === staffId).length };
}
