// Dev-only scenario switch (decision T26): slow, error, empty, offline, closed, no stamp card and member
// states on any page.
// Production builds never load this module: the storefront imports it dynamically behind a NODE_ENV
// check, so neither its code nor its source text ships.
import { manilaDate, manilaToDate } from '@smartapp/core';
import {
  DEFAULT_SCENARIO,
  DemoCustomerStateEnum,
  getMockScenario,
  MockScenarioSchema,
  replaceScenario,
  type MockScenario,
} from './scenario-state';

export * from './scenario-state';

// Bundlers replace process.env.NODE_ENV and SMARTAPP_PREVIEW at build time (Next and Vite), so the sample-data
// tools ship only in development and preview builds and drop out of live builds (decision T100).
declare const process: {
  env: { NODE_ENV?: string | undefined; SMARTAPP_PREVIEW?: string | undefined };
};

function sessionKey(): string {
  return 'smartapp:mock-scenario';
}

export function setMockScenario(patch: Partial<MockScenario>): MockScenario {
  if (process.env.NODE_ENV === 'production' && process.env.SMARTAPP_PREVIEW !== '1')
    return getMockScenario();
  const current = MockScenarioSchema.parse({ ...getMockScenario(), ...patch });
  try {
    if (typeof window !== 'undefined')
      window.sessionStorage.setItem(sessionKey(), JSON.stringify(current));
  } catch {
    // Session storage blocked: the scenario lasts until reload.
  }
  replaceScenario(current);
  return current;
}

/** Restores the scenario saved in this tab (dev only). */
export function loadMockScenario(): MockScenario {
  if (process.env.NODE_ENV === 'production' && process.env.SMARTAPP_PREVIEW !== '1')
    return getMockScenario();
  try {
    const raw = typeof window !== 'undefined' ? window.sessionStorage.getItem(sessionKey()) : null;
    const parsed = raw ? MockScenarioSchema.safeParse(JSON.parse(raw)) : null;
    if (parsed?.success) replaceScenario(parsed.data);
  } catch {
    // Ignore a broken or blocked session value.
  }
  return getMockScenario();
}

export interface UrlScenario {
  scenario: Partial<MockScenario>;
  // ?mock=basket: fill the basket with 3 demo lines (screens built before the menu).
  fillBasket: boolean;
}

// ?mock=home-quiet: 5:30 AM Manila today, before the demo shops open.
const QUIET_MORNING = '05:30';

const MOCK_VALUES = [
  'slow',
  'error',
  'empty',
  'offline',
  'closed',
  'nocard',
  'basket',
  'orders-rush',
  'orders-empty',
  'orders-trickle',
  'plan-trial',
  'plan-due',
  'plan-overdue',
  'plan-paused',
  'plan-checking',
  'plan-held',
  'plan-rejected',
  'pro-open',
  'pro-checking',
  'pro',
  'pro-leaving',
  'pro-fresh',
  'pro-new',
  'pro-ask',
  'pro-ask-no',
  'pro-ask-quiet',
  'pro-offline',
  'storage-full',
  'export-fail',
  'stage-setting-up',
  'stage-asked',
  'home-quiet',
  'home-new',
  'home-closed',
  'home-error',
  'home-slow',
  'offline-sales',
  'none',
] as const;

const ASKS = { 'pro-ask': 'waiting', 'pro-ask-no': 'no', 'pro-ask-quiet': 'quiet' } as const;

/** Reads `?mock=`, `?as=` and `?now=`. Only parses; the caller applies it with setMockScenario in dev builds. */
export function parseMockScenario(params: URLSearchParams): UrlScenario {
  const out: UrlScenario = { scenario: {}, fillBasket: false };
  const mock = params.get('mock');
  const match = MOCK_VALUES.find((v) => v === mock);
  switch (match) {
    case 'slow':
      out.scenario.latency = 'slow';
      break;
    case 'error':
      out.scenario.fail = 'all';
      break;
    case 'empty':
      out.scenario.empty = true;
      break;
    case 'offline':
      out.scenario.offline = true;
      break;
    case 'closed':
      out.scenario.closed = true;
      break;
    case 'nocard':
      out.scenario.noCard = true;
      break;
    case 'basket':
      out.fillBasket = true;
      break;
    case 'orders-rush':
      out.scenario.ordersMode = 'rush';
      break;
    case 'orders-empty':
      out.scenario.ordersMode = 'empty';
      break;
    case 'orders-trickle':
      out.scenario.ordersMode = 'trickle';
      break;
    case 'plan-trial':
      out.scenario.plan = 'trial';
      break;
    case 'plan-due':
      out.scenario.plan = 'due';
      break;
    case 'plan-overdue':
      out.scenario.plan = 'overdue';
      break;
    case 'plan-paused':
      out.scenario.plan = 'paused';
      break;
    case 'offline-sales':
      out.scenario.offlineSales = true;
      break;
    case 'plan-checking':
      out.scenario.plan = 'checking';
      break;
    case 'plan-held':
      out.scenario.plan = 'held';
      break;
    case 'plan-rejected':
      out.scenario.plan = 'rejected';
      break;
    case 'pro-open':
    case 'pro-checking':
    case 'pro':
    case 'pro-leaving':
    case 'pro-fresh':
      out.scenario.plan = match;
      break;
    // A new shop that starts on Pro (T226).
    case 'pro-new':
      out.scenario.plan = 'pro';
      out.scenario.empty = true;
      break;
    // A yes for big money (T230): a question waits; the manager says no; nobody answers.
    case 'pro-ask':
    case 'pro-ask-no':
    case 'pro-ask-quiet':
      out.scenario.plan = 'pro';
      out.scenario.ask = ASKS[match];
      break;
    // Sells without internet, on Pro: a discount can be given (T248).
    case 'pro-offline':
      out.scenario.plan = 'pro';
      out.scenario.offlineSales = true;
      break;
    case 'storage-full':
      out.scenario.storage = 'full';
      break;
    case 'export-fail':
      out.scenario.exportFails = true;
      break;
    // Going live (T89): the owner's shop still setting up, or waiting for the founder.
    case 'stage-setting-up':
      out.scenario.stage = 'setting_up';
      break;
    case 'stage-asked':
      out.scenario.stage = 'asked';
      break;
    // Home (T69): a quiet morning before any shop opens, a new shop, closed today, a failed read, slow.
    case 'home-quiet':
      out.scenario.ordersMode = 'empty';
      out.scenario.now = manilaToDate(manilaDate(new Date()), QUIET_MORNING).toISOString();
      break;
    case 'home-new':
      out.scenario.empty = true;
      break;
    case 'home-closed':
      out.scenario.closed = true;
      break;
    case 'home-error':
      out.scenario.fail = 'home';
      break;
    case 'home-slow':
      out.scenario.latency = 'slow';
      break;
    case 'none':
      Object.assign(out.scenario, { ...DEFAULT_SCENARIO });
      break;
    default:
      break;
  }
  const as = DemoCustomerStateEnum.safeParse(params.get('as'));
  if (as.success) out.scenario.as = as.data;
  const nowParam = params.get('now');
  if (nowParam) {
    const t = new Date(nowParam);
    if (!Number.isNaN(t.getTime())) out.scenario.now = t.toISOString();
  }
  return out;
}

/** Applies the URL scenario in a dev build with mock data; a no-op otherwise (and dropped from production). */
export function readMockScenarioFromUrl(
  params: URLSearchParams,
  dataSource: string,
): UrlScenario | null {
  if (process.env.NODE_ENV === 'production' && process.env.SMARTAPP_PREVIEW !== '1') return null;
  if (dataSource !== 'mock') return null;
  const parsed = parseMockScenario(params);
  if (Object.keys(parsed.scenario).length > 0) {
    const reset = params.has('mock')
      ? {
          latency: 'normal' as const,
          fail: null,
          empty: false,
          offline: false,
          closed: false,
          noCard: false,
          ordersMode: 'default' as const,
          plan: 'default' as const,
          storage: 'default' as const,
          exportFails: false,
          offlineSales: false,
          ask: 'yes' as const,
          now: null,
        }
      : {};
    setMockScenario({ ...reset, ...parsed.scenario });
  }
  return parsed;
}

let trickleCallback: (() => void) | null = null;
let trickleTimer: ReturnType<typeof setInterval> | null = null;

export function registerTrickleHandler(handler: () => void): () => void {
  trickleCallback = handler;
  return () => {
    if (trickleCallback === handler) trickleCallback = null;
  };
}

export function ordersRush(): MockScenario {
  return setMockScenario({ ordersMode: 'rush' });
}

export function ordersEmpty(): MockScenario {
  return setMockScenario({ ordersMode: 'empty' });
}

export function ordersTrickle(on = true): MockScenario {
  if (trickleTimer) {
    clearInterval(trickleTimer);
    trickleTimer = null;
  }
  if (on && typeof window !== 'undefined') {
    trickleTimer = setInterval(() => {
      trickleCallback?.();
    }, 20_000);
  }
  return setMockScenario({ ordersMode: on ? 'trickle' : 'default' });
}
