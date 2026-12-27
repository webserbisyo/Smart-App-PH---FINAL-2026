import { Link, useRouterState } from '@tanstack/react-router';
import { ActivityIcon, BriefcaseIcon, UsersIcon, WalletIcon } from 'lucide-react';
import type { PageTab } from '@/app/shell/page-bar';
import { usePro } from '@/app/pro/store';

const TABS = [
  { id: 'people', label: 'People', to: '/team', icon: UsersIcon },
  { id: 'activity', label: 'Activity', to: '/team/activity', icon: ActivityIcon },
  { id: 'drawers', label: 'Drawers', to: '/team/drawers', icon: WalletIcon },
  { id: 'jobs', label: 'Jobs', to: '/team/jobs', icon: BriefcaseIcon },
] as const;

/** People, Activity, Drawers and Jobs; a number shows what still waits for a look. */
export function useTeamTabs(): PageTab[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activity = usePro((s) => s.log.filter((l) => l.look).length);
  const drawers = usePro((s) => s.drawers.filter((d) => !d.looked).length);
  return TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    icon: <tab.icon aria-hidden="true" />,
    link: <Link to={tab.to} preload="intent" activeOptions={{ exact: true }} />,
    active: pathname === tab.to,
    count: tab.id === 'activity' ? activity : tab.id === 'drawers' ? drawers : undefined,
  }));
}
