import { Link, useRouterState } from '@tanstack/react-router';
import { ActivityIcon, BriefcaseIcon, UsersIcon, WalletIcon } from 'lucide-react';
import { teamDrawerWords, teamWords } from '@smartapp/core';
import { mayOpen } from '@/app/job-pages';
import { jobOf, useStaff } from '@/app/me';
import type { PageTab } from '@/app/shell/page-bar';

const TABS = [
  { id: 'people', label: teamWords.tabs.people, to: '/team', icon: UsersIcon },
  { id: 'activity', label: teamWords.tabs.activity, to: '/team/activity', icon: ActivityIcon },
  { id: 'drawers', label: teamDrawerWords.tab, to: '/team/drawers', icon: WalletIcon },
  { id: 'jobs', label: teamWords.tabs.jobs, to: '/team/jobs', icon: BriefcaseIcon },
] as const;

/** Team's pages; a manager has Activity and Drawers. */
export function useTeamTabs(): PageTab[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const job = jobOf(useStaff());
  return TABS.filter((tab) => mayOpen(job, tab.to)).map((tab) => ({
    id: tab.id,
    label: tab.label,
    icon: <tab.icon aria-hidden="true" />,
    link: <Link to={tab.to} preload="intent" activeOptions={{ exact: true }} />,
    active: pathname === tab.to,
  }));
}
