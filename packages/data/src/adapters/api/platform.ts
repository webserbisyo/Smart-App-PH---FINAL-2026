// Super Admin for NestJS (T88 to T92). Same rows as docs/api.md "Super Admin". Every route checks the
// platform admin flag on the login; anyone else gets Not found (rule 12).
import {
  AdminInboxSchema,
  AdminLeadSchema,
  AdminPaymentListSchema,
  AdminShopDetailSchema,
  AdminShopListSchema,
  AdminTodaySchema,
  PlatformSetupSchema,
  UploadResultSchema,
  ConfirmUploadResultSchema,
  SupportEndSchema,
  SupportSessionSchema,
  TrackingSummarySchema,
  AdminOfflineDevicesSchema,
} from '@smartapp/core';
import { z } from 'zod';
import { fetchApi, sendOnce } from '../../api-client';
import type { PlatformAdapter, RequestKeyed } from '../types';

export interface ApiPlatformOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

const OkSchema = z.object({ ok: z.literal(true) });

export function createApiPlatformAdapter({
  baseUrl,
  getToken,
}: ApiPlatformOptions): PlatformAdapter {
  const call = async <T>(
    path: string,
    schema: z.ZodType<T>,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    body?: unknown,
    requestKey?: string,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}/admin${path}`, schema, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // The same key from a second tap or a retry answers the first result (T134, audit S6).
        ...sendOnce(requestKey),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  // The key rides in the header, never in the body.
  const keyed = <T extends RequestKeyed>(input: T): [Omit<T, 'requestKey'>, string | undefined] => {
    const { requestKey, ...body } = input;
    return [body, requestKey];
  };
  const shop = (id: string) => `/shops/${encodeURIComponent(id)}`;

  return {
    getAdminToday: () => call('/today', AdminTodaySchema, 'GET'),
    listAdminShops: ({ filter, q, test }) =>
      call(
        `/shops?filter=${encodeURIComponent(filter)}&q=${encodeURIComponent(q ?? '')}${test ? '&test=1' : ''}`,
        AdminShopListSchema,
        'GET',
      ),
    getAdminShop: ({ shopId }) => call(shop(shopId), AdminShopDetailSchema, 'GET'),
    getAdminInbox: () => call('/messages', AdminInboxSchema, 'GET'),
    markBillingSeen: ({ shopId }) => call(`${shop(shopId)}/seen`, OkSchema, 'POST', {}),
    listLeads: () => call('/leads', z.array(AdminLeadSchema), 'GET'),
    markLeadContacted: ({ leadId }) =>
      call(`/leads/${encodeURIComponent(leadId)}/contacted`, AdminLeadSchema, 'POST', {}),
    approveGoLive: ({ shopId, requestKey }) =>
      call(`${shop(shopId)}/approve`, AdminShopDetailSchema, 'POST', {}, requestKey),
    notYetGoLive: (input) => {
      const [body, key] = keyed(input);
      return call(`${shop(input.shopId)}/not-yet`, AdminShopDetailSchema, 'POST', body, key);
    },
    reviewPlanPayment: (input) => {
      const [body, key] = keyed(input);
      return call(
        `${shop(input.shopId)}/payments/${encodeURIComponent(input.paymentId)}/review`,
        AdminShopDetailSchema,
        'POST',
        body,
        key,
      );
    },
    voidPlanPayment: (input) => {
      const [body, key] = keyed(input);
      return call(
        `${shop(input.shopId)}/payments/${encodeURIComponent(input.paymentId)}/void`,
        AdminShopDetailSchema,
        'POST',
        { reason: body.reason },
        key,
      );
    },
    undoPlanApproval: (input) =>
      call(
        `${shop(input.shopId)}/payments/${encodeURIComponent(input.paymentId)}/undo`,
        AdminShopDetailSchema,
        'POST',
        {},
      ),
    setTestShop: (input) =>
      call(`${shop(input.shopId)}/test`, AdminShopDetailSchema, 'PUT', { isTest: input.isTest }),
    setOfflineSales: (input) =>
      call(`${shop(input.shopId)}/offline`, AdminShopDetailSchema, 'PUT', { on: input.on }),
    setShopPlan: (input) =>
      call(`${shop(input.shopId)}/plan`, AdminShopDetailSchema, 'PUT', { tier: input.tier }),
    setShopLink: (input) =>
      call(`${shop(input.shopId)}/link`, AdminShopDetailSchema, 'PUT', { slug: input.slug }),
    testPlan: (input) =>
      call(`${shop(input.shopId)}/test-plan`, AdminShopDetailSchema, 'POST', {
        action: input.action,
      }),
    recordPlanPayment: (input) => {
      const [body, key] = keyed(input);
      return call(`${shop(input.shopId)}/payments`, AdminShopDetailSchema, 'POST', body, key);
    },
    extendPlan: (input) => {
      const [body, key] = keyed(input);
      return call(`${shop(input.shopId)}/extra-days`, AdminShopDetailSchema, 'POST', body, key);
    },
    sendPlanReminder: ({ shopId }) =>
      call(`${shop(shopId)}/reminder`, AdminShopDetailSchema, 'POST', {}),
    sendOwnerCode: ({ shopId }) =>
      call(`${shop(shopId)}/owner-code`, AdminShopDetailSchema, 'POST', {}),
    sendBillingNote: (input) =>
      call(`${shop(input.shopId)}/notes`, AdminShopDetailSchema, 'POST', input),
    closeShop: (input) => {
      const [body, key] = keyed(input);
      return call(`${shop(input.shopId)}/close`, AdminShopDetailSchema, 'POST', body, key);
    },
    reopenShop: ({ shopId, requestKey }) =>
      call(`${shop(shopId)}/reopen`, AdminShopDetailSchema, 'POST', {}, requestKey),
    deleteShop: (input) => call(shop(input.shopId), OkSchema, 'DELETE', input),
    createClientShop: (input) => call('/shops', AdminShopDetailSchema, 'POST', input),
    startSupport: (input) => call('/support', SupportSessionSchema, 'POST', input),
    endSupport: () => call('/support/end', SupportEndSchema, 'POST', {}),
    listAdminPayments: ({ view }) =>
      call(`/payments?view=${encodeURIComponent(view)}`, AdminPaymentListSchema, 'GET'),
    listOfflineDevices: () => call('/offline/devices', AdminOfflineDevicesSchema, 'GET'),
    getTracking: () => call('/tracking', TrackingSummarySchema, 'GET'),
    setTracking: (input) => call('/tracking', TrackingSummarySchema, 'PUT', input),
    retryTrackEvents: () => call('/tracking/retry', TrackingSummarySchema, 'POST', {}),
    sendTestEvent: () => call('/tracking/test', TrackingSummarySchema, 'POST', {}),
    getPlatformSetup: () => call('/setup', PlatformSetupSchema, 'GET'),
    savePlatformSetup: (input) => call('/setup', PlatformSetupSchema, 'PUT', input),
    createSetupQrUpload: (input) => call('/setup/qr', UploadResultSchema, 'POST', input),
    confirmSetupQr: (input) => call('/setup/qr/confirm', ConfirmUploadResultSchema, 'POST', input),
  };
}
