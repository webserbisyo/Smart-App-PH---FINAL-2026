import { expect, test, type Page } from '@playwright/test';
import { SCAN_PORTS } from './ui-scan.ports.js';

// Offline New order's app shell (T179, blueprint 6.5), on the preview dashboard: a phone turned on for offline
// sales opens the dashboard with no signal; every other phone keeps the worker exactly as before (no saved
// files, no page loads answered).
const BASE = `http://127.0.0.1:${SCAN_PORTS.dashboard}`;
const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

async function enterSample(page: Page): Promise<void> {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  if (new URL(page.url()).pathname.startsWith('/login')) {
    await page.getByText('Look around with sample data').click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'));
    await page.waitForLoadState('networkidle');
  }
}

async function registerWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    if (!(await navigator.serviceWorker.getRegistration('/'))) {
      await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
    }
    await navigator.serviceWorker.ready;
  });
}

for (const size of SIZES) {
  test.describe(`offline shell at ${size.width}`, () => {
    test.use({ viewport: size });

    test('a phone not selling offline: the worker saves nothing and answers no page load', async ({
      page,
      context,
    }) => {
      await enterSample(page);
      await registerWorker(page);
      await page.reload({ waitUntil: 'networkidle' });
      expect(await page.evaluate(() => caches.keys())).toEqual([]);
      await context.setOffline(true);
      const opened = await page
        .goto(`${BASE}/orders`, { timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      expect(opened).toBe(false);
    });

    test('a phone selling offline opens Home and Orders with no signal, and turning off drops the files', async ({
      page,
      context,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await enterSample(page);
      await registerWorker(page);
      const saved = await page.evaluate(
        () =>
          new Promise<unknown>((resolve) => {
            navigator.serviceWorker.addEventListener('message', (e: MessageEvent<unknown>) => {
              const data = e.data;
              if (typeof data === 'object' && data !== null && 'ok' in data) resolve(data.ok);
            });
            void navigator.serviceWorker.ready.then((r) =>
              r.active?.postMessage({ type: 'smartapp:offline-shell-on' }),
            );
          }),
      );
      expect(saved).toBe(true);
      const names = await page.evaluate(() => caches.keys());
      expect(names).toContain('smartapp-offline-armed');
      expect(names.some((n) => n.startsWith('smartapp-shell-'))).toBe(true);

      await page.reload({ waitUntil: 'networkidle' });
      await context.setOffline(true);
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Smart App PH').or(page.getByText('Home')).first()).toBeVisible();
      // Wait for the whole page load, so no navigation is still running when the phone comes back online.
      await page.goto(`${BASE}/orders`, { waitUntil: 'load' });
      // The Orders page's own files come from the saved shell: no part failed, so the router never reloaded.
      await page.waitForTimeout(1500);
      await expect(page.getByText('This page didn’t load')).toHaveCount(0);
      expect(
        await page.evaluate(() =>
          Object.keys(sessionStorage).filter((k) => k.startsWith('tanstack_router_reload')),
        ),
      ).toEqual([]);
      expect(pageErrors).toEqual([]);

      await context.setOffline(false);
      await page.waitForLoadState('load');
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration('/');
        reg?.active?.postMessage({ type: 'smartapp:offline-shell-off' });
      });
      await expect.poll(() => page.evaluate(() => caches.keys())).toEqual([]);
    });
  });
}
