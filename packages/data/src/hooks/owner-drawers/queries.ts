import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { DrawerDetail, MyDrawer } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerDrawersQk } from './qk';

// Every number here moves with each sale, and somebody else may close the drawer on another phone: asked again each
// time a page opens or somebody comes back to it.

/** The shop's open drawer and what I did today, for whoever takes cash. What should be inside is never in it. */
export function useMyDrawer(options: { enabled: boolean }) {
  const { ownerDrawers } = useAdapters();
  return useQuery<MyDrawer>({
    queryKey: ownerDrawersQk.mine(),
    queryFn: () => ownerDrawers.getMyDrawer(),
    enabled: options.enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** Every drawer for the owner and the managers, page by page ("Show older"). */
export function useDrawers(options: { enabled: boolean }) {
  const { ownerDrawers } = useAdapters();
  return useInfiniteQuery({
    queryKey: ownerDrawersQk.list(),
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      ownerDrawers.listDrawers({ cursor: pageParam }),
    initialPageParam: null,
    getNextPageParam: (last) => last.next ?? undefined,
    enabled: options.enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** One drawer and how it adds up. */
export function useDrawer(id: string | null) {
  const { ownerDrawers } = useAdapters();
  return useQuery<DrawerDetail>({
    queryKey: ownerDrawersQk.one(id ?? ''),
    queryFn: () => ownerDrawers.getDrawer({ id: id ?? '' }),
    enabled: id !== null,
    staleTime: 0,
  });
}
