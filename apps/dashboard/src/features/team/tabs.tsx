import { Link, useRouterState } from '@tanstack/react-router';
import { ActivityIcon } from 'lucide-react';
import { activityWords } from '@smartapp/core';
import type { PageTab } from '@/app/shell/page-bar';

const TABS = [
  { id: 'activity', label: activityWords.tab, to: '/team/activity', icon: ActivityIcon },
] as const;

/** Team's pages. One page needs no tabs, so the row shows from the second one on. */
export function useTeamTabs(): PageTab[] | undefined {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (TABS.length < 2) return undefined;
  return TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    icon: <tab.icon aria-hidden="true" />,
    link: <Link to={tab.to} preload="intent" activeOptions={{ exact: true }} />,
    active: pathname === tab.to,
  }));
}
