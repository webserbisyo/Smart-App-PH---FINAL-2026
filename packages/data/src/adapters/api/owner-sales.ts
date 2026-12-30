// The Sales page on NestJS (T233). Same rows as docs/api.md "Sales"; the shop comes from the login, never from the
// address (T34).
import {
  ItemCostSchema,
  SalesDataSchema,
  SalesExportSchema,
  SalesWeekSchema,
} from '@smartapp/core';
import { z } from 'zod';
import { fetchApi } from '../../api-client';
import type { OwnerSalesAdapter } from '../types';

export interface ApiOwnerSalesOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

const CostsSchema = z.array(ItemCostSchema);

export function createApiOwnerSalesAdapter({
  baseUrl,
  getToken,
}: ApiOwnerSalesOptions): OwnerSalesAdapter {
  const ask = async <T>(
    path: string,
    schema: z.ZodType<T>,
    send?: { method: 'POST' | 'PUT'; body: object },
  ): Promise<T> => {
    const token = await getToken();
    const auth = token ? { Authorization: `Bearer ${token}` } : {};
    return fetchApi(
      `${baseUrl}/owner/sales${path}`,
      schema,
      send
        ? {
            method: send.method,
            headers: { 'Content-Type': 'application/json', ...auth },
            body: JSON.stringify(send.body),
          }
        : { headers: auth },
    );
  };

  return {
    getSales: ({ from, to }) =>
      ask(`?${new URLSearchParams({ from, to }).toString()}`, SalesDataSchema),
    getSalesWeek: () => ask('/week', SalesWeekSchema),
    saveGoal: (body) => ask('/goal', SalesWeekSchema, { method: 'PUT', body }),
    getCosts: () => ask('/costs', CostsSchema),
    saveCosts: (body) => ask('/costs', CostsSchema, { method: 'PUT', body }),
    makeSalesFile: (body) => ask('/export', SalesExportSchema, { method: 'POST', body }),
  };
}
