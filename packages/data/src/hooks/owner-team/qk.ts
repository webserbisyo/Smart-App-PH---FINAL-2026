// Query keys for Team (T226). The shop comes from the login, so no key carries a slug.
import type { ActivityGroup, ActivityWho } from '@smartapp/core';

export const ownerTeamQk = {
  all: ['owner-team'] as const,
  people: () => ['owner-team', 'people'] as const,
  activity: (group: ActivityGroup, who: ActivityWho | undefined) =>
    ['owner-team', 'activity', group, who ?? null] as const,
  activityToday: () => ['owner-team', 'activity-today'] as const,
};
