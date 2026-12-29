import { Link, useRouterState } from '@tanstack/react-router';
import { ActivityIcon, BriefcaseIcon, UsersIcon } from 'lucide-react';
import { teamWords } from '@smartapp/core';
import { useCan } from '@/app/me';
import type { PageTab } from '@/app/shell/page-bar';

const TABS = [
  { id: 'people', label: teamWords.tabs.people, to: '/team', icon: UsersIcon },
  { id: 'activity', label: teamWords.tabs.activity, to: '/team/activity', icon: ActivityIcon },
  { id: 'jobs', label: teamWords.tabs.jobs, to: '/team/jobs', icon: BriefcaseIcon },
] as const;

/** Team's pages. A manager opens only Activity, and one page needs no tabs. */
export function useTeamTabs(): PageTab[] | undefined {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (!useCan('team:manage')) return undefined;
  return TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    icon: <tab.icon aria-hidden="true" />,
    link: <Link to={tab.to} preload="intent" activeOptions={{ exact: true }} />,
    active: pathname === tab.to,
  }));
}
