// The members' 6-digit email code through NestJS (launch phase 6, D2). The member's session rides in its own
// cookie (sa_member_*), separate from the owner's.
import {
  MemberAccountSchema,
  MyLoginSchema,
  PinLoginResultSchema,
  SendCodeResultSchema,
} from '@smartapp/core';
import { z } from 'zod';
import { fetchApi } from '../../api-client';
import type { CustomerAuthAdapter } from '../types';

const VerifiedSchema = z.object({ email: z.string() });
const OkSchema = z.object({ ok: z.literal(true) });

export function createApiCustomerAuthAdapter(baseUrl: string): CustomerAuthAdapter {
  const send = <T>(
    path: string,
    schema: z.ZodType<T>,
    body: unknown,
    method: 'POST' | 'PUT' = 'POST',
  ) =>
    fetchApi(`${baseUrl}${path}`, schema, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const post = <T>(path: string, schema: z.ZodType<T>, body: unknown) =>
    send(`/auth/member${path}`, schema, body);
  // A PIN belongs to one shop's card (T216), so these ride under the shop's address.
  const pin = (slug: string) => `/s/${encodeURIComponent(slug)}/pin`;
  const me = (slug: string) => `/s/${encodeURIComponent(slug)}/me`;
  return {
    sendCustomerCode: ({ email }) => post('/code', SendCodeResultSchema, { email }),
    verifyCustomerCode: ({ email, code }) => post('/verify', VerifiedSchema, { email, code }),
    loginWithPin: ({ slug, ...body }) => send(`${pin(slug)}/login`, PinLoginResultSchema, body),
    setUpPin: ({ slug, ...body }) => send(`${pin(slug)}/setup`, MemberAccountSchema, body),
    getMyLogin: ({ slug }) => fetchApi(`${baseUrl}${me(slug)}/login`, MyLoginSchema),
    saveMyDetails: ({ slug, ...body }) =>
      send(`${me(slug)}/details`, MemberAccountSchema, body, 'PUT'),
    saveMyEmail: ({ slug, ...body }) => send(`${me(slug)}/email`, MemberAccountSchema, body, 'PUT'),
    saveMyPin: ({ slug, ...body }) => send(`${me(slug)}/pin`, OkSchema, body, 'PUT'),
    signOutCustomer: async () => {
      await post('/sign-out', OkSchema, {});
    },
  };
}
