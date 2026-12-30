import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { ActivityGroup, ActivityWho } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerTeamQk } from './qk';

/**
 * Who did what, newest first and page by page ("Show older"). Asked again each time the page opens or the owner
 * comes back to it: what is written down never changes, only new lines are added.
 */
export function useActivity(group: ActivityGroup, who?: ActivityWho) {
  const { ownerTeam } = useAdapters();
  return useInfiniteQuery({
    queryKey: ownerTeamQk.activity(group, who),
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      ownerTeam.listActivity({ group, who, cursor: pageParam }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next ?? undefined,
    staleTime: 0,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

/** Today's money that went out and the stamps given by hand. */
export function useActivityToday() {
  const { ownerTeam } = useAdapters();
  return useQuery({
    queryKey: ownerTeamQk.activityToday(),
    queryFn: () => ownerTeam.getActivityToday(),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
