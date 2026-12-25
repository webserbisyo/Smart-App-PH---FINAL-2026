import { defineConfig } from '@playwright/test';

// Sign up in a real browser (T215): `pnpm --filter @smartapp/tooling e2e:signup`. The dashboard runs as a dev
// server whose API address is its own `/__api`, answered by the test (signup.fake.ts), and Meta's script is a
// fake: no sign-up, code or event ever leaves this machine. macOS 12: PLAYWRIGHT_CHANNEL=chrome.
export const SIGNUP_PORT = 5391;
export const SIGNUP_BASE = `http://localhost:${SIGNUP_PORT}`;

const channel = process.env.PLAYWRIGHT_CHANNEL;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: '.',
  testMatch: ['signup.e2e.ts'],
  outputDir: '../test-results/signup-runs',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: 2,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: SIGNUP_BASE,
    viewport: { width: 390, height: 844 },
    ...(channel ? { channel } : {}),
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
    trace: 'off',
  },
  webServer: {
    command: `pnpm --filter @smartapp/dashboard exec vite --port ${SIGNUP_PORT} --strictPort`,
    url: SIGNUP_BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_API_URL: `${SIGNUP_BASE}/__api`,
      VITE_STOREFRONT_URL: 'http://localhost:3000',
      VITE_SAMPLES_URL: '',
      VITE_SHOP_DOMAIN: '',
      VITE_DATA_SOURCE: 'mock',
      VITE_API_AREAS: 'ownerAuth,onboarding',
      VITE_APP_ENV: 'development',
      // A made-up dataset id: the script it asks for is the test's own.
      VITE_META_PIXEL_ID: '1234567890',
      VITE_MESSENGER_URL: 'https://m.me/smartappph',
    },
  },
});
