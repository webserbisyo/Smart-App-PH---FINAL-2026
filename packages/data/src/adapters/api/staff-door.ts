// The staff login through NestJS `/staff` (docs/api.md "Staff login", T227).
import { StaffDoorSchema } from '@smartapp/core';
import { fetchApi } from '../../api-client';
import type { StaffDoorClient } from '../../staff-door';

export function createApiStaffDoor(baseUrl: string): StaffDoorClient {
  const post = (path: string, body: object = {}) =>
    fetchApi(`${baseUrl}/staff${path}`, StaffDoorSchema, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  return {
    door: () => fetchApi(`${baseUrl}/staff/door`, StaffDoorSchema),
    login: (input) => post('/login', input),
    setPin: (input) => post('/pin', input),
    lock: () => post('/lock'),
    openLink: (input) => post('/link', input),
  };
}
