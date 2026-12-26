import { membersWords } from '@smartapp/core';
import { useMembersOverview, useStampCard } from '@smartapp/data';
import type { NavItem } from '@smartapp/ui/lib/nav';
import { useProFeature } from '@/app/pro/features';
import { useSeesTotals } from '@/app/pro/use-pro';
import { usePathTabs, type PathTab } from '@/app/tabs';

const MEMBERS_TABS: readonly PathTab[] = [
  { id: 'members', label: membersWords.tabs.members, to: '/members' },
  { id: 'stamp-card', label: membersWords.tabs.stampCard, to: '/members/stamp-card' },
  // PROTOTYPE of the Pro plan.
  { id: 'vouchers', label: 'Vouchers', to: '/members/vouchers' },
  { id: 'claims', label: membersWords.tabs.prizes, to: '/members/claims' },
  // Push News (T106): the fourth tab.
  { id: 'news', label: membersWords.tabs.news, to: '/members/news' },
  // Card progress, member sales, the week and Top suki (T194): numbers to read, not work to do.
  { id: 'insights', label: membersWords.tabs.insights, to: '/members/insights' },
];

/**
 * People, Stamp card, Prizes, News and Insights. Prizes shows how many wait at the counter, and only shows for a custom
 * prize card (or while claims still wait after the prize changed).
 */
export function useMembersTabs(): NavItem[] {
  const tabs = usePathTabs(MEMBERS_TABS);
  const toGive = useMembersOverview().data?.prizesToGive ?? 0;
  const kind = useStampCard().data?.reward.kind;
  const showPrizes = kind === 'custom' || toGive > 0;
  const vouchers = useProFeature('vouchers');
  // A cashier finds and stamps members; the card, vouchers and News are the owner's.
  const all = useSeesTotals();
  return tabs
    .filter((tab) => tab.id !== 'vouchers' || vouchers)
    .filter((tab) => all || tab.id === 'members' || tab.id === 'claims')
    .filter((tab) => tab.id !== 'claims' || showPrizes || tab.active)
    .map((tab) => (tab.id === 'claims' && toGive > 0 ? { ...tab, count: toGive } : tab));
}
