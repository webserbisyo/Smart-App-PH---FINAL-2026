// The dev scenario that mocks and hooks read (decision T26). Only scenario.ts, which production
// builds never load, can change it.
import { z } from 'zod';
import { IsoDateTimeSchema } from '@smartapp/core';

// Bundlers replace process.env.NODE_ENV and SMARTAPP_PREVIEW at build time (Next and Vite), so the sample-data
// tools ship only in development and preview builds and drop out of live builds (decision T100).
declare const process: {
  env: { NODE_ENV?: string | undefined; SMARTAPP_PREVIEW?: string | undefined };
};

export const MOCK_AREAS = [
  'storefront',
  'orders',
  'account',
  'auth',
  'catalog',
  'members',
  'settings',
  'home',
  'team',
  'editor',
  'platform',
  'all',
] as const;
// Settings demo states (T66, T67): the plan's place in its month, and a full storage.
// T140: a payment waiting for the check, paused but held open by one, and a rejected payment.
export const MOCK_PLAN_STATES = [
  'default',
  'trial',
  'due',
  'overdue',
  'paused',
  'checking',
  'held',
  'rejected',
  // T225: a shop that may move to Pro, its payment waiting, on Pro, and on Pro until its paid days end. T233: on Pro
  // since a moment ago, with its past sales, and no team or item costs yet.
  'pro-open',
  'pro-checking',
  'pro',
  'pro-leaving',
  'pro-fresh',
] as const;
export const MOCK_STORAGE_STATES = ['default', 'full'] as const;
// Who answers a cashier's question on sample data (T230): the manager after a few seconds, with a no, or nobody.
// `waiting`: a question waits for the owner right now.
export const MOCK_ASK_STATES = ['yes', 'no', 'quiet', 'waiting'] as const;
export const DEMO_CUSTOMER_STATES = [
  'guest',
  'member',
  'member-ready',
  'member-pending',
  'member-capped',
  'member-points',
] as const;
export const DemoCustomerStateEnum = z.enum(DEMO_CUSTOMER_STATES);
export type DemoCustomerState = z.infer<typeof DemoCustomerStateEnum>;

export const MockScenarioSchema = z.object({
  latency: z.enum(['none', 'normal', 'slow']),
  fail: z.enum(MOCK_AREAS).nullable(),
  empty: z.boolean(),
  offline: z.boolean(),
  closed: z.boolean(),
  // The shop has no stamp card yet (decision R25).
  noCard: z.boolean(),
  now: IsoDateTimeSchema.nullable(),
  as: DemoCustomerStateEnum.nullable(),
  ordersMode: z.enum(['default', 'rush', 'empty', 'trickle']).default('default'),
  plan: z.enum(MOCK_PLAN_STATES).default('default'),
  storage: z.enum(MOCK_STORAGE_STATES).default('default'),
  // The next export fails, so the screen's failed state can be seen.
  exportFails: z.boolean().default(false),
  // The owner's shop stage (T89): live by default.
  stage: z.enum(['live', 'setting_up', 'asked']).default('live'),
  // Offline New order is on for the sample shop (T180), so its screens can be seen on sample data.
  offlineSales: z.boolean().default(false),
  ask: z.enum(MOCK_ASK_STATES).default('yes'),
});
export type MockScenario = z.infer<typeof MockScenarioSchema>;

export const DEFAULT_SCENARIO: MockScenario = {
  latency: 'normal',
  fail: null,
  empty: false,
  offline: false,
  closed: false,
  noCard: false,
  now: null,
  as: null,
  ordersMode: 'default',
  plan: 'default',
  storage: 'default',
  exportFails: false,
  stage: 'live',
  offlineSales: false,
  ask: 'yes',
};

let current: MockScenario = DEFAULT_SCENARIO;
const listeners = new Set<() => void>();

export function isDevMock(dataSource: string): boolean {
  return (
    (process.env.NODE_ENV !== 'production' || process.env.SMARTAPP_PREVIEW === '1') &&
    dataSource === 'mock'
  );
}

export function getMockScenario(): MockScenario {
  return current;
}

export function subscribeMockScenario(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Used by the dev-only writer in scenario.ts. */
export function replaceScenario(next: MockScenario): void {
  current = next;
  for (const listener of listeners) listener();
}
