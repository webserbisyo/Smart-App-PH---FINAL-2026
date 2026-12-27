import { EyeIcon, HandCoinsIcon, ShieldCheckIcon, WalletIcon, type LucideIcon } from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import type { StaffRole } from './people.js';
import { usePro } from './store.js';

// How much money a cashier may let out alone (give backs, special discounts, cash for the shop). The owner
// picks one in Team > Jobs. The shift total stops someone from splitting a big amount into small ones.

export const LIMIT_IDS = ['ask', 'small', 'big', 'open'] as const;
export type LimitId = (typeof LIMIT_IDS)[number];

export interface Limit {
  id: LimitId;
  icon: LucideIcon;
  name: string;
  line: string;
  // Centavos for one time and for one shift; null: no limit.
  each: number | null;
  shift: number | null;
}

const SMALL: Limit = {
  id: 'small',
  icon: HandCoinsIcon,
  name: 'Up to ₱200',
  line: '₱500 in one shift',
  each: 20_000,
  shift: 50_000,
};

export const LIMITS: readonly Limit[] = [
  {
    id: 'ask',
    icon: ShieldCheckIcon,
    name: 'Always ask',
    line: 'Every peso needs a yes',
    each: 0,
    shift: 0,
  },
  SMALL,
  {
    id: 'big',
    icon: WalletIcon,
    name: 'Up to ₱500',
    line: '₱1,000 in one shift',
    each: 50_000,
    shift: 100_000,
  },
  {
    id: 'open',
    icon: EyeIcon,
    name: 'Just write it down',
    line: 'You see each one in Activity',
    each: null,
    shift: null,
  },
];

export function limitOf(id: LimitId): Limit {
  return LIMITS.find((l) => l.id === id) ?? SMALL;
}

export interface MoneyRule {
  // This amount needs a yes from the owner or the manager.
  asks: boolean;
  // One short line under the amount, or null when nothing needs saying.
  line: string | null;
}

/** What the limit says about an amount this person is about to let out. */
export function useMoneyRule(role: StaffRole, personId: string, amount: number): MoneyRule {
  const limit = limitOf(usePro((s) => s.limit));
  const used = usePro((s) => s.alone[personId] ?? 0);
  if (role !== 'cashier' || limit.each === null || limit.shift === null)
    return { asks: false, line: null };
  if (limit.each === 0) return { asks: true, line: 'This one needs a yes.' };
  const left = Math.max(0, limit.shift - used);
  if (amount > limit.each)
    return { asks: true, line: `Over ${formatPeso(limit.each)}, so this one needs a yes.` };
  if (amount > left)
    return {
      asks: true,
      line: `${formatPeso(used)} went out this shift already, so this one needs a yes.`,
    };
  return {
    asks: false,
    line: `Yours to give. ${formatPeso(left - amount)} more this shift after this.`,
  };
}
