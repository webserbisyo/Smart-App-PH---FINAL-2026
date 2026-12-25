import type { Page, Route } from '@playwright/test';
import { SIGNUP_BASE } from './signup.config.js';

// The API and Meta as the sign-up page sees them (T215), kept in memory for one test.

export const CODE = '123456';
type Json = Record<string, unknown>;

export interface FakeState {
  /** What the browser's pixel was told: [event name, event id]. */
  pixel: [string, string][];
  /** Every call to our API, oldest first. */
  calls: { path: string; body: Json }[];
  leads: Set<string>;
  shop: Json | null;
  session: Json | null;
  /** The next answers to fail, by path. */
  failNext: Map<string, { status: number; code: string }>;
}

const asJson = (value: unknown): Json =>
  typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value)) : {};

export function sessionFor(email: string, extra: Json = {}): Json {
  return {
    userId: 'user-1',
    email,
    fullName: null,
    isAdmin: false,
    demoOwner: false,
    needsPassword: true,
    adminStep: null,
    ...extra,
  };
}

const ONBOARDING = {
  stage: 'setting_up',
  askedAt: null,
  liveAt: null,
  steps: ['items', 'look', 'hours', 'payments'].map((step) => ({ step, done: false })),
  ownerSteps: ['name', 'city', 'password'].map((step) => ({ step, done: false })),
  facebook: false,
  helpedNow: false,
};

// Meta's script, faked: it takes over the queue like the real one and tells the test.
const FBEVENTS = `(() => {
  const f = window.fbq;
  f.callMethod = (...a) => { if (a[0] === 'track') window.__pixelSaid(a[1], a[3].eventID); };
  while (f.queue.length) f.callMethod(...f.queue.shift());
  document.cookie = '_fbp=fb.1.1700000000000.1234567890; path=/';
})();`;

export async function fakeWorld(page: Page, start: Partial<FakeState> = {}): Promise<FakeState> {
  const state: FakeState = {
    pixel: [],
    calls: [],
    leads: new Set(),
    shop: null,
    session: null,
    failNext: new Map(),
    ...start,
  };
  await page.exposeFunction('__pixelSaid', (name: string, id: string) => {
    state.pixel.push([name, id]);
  });
  // Nothing leaves this machine: only our own dev server and the two fakes below.
  await page.route(
    (url) => url.origin !== SIGNUP_BASE && url.protocol.startsWith('http'),
    (route) =>
      route.request().url().startsWith('https://connect.facebook.net/')
        ? route.fulfill({ contentType: 'text/javascript', body: FBEVENTS })
        : route.abort(),
  );
  await page.route(`${SIGNUP_BASE}/__api/**`, (route) => answer(route, state));
  return state;
}

async function answer(route: Route, state: FakeState): Promise<void> {
  const request = route.request();
  const path = new URL(request.url()).pathname.replace('/__api', '');
  const body = request.method() === 'GET' ? {} : asJson(request.postDataJSON());
  const ok = (json: unknown, status = 200) => route.fulfill({ status, json });
  const no = (status: number, code: string) =>
    route.fulfill({ status, json: { status, code, message: code } });
  state.calls.push({ path, body });
  const failing = state.failNext.get(path);
  if (failing) {
    state.failNext.delete(path);
    return no(failing.status, failing.code);
  }
  const email = String(body['email'] ?? '');
  const sent = {
    sentAt: new Date().toISOString(),
    resendAt: new Date(Date.now() + 1000).toISOString(),
    devCode: null,
  };
  switch (path) {
    case '/auth/session':
      return ok({ session: state.session });
    case '/track':
      return ok({ ok: true });
    case '/signup/leads': {
      const isNew = !state.leads.has(email) && body['leadSent'] !== true;
      state.leads.add(email);
      return ok({ leadId: `lead-${email}`, isNew }, 201);
    }
    case '/auth/sign-up':
    case '/auth/sign-up/resend':
      return ok(sent);
    case '/auth/sign-up/verify':
      if (body['code'] !== CODE) return no(400, 'invalid_code');
      state.session = sessionFor(email);
      return ok(state.session);
    case '/owner/shop':
      return ok({ shop: state.shop });
    case '/signup/shop': {
      if (state.shop) return no(409, 'already_has_shop');
      const shop = asJson(body['shop']);
      state.shop = {
        id: 'shop-1',
        slug: 'kanto-smash',
        name: shop['shopName'],
        kind: shop['kind'],
        stage: 'setting_up',
        isDemo: false,
      };
      return ok(ONBOARDING, 201);
    }
    case '/owner/onboarding':
      return ok(ONBOARDING);
    default:
      return no(404, 'not_found');
  }
}

/** The bodies sent to one address. */
export const sentTo = (state: FakeState, path: string) =>
  state.calls.filter((c) => c.path === path).map((c) => c.body);

/** The ids the server heard for one event: its own step for Lead and CompleteRegistration, /track for the rest. */
export function serverIds(state: FakeState, name: string): unknown[] {
  if (name === 'CompleteRegistration')
    return sentTo(state, '/signup/shop').map((b) => b['eventId']);
  if (name === 'Lead') return sentTo(state, '/signup/leads').map((b) => b['eventId']);
  return sentTo(state, '/track')
    .filter((b) => b['name'] === name)
    .map((b) => b['eventId']);
}

export const pixelIds = (state: FakeState, name: string) =>
  state.pixel.filter(([n]) => n === name).map(([, id]) => id);
