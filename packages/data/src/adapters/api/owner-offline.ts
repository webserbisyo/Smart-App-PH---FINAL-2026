// Offline New order on NestJS (T177, T178): part of the Orders area. The shop comes from the owner's login,
// so the slug the screen passes is not sent (T34).
import {
  ArmedDeviceSchema,
  errorWords,
  OfflineDevicesSchema,
  OfflinePackSchema,
  OfflineUploadAnswerSchema,
} from '@smartapp/core';
import { z } from 'zod';
import { ApiRequestError, fetchApi } from '../../api-client';
import type { OwnerOfflineAdapter } from '../types';

export interface ApiOwnerOfflineOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
}

const RevokedSchema = z.object({ revokedAt: z.string().nullable() });

export function createApiOwnerOfflineAdapter({
  baseUrl,
  getToken,
}: ApiOwnerOfflineOptions): OwnerOfflineAdapter {
  const call = async <T>(
    path: string,
    schema: z.ZodType<T>,
    method: 'GET' | 'POST' = 'GET',
    body?: unknown,
  ): Promise<T> => {
    const token = await getToken();
    return fetchApi(`${baseUrl}${path}`, schema, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };

  return {
    listOfflineDevices: () => call('/owner/offline/devices', OfflineDevicesSchema),
    armOfflineDevice: ({ device }) =>
      call('/owner/offline/devices', ArmedDeviceSchema, 'POST', device),
    revokeOfflineDevice: ({ id }) =>
      call(`/owner/offline/devices/${encodeURIComponent(id)}/revoke`, RevokedSchema, 'POST', {}),
    getOfflinePack: ({ deviceId }) =>
      call(`/owner/offline/pack?deviceId=${encodeURIComponent(deviceId)}`, OfflinePackSchema),
    sendOfflineSale: ({ sale }) =>
      call('/owner/orders/offline', OfflineUploadAnswerSchema, 'POST', sale),
    // 204 with no body: a plain fetch; a failed heartbeat only means the next one says the same.
    offlineHeartbeat: async ({ beat }) => {
      const token = await getToken();
      const res = await fetch(`${baseUrl}/owner/offline/heartbeat`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-smartapp': '1',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(beat),
      });
      if (!res.ok) {
        throw new ApiRequestError({
          status: res.status,
          code: 'unknown',
          message: errorWords('unknown'),
        });
      }
    },
  };
}
