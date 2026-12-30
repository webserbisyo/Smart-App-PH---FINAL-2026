// Vouchers on NestJS (T241). Same rows as docs/api.md "Vouchers"; the shop comes from the login, never from the address (T34).
import { MemberVouchersSchema, OwnerVouchersSchema, type OwnerVouchers } from '@smartapp/core';
import type { z } from 'zod';
import { fetchApi } from '../../api-client';
import type { OwnerVouchersAdapter } from '../types';

export interface ApiOwnerVouchersOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

export function createApiOwnerVouchersAdapter({
  baseUrl,
  getToken,
}: ApiOwnerVouchersOptions): OwnerVouchersAdapter {
  const call = async <T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    schema: z.ZodType<T>,
    body?: object,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}/owner/vouchers${path}`, schema, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  };
  const page = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path = '', body?: object) =>
    call<OwnerVouchers>(method, path, OwnerVouchersSchema, body);
  const one = (id: string) => `/${encodeURIComponent(id)}`;

  return {
    listVouchers: () => page('GET'),
    listReady: () => call('GET', '/ready', MemberVouchersSchema),
    createVoucher: ({ input }) => page('POST', '', input),
    changeVoucher: ({ id, input }) => page('PUT', one(id), input),
    turnVoucher: ({ id, on }) => page('POST', `${one(id)}/turn`, { on }),
    removeVoucher: ({ id }) => page('DELETE', one(id)),
  };
}
