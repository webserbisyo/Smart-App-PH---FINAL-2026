// Join and Rewards (T12): the rule line, the daily cap, the history lines and the masked email.
import {
  formatPeso,
  periodStart,
  words,
  type LedgerEntry,
  type PublicStampCard,
  type StampRule,
} from '@smartapp/core';
import { formatOrderNumber } from '../receipt/receipt-rules';

/** "1 stamp per order of ₱250 or more · up to 1 a day". */
export function ruleLine(rule: StampRule): string {
  const W = words.rewards;
  const cap = rule.maxEarned !== null && rule.period ? W.cap(rule.maxEarned, rule.period) : null;
  return rule.minOrderTotal > 0 ? W.rule(formatPeso(rule.minOrderTotal), cap) : W.ruleNoMin(cap);
}

/** True when the member already earned the most stamps the rule allows in this day, week or month. */
export function capReached(
  rule: Pick<StampRule, 'maxEarned' | 'period'>,
  history: readonly LedgerEntry[],
  now: string | null,
): boolean {
  return rule.maxEarned !== null && earnedInPeriod(rule, history, now) >= rule.maxEarned;
}

/** Stamps earned in the card's current day, week or month; 0 without a limit or before the clock is known. */
export function earnedInPeriod(
  rule: Pick<StampRule, 'period'>,
  history: readonly LedgerEntry[],
  now: string | null,
): number {
  if (rule.period === null || !now) return 0;
  const since = periodStart(rule.period, now);
  return history.filter((e) => e.kind === 'earned' && e.at >= since).length;
}

/** How many rewards the member has used: confetti fires once for each new round. */
export function rewardRound(history: readonly LedgerEntry[]): number {
  return history.filter((e) => e.kind === 'used' || e.kind === 'claimed').length + 1;
}

/** The history line for one stamp change; manual changes show the reason category only. */
export function ledgerLine(entry: LedgerEntry): string {
  const L = words.rewards.ledger;
  const orderNo = entry.orderNo !== null ? formatOrderNumber(entry.orderNo) : null;
  switch (entry.kind) {
    case 'converted':
      return L.converted;
    case 'welcome':
      return L.welcome;
    case 'pending':
      return L.pending(orderNo ?? '');
    case 'earned':
      return L.earned(orderNo);
    case 'used':
      return L.used(orderNo);
    case 'claimed':
      return L.claimed;
    case 'returned':
      return L.returned(orderNo);
    case 'reversed':
      return L.reversed(orderNo);
    case 'undone':
      return L.undone;
    case 'given':
      return entry.reasonCategory
        ? `${L.given} · ${words.rewards.reason[entry.reasonCategory]}`
        : L.given;
    case 'removed':
      return entry.reasonCategory
        ? `${L.removed} · ${words.rewards.reason[entry.reasonCategory]}`
        : L.removed;
  }
}

/** "j***@example.com": enough to recognise the address without showing it all. */
export function maskEmail(email: string): string {
  const [name = '', domain = ''] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, 1)}***@${domain}`;
}

/** The reward's type line: "Free item", "₱100 off your order" or "Prize". */
export function rewardTypeLine(reward: PublicStampCard['reward']): string {
  if (reward.kind === 'discount' && reward.amount)
    return words.rewards.rewardOff(formatPeso(reward.amount));
  return words.rewards.rewardKind[reward.kind];
}
