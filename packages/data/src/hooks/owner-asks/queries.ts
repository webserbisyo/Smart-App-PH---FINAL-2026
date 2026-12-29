import { useQuery } from '@tanstack/react-query';
import type { Ask, AskHelper, GiveBackLimitNow } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerAsksQk } from './qk';

// A person stands at the counter while a question waits, so both sides ask again quickly, and only while the page is
// looked at. The phone's own ring comes from the push.
const WAITING_REFRESH_MS = 10_000;
const ANSWER_REFRESH_MS = 2_500;

/**
 * For the owner and the managers: questions that wait for a yes, then money promised for later. `live` asks again and
 * again; a shop on Starter has no new questions, only old promises, so its Home looks once.
 */
export function useWaitingAsks(options: { enabled: boolean; live: boolean }) {
  const { ownerAsks } = useAdapters();
  return useQuery<Ask[]>({
    queryKey: ownerAsksQk.waiting(),
    queryFn: () => ownerAsks.listAsks(),
    enabled: options.enabled,
    staleTime: 0,
    refetchInterval: options.live ? WAITING_REFRESH_MS : false,
    refetchOnWindowFocus: options.live,
  });
}

/** What this person may still give back alone today. */
export function useGiveBackLimit(options: { enabled: boolean }) {
  const { ownerAsks } = useAdapters();
  return useQuery<GiveBackLimitNow>({
    queryKey: ownerAsksQk.limit(),
    queryFn: () => ownerAsks.getLimit(),
    enabled: options.enabled,
    staleTime: 0,
  });
}

/** Who can say yes, and whose PIN can be typed here. */
export function useAskHelpers(options: { enabled: boolean }) {
  const { ownerAsks } = useAdapters();
  return useQuery<AskHelper[]>({
    queryKey: ownerAsksQk.helpers(),
    queryFn: () => ownerAsks.listHelpers(),
    enabled: options.enabled,
    staleTime: 0,
  });
}

/** One question, asked again until somebody answered it. */
export function useAsk(id: string | null) {
  const { ownerAsks } = useAdapters();
  return useQuery<Ask>({
    queryKey: ownerAsksQk.one(id ?? ''),
    queryFn: () => ownerAsks.getAsk({ id: id ?? '' }),
    enabled: id !== null,
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== 'waiting' ? false : ANSWER_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}
