import { membersWords, ownerVoucherWords } from '@smartapp/core';
import { useMembersOverview, useStampCard } from '@smartapp/data';
import type { NavItem } from '@smartapp/ui/lib/nav';
import { useCan } from '@/app/me';
import { useMembersWords } from '@/app/members/use-members-words';
import { useIsPro } from '@/app/use-is-pro';
import { usePathTabs, type PathTab } from '@/app/tabs';

const MEMBERS_TABS: readonly PathTab[] = [
  { id: 'members', label: membersWords.tabs.members, to: '/members' },
  { id: 'stamp-card', label: membersWords.tabs.stampCard, to: '/members/stamp-card' },
  { id: 'claims', label: membersWords.tabs.prizes, to: '/members/claims' },
  // Codes that take something off an order (T241), part of Pro.
  { id: 'vouchers', label: ownerVoucherWords.tab, to: '/members/vouchers' },
  // Push News (T106): telling members something.
  { id: 'news', label: membersWords.tabs.news, to: '/members/news' },
  // Card progress, member sales, the week and Top suki (T194): numbers to read, not work to do.
  { id: 'insights', label: membersWords.tabs.insights, to: '/members/insights' },
];

/**
 * People, Stamp card, Prizes, Vouchers, News and Insights. Prizes shows how many wait at the counter, and only shows for a custom
 * prize card (or while claims still wait after the prize changed). The counter's team works with the people and the
 * prizes; the card, News and the numbers are the owner's (T227).
 */
export function useMembersTabs(): NavItem[] {
  const tabs = usePathTabs(MEMBERS_TABS);
  const toGive = useMembersOverview().data?.prizesToGive ?? 0;
  const card = useStampCard().data;
  const W = useMembersWords();
  const manage = useCan('members:manage');
  const { pro } = useIsPro();
  const showPrizes = (!card?.points && card?.reward.kind === 'custom') || toGive > 0;
  const shown = tabs
    .filter((tab) => manage || tab.id === 'members' || tab.id === 'claims')
    .filter((tab) => tab.id !== 'vouchers' || pro)
    .filter((tab) => tab.id !== 'claims' || showPrizes || tab.active)
    .map((tab) => (tab.id === 'stamp-card' ? { ...tab, label: W.tabs.stampCard } : tab))
    .map((tab) => (tab.id === 'claims' && toGive > 0 ? { ...tab, count: toGive } : tab));
  // One tab alone is not a choice.
  return shown.length > 1 ? shown : [];
}
