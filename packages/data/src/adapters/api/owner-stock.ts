// Stock counts on NestJS (T235). Same rows as docs/api.md "Stock counts"; the shop and the person come from the login.
import { StockBookSchema, type StockBook } from '@smartapp/core';
import { fetchApi, sendOnce } from '../../api-client';
import type { OwnerStockAdapter } from '../types';

export interface ApiOwnerStockOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerStockAdapter({
  baseUrl,
  getToken,
}: ApiOwnerStockOptions): OwnerStockAdapter {
  const authHeaders = async (): Promise<Record<string, string>> => {
    const token = await getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  };
  // Sent with a request key: a delivery added twice by a bad connection would be a wrong shelf.
  const post = async (path: string, body: object, requestKey?: string): Promise<StockBook> =>
    fetchApi(`${baseUrl}/owner/stock/${path}`, StockBookSchema, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
        ...sendOnce(requestKey),
      },
      body: JSON.stringify(body),
    });

  return {
    getStock: async () =>
      fetchApi(`${baseUrl}/owner/stock`, StockBookSchema, { headers: await authHeaders() }),
    countStock: ({ requestKey, ...input }) => post('count', input, requestKey),
    addStock: ({ requestKey, ...input }) => post('add', input, requestKey),
    stopStock: (input) => post('stop', input),
  };
}
