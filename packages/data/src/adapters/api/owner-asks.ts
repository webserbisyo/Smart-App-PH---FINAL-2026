// A yes for big money, and items that come back, on NestJS (T230). Same rows as docs/api.md "A yes for big money"; the
// shop and the person come from the login, never from the address (T34).
import { AskHelperSchema, AskSchema, GiveBackLimitSchema, OwnerOrderSchema } from '@smartapp/core';
import { z } from 'zod';
import { fetchApi, sendOnce } from '../../api-client';
import type { OwnerAsksAdapter } from '../types';

export interface ApiOwnerAsksOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerAsksAdapter({
  baseUrl,
  getToken,
}: ApiOwnerAsksOptions): OwnerAsksAdapter {
  const get = async <T>(path: string, schema: z.ZodType<T>): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}${path}`, schema, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  };
  // Money goes out with a request key: the same tap sent again is answered, not done twice.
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
  const ask = (id: string, rest = '') => `/owner/asks/${encodeURIComponent(id)}${rest}`;

  return {
    listAsks: () => get('/owner/asks', z.array(AskSchema)),
    getLimit: () => get('/owner/asks/limit', GiveBackLimitSchema),
    listHelpers: () => get('/owner/asks/helpers', z.array(AskHelperSchema)),
    getAsk: ({ id }) => get(ask(id), AskSchema),
    ask: ({ requestKey, ...input }) => post('/owner/asks', AskSchema, input, requestKey),
    answer: ({ id, ...input }) => post(ask(id, '/answer'), AskSchema, input),
    pinYes: ({ id, ...input }) =>
      post(`/staff/asks/${encodeURIComponent(id)}/yes`, AskSchema, input),
    stop: ({ id }) => post(ask(id, '/stop'), AskSchema),
    later: ({ id, ...input }) => post(ask(id, '/later'), AskSchema, input),
    use: ({ id, requestKey }) => post(ask(id, '/use'), OwnerOrderSchema, {}, requestKey),
    sent: ({ id, requestKey, ...input }) => post(ask(id, '/sent'), AskSchema, input, requestKey),
    returnItems: ({ orderId, requestKey, ...input }) =>
      post(
        `/owner/orders/${encodeURIComponent(orderId)}/returns`,
        OwnerOrderSchema,
        input,
        requestKey,
      ),
  };
}
