import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { z } from 'zod';

export const TEAM_SHOWS = ['all', 'on', 'waiting', 'look'] as const;
export type TeamShow = (typeof TEAM_SHOWS)[number];

export const TeamSearchSchema = z.object({
  show: z.enum(TEAM_SHOWS).optional().catch(undefined),
  person: z.string().max(40).optional().catch(undefined),
});
export type TeamSearch = z.infer<typeof TeamSearchSchema>;

export function useTeamSearch(): TeamSearch {
  return TeamSearchSchema.parse(useSearch({ strict: false }));
}

export function useSetTeamSearch(): (patch: TeamSearch) => void {
  const navigate = useNavigate();
  return useCallback(
    (patch) =>
      void navigate({
        to: '/team',
        search: (before: Record<string, unknown>) => ({ ...before, ...patch }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  );
}
