// The Team adapter for NestJS (T226). Same rows as docs/api.md "Team (owner)"; the shop comes from the owner's
// login, never from the address (T34).
import { ActivityPageSchema, ActivityTodaySchema } from '@smartapp/core';
import type { z } from 'zod';
import { fetchApi } from '../../api-client';
import type { OwnerTeamAdapter } from '../types';

export interface ApiOwnerTeamOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerTeamAdapter({
  baseUrl,
  getToken,
}: ApiOwnerTeamOptions): OwnerTeamAdapter {
  const get = async <T>(path: string, schema: z.ZodType<T>): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}/owner${path}`, schema, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };

  return {
    listActivity: ({ group, cursor }) => {
      const query = new URLSearchParams({ group, ...(cursor === null ? {} : { cursor }) });
      return get(`/activity?${query.toString()}`, ActivityPageSchema);
    },
    getActivityToday: () => get('/activity/today', ActivityTodaySchema),
  };
}
