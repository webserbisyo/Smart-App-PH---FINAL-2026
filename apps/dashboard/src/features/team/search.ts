import { useCallback } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ACTIVITY_GROUPS } from '@smartapp/core';
import { z } from 'zod';

export const TEAM_SHOWS = ['all', 'on', 'devices', 'off'] as const;
export type TeamShow = (typeof TEAM_SHOWS)[number];

export const TeamSearchSchema = z.object({
  show: z.enum(TEAM_SHOWS).optional().catch(undefined),
  person: z.string().max(60).optional().catch(undefined),
});
export type TeamSearch = z.infer<typeof TeamSearchSchema>;

/** Activity's filters are in its address (T227), so a person's page can open it on their lines. */
export const ActivitySearchSchema = z.object({
  kind: z.enum(ACTIVITY_GROUPS).optional().catch(undefined),
  who: z.string().max(60).optional().catch(undefined),
});
export type ActivitySearch = z.infer<typeof ActivitySearchSchema>;

const quiet = { replace: true, resetScroll: false } as const;

export function useTeamSearch(): [TeamSearch, (patch: TeamSearch) => void] {
  const search = TeamSearchSchema.parse(useSearch({ strict: false }));
  const navigate = useNavigate();
  const set = useCallback(
    (patch: TeamSearch) =>
      void navigate({
        to: '/team',
        search: (before: Record<string, unknown>) => ({ ...before, ...patch }),
        ...quiet,
      }),
    [navigate],
  );
  return [search, set];
}

export function useActivitySearch(): [ActivitySearch, (patch: ActivitySearch) => void] {
  const search = ActivitySearchSchema.parse(useSearch({ strict: false }));
  const navigate = useNavigate();
  const set = useCallback(
    (patch: ActivitySearch) =>
      void navigate({
        to: '/team/activity',
        search: (before: Record<string, unknown>) => ({ ...before, ...patch }),
        ...quiet,
      }),
    [navigate],
  );
  return [search, set];
}

/** The drawer that is open beside the list, so Home can point at one. */
export const DrawersSearchSchema = z.object({
  drawer: z.string().max(60).optional().catch(undefined),
});
export type DrawersSearch = z.infer<typeof DrawersSearchSchema>;

export function useDrawersSearch(): [DrawersSearch, (patch: DrawersSearch) => void] {
  const search = DrawersSearchSchema.parse(useSearch({ strict: false }));
  const navigate = useNavigate();
  const set = useCallback(
    (patch: DrawersSearch) => void navigate({ to: '/team/drawers', search: patch, ...quiet }),
    [navigate],
  );
  return [search, set];
}
