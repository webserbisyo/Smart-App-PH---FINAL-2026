// The kitchen and packing screen for NestJS (T228). Same rows as docs/api.md "Kitchen and packing (Pro)"; the shop
// comes from the login, never from the address (T34).
import { BoardItemSchema, KitchenBoardSchema } from '@smartapp/core';
import { z } from 'zod';
import { fetchApiWithin } from '../../api-client';
import type { OwnerBoardAdapter } from '../types';

const READ_MS = 10_000;
// A tap that took longer may still have been saved; the board is read again after it, and a step sent twice is fine.
const WRITE_MS = 15_000;

export interface ApiOwnerBoardOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerBoardAdapter({
  baseUrl,
  getToken,
}: ApiOwnerBoardOptions): OwnerBoardAdapter {
  const call = async <T>(
    path: string,
    schema: z.ZodType<T>,
    method: 'GET' | 'POST' | 'PUT' = 'GET',
    body?: object,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApiWithin(
      method === 'GET' ? READ_MS : WRITE_MS,
      `${baseUrl}/owner/board${path}`,
      schema,
      {
        method,
        headers: {
          ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
      },
    );
  };
  const one = (what: 'lines' | 'orders' | 'items', id: string, rest = '') =>
    `/${what}/${encodeURIComponent(id)}${rest}`;

  return {
    getBoard: () => call('', KitchenBoardSchema),
    setMade: ({ lineId, made }) => call(one('lines', lineId), KitchenBoardSchema, 'POST', { made }),
    step: ({ orderId, to }) =>
      call(one('orders', orderId, '/step'), KitchenBoardSchema, 'POST', { to }),
    undo: ({ orderId }) => call(one('orders', orderId, '/undo'), KitchenBoardSchema, 'POST'),
    listItems: () => call('/items', z.array(BoardItemSchema)),
    setSoldOut: ({ itemId, ...input }) =>
      call(one('items', itemId, '/sold-out'), BoardItemSchema, 'PUT', input),
  };
}
