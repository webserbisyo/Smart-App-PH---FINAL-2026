// The Team adapter for NestJS (T226, T227). Same rows as docs/api.md "Team (owner)"; the shop comes from the
// owner's login, never from the address (T34).
import {
  ActivityPageSchema,
  ActivityTodaySchema,
  DeviceLinkSchema,
  LinkEmailedSchema,
  FirstPinSchema,
  OkSchema,
  StaffDoorSchema,
  TeamPersonSchema,
  TeamSchema,
} from '@smartapp/core';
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
  const call = async <T>(
    path: string,
    schema: z.ZodType<T>,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET',
    body?: object,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}/owner${path}`, schema, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
    });
  };
  const person = (id: string, rest = '') => `/team/${encodeURIComponent(id)}${rest}`;

  return {
    listActivity: ({ group, who, cursor }) => {
      const query = new URLSearchParams({
        group,
        ...(who === undefined ? {} : { who }),
        ...(cursor === null ? {} : { cursor }),
      });
      return call(`/activity?${query.toString()}`, ActivityPageSchema);
    },
    getActivityToday: () => call('/activity/today', ActivityTodaySchema),
    getTeam: () => call('/team', TeamSchema),
    addPerson: (input) => call('/team', FirstPinSchema, 'POST', input),
    changePerson: ({ id, ...input }) => call(person(id), TeamPersonSchema, 'PATCH', input),
    newPin: ({ id }) => call(person(id, '/pin'), FirstPinSchema, 'POST'),
    turnOffPerson: ({ id }) => call(person(id, '/off'), TeamPersonSchema, 'POST'),
    turnOnPerson: ({ id }) => call(person(id, '/on'), FirstPinSchema, 'POST'),
    setMyPin: (input) => call('/team/my-pin', OkSchema, 'PUT', input),
    setCashierLimit: (input) => call('/team/limit', OkSchema, 'PUT', input),
    useThisDevice: (input) => call('/team/devices', StaffDoorSchema, 'POST', input),
    linkDevice: (input) => call('/team/devices/link', DeviceLinkSchema, 'POST', input),
    emailLink: ({ id, ...input }) =>
      call(`/team/devices/${encodeURIComponent(id)}/email`, LinkEmailedSchema, 'POST', input),
    unlinkDevice: ({ id }) =>
      call(`/team/devices/${encodeURIComponent(id)}/unlink`, OkSchema, 'POST'),
  };
}
