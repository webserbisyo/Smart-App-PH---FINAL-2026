// The cash drawer on NestJS (T232). Same rows as docs/api.md "Cash drawer"; the shop and the person come from the
// login, never from the address (T34).
import {
  CountedDrawerSchema,
  DrawerDetailSchema,
  DrawersPageSchema,
  MyDrawerSchema,
} from '@smartapp/core';
import type { z } from 'zod';
import { fetchApi, sendOnce } from '../../api-client';
import type { OwnerDrawersAdapter } from '../types';

export interface ApiOwnerDrawersOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerDrawersAdapter({
  baseUrl,
  getToken,
}: ApiOwnerDrawersOptions): OwnerDrawersAdapter {
  const get = async <T>(path: string, schema: z.ZodType<T>): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}${path}`, schema, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };
  // Cash is written down with a request key: the same tap sent again is answered, not done twice.
  const post = async <T>(
    path: string,
    schema: z.ZodType<T>,
    body: object = {},
    requestKey?: string,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}${path}`, schema, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...sendOnce(requestKey),
      },
      body: JSON.stringify(body),
    });
  };
  const drawer = (id: string, rest = '') => `/owner/drawers/${encodeURIComponent(id)}${rest}`;

  return {
    getMyDrawer: () => get('/owner/drawer', MyDrawerSchema),
    openDrawer: ({ requestKey, ...input }) =>
      post('/owner/drawer', MyDrawerSchema, input, requestKey),
    countDrawer: ({ id, requestKey, ...input }) =>
      post(drawer(id, '/count'), CountedDrawerSchema, input, requestKey),
    moveCash: ({ id, requestKey, ...input }) =>
      post(drawer(id, '/moves'), MyDrawerSchema, input, requestKey),
    listDrawers: ({ cursor }) =>
      get(
        `/owner/drawers${cursor === null ? '' : `?cursor=${encodeURIComponent(cursor)}`}`,
        DrawersPageSchema,
      ),
    getDrawer: ({ id }) => get(drawer(id), DrawerDetailSchema),
    lookAtDrawer: ({ id }) => post(drawer(id, '/looked'), DrawerDetailSchema),
    skipDrawer: ({ id }) => post(drawer(id, '/skip'), DrawerDetailSchema),
  };
}
