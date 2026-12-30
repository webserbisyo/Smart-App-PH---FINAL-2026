import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SCAN_PORTS } from './ui-scan.ports.js';

// Offline New order (T180, blueprint 8.4 E1, E4, E8) on the preview dashboard with sample data and
// ?mock=offline-sales (the sample shop has offline sales on). The upload goes to the sample adapter, so the
// server-side cases (a lost answer, two tabs, the price checks) are in the API and engine tests instead.
const BASE = `http://127.0.0.1:${SCAN_PORTS.dashboard}`;
const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;
// Set OFFLINE_SHOTS to a folder to keep the E8 screenshots (the task's audit folder).
const SHOTS = process.env.OFFLINE_SHOTS;

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const width = page.viewportSize()?.width ?? 0;
  await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: false });
}

async function enterSample(page: Page, mock = 'offline-sales'): Promise<void> {
  await page.goto(`${BASE}/?mock=${mock}`, { waitUntil: 'networkidle' });
  if (new URL(page.url()).pathname.startsWith('/login')) {
    await page.getByText('Look around with sample data').click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'));
    await page.waitForLoadState('networkidle');
  }
}

/** Adds the first item on the grid; an item with choices adds with its first choices. */
async function addFirstItem(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Add / }).first().click();
  const sheetAdd = page.getByRole('button', { name: /^Add · / });
  if (await sheetAdd.isVisible().catch(() => false)) await sheetAdd.click();
}

/**
 * The app's files are kept, so it opens with no signal: ask the worker once more and wait for its answer (it skips files
 * already saved), so the whole shell is there before the signal goes.
 */
async function keepShell(page: Page): Promise<void> {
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
}

async function sellOne(page: Page): Promise<string> {
  await addFirstItem(page);
  // Since T187 the sale follows New order's steps: Items › Cart (phone) › Charge › Save sale.
  const next = page.getByRole('button', { name: 'Next', exact: true });
  if (await next.isVisible().catch(() => false)) await next.click();
  await page
    .getByRole('button', { name: /^Charge / })
    .last()
    .click();
  await page.getByRole('button', { name: /^Save sale · / }).click();
  const saved = page.getByTestId('offline-saved');
  await expect(saved).toBeVisible();
  const title = (await saved.getByRole('heading').textContent()) ?? '';
  return title.replace('Saved · ', '').trim();
}

for (const size of SIZES) {
  test.describe(`offline sales at ${size.width}`, () => {
    test.use({ viewport: size });
    test.setTimeout(120_000);

    test('arm, sell 5 with no signal, reload, send them all; Log out waits while any are unsent', async ({
      page,
      context,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await enterSample(page);

      // Arm this phone in Settings › Devices.
      await page.goto(`${BASE}/settings/devices`, { waitUntil: 'networkidle' });
      await page.getByLabel('Phone name').fill('Counter phone');
      const arm = page.getByRole('button', { name: 'Sell offline on this phone' });
      await expect(arm).toBeEnabled();
      await shot(page, 'e8-1-arming');
      await arm.click();
      await expect(page.getByTestId('offline-armed')).toContainText('This phone sells offline as');
      await expect(page.getByTestId('offline-device')).toHaveCount(1);
      await shot(page, 'e8-2-armed');
      await keepShell(page);
      // T190: the menu photos are loaded once while online, so they show with no signal.
      await expect
        .poll(
          () =>
            page.evaluate(async () => (await (await caches.open('smartapp-photos')).keys()).length),
          { timeout: 20_000 },
        )
        .toBeGreaterThan(5);

      // No signal: New order sells from the menu copy on this phone.
      await context.setOffline(true);
      await page.goto(`${BASE}/orders/new`, { waitUntil: 'load' });
      await expect(page.getByTestId('offline-sale')).toBeVisible();
      // T190: the top bar says Offline before any sale waits, and the one-line note can be closed.
      await expect(page.getByTestId('offline-sign')).toBeVisible();
      const firstPhoto = page.getByRole('button', { name: /^Add / }).first().locator('img');
      await expect
        .poll(() =>
          firstPhoto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
        )
        .toBeGreaterThan(0);
      await shot(page, 'e8-3-offline-sale');
      await page.getByRole('button', { name: 'Hide this note' }).click();
      await expect(page.getByRole('button', { name: 'Hide this note' })).toHaveCount(0);
      await shot(page, 'e8-3b-note-hidden');
      const labels: string[] = [];
      for (let i = 0; i < 5; i += 1) {
        labels.push(await sellOne(page));
        if (i === 0) await shot(page, 'e8-4-saved');
        await page.getByRole('button', { name: 'New sale' }).click();
      }
      expect(new Set(labels).size).toBe(5);
      await expect(page.getByTestId('offline-chip')).toContainText('5 not sent');

      // A reload with no signal keeps every sale.
      await page.reload({ waitUntil: 'load' });
      await expect(page.getByTestId('offline-chip')).toContainText('5 not sent');

      // Log out waits (11A): the dialog says why and opens the list.
      if (size.width < 768) {
        // T192: on a phone the owner's picture opens Your shop, and Log out is its last row. New order
        // has no picture, so go back to a page of the dock first.
        await page.getByRole('button', { name: 'Back' }).click();
        await page.getByRole('button', { name: 'Your shop' }).click();
        await page.getByRole('button', { name: /^Log out/ }).click();
      } else {
        await page
          .getByRole('button', { name: /^Account menu$|Owner · / })
          .first()
          .click();
        await page.getByRole('menuitem', { name: 'Log out' }).click();
      }
      await expect(page.getByRole('alertdialog')).toContainText('5 offline sales are not sent');
      await shot(page, 'e8-5-logout-guard');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Send now' }).click();
      await expect(page.getByTestId('offline-sale-row')).toHaveCount(5);
      await shot(page, 'e8-6-not-sent-list');
      expect(new URL(page.url()).pathname).not.toBe('/login');

      // Signal back: all five reach Orders with real numbers.
      await context.setOffline(false);
      await page.getByRole('button', { name: 'Send now' }).click();
      await expect(page.getByTestId('offline-chip')).toHaveCount(0, { timeout: 30_000 });
      await expect(page.getByText(/^Sent as order /)).toHaveCount(5);
      await shot(page, 'e8-7-all-sent');

      // Each sent sale opens its order; the panel says it was sold without internet.
      await page
        .getByText(/^Sent as order /)
        .first()
        .click();
      await expect(page.getByTestId('offline-info')).toBeVisible();
      await expect(page.getByTestId('offline-info')).toContainText('Sold without internet');
      await shot(page, 'e8-8-order-panel');
      expect(pageErrors).toEqual([]);
    });

    // T248: the phone works a senior discount out by itself, and the order carries it once it is sent.
    test('gives a senior discount with no signal on Pro', async ({ page, context }) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      await enterSample(page, 'pro-offline');
      await page.goto(`${BASE}/settings/devices?mock=pro-offline`, { waitUntil: 'networkidle' });
      await page.getByLabel('Phone name').fill('Counter phone');
      const arm = page.getByRole('button', { name: 'Sell offline on this phone' });
      await expect(arm).toBeEnabled();
      await arm.click();
      await expect(page.getByTestId('offline-armed')).toContainText('This phone sells offline as');

      await keepShell(page);
      await context.setOffline(true);
      await page.goto(`${BASE}/orders/new`, { waitUntil: 'load' });
      await expect(page.getByTestId('offline-sale')).toBeVisible();
      await addFirstItem(page);
      const next = page.getByRole('button', { name: 'Next', exact: true });
      if (await next.isVisible().catch(() => false)) await next.click();
      await page
        .getByRole('button', { name: /^Charge / })
        .last()
        .click();

      await page.getByRole('button', { name: 'Add a discount' }).click();
      const sheet = page.getByRole('dialog');
      await expect(sheet.getByRole('button', { name: 'Voucher' })).toHaveCount(0);
      await sheet.getByLabel('Senior card number').fill('1234-5678');
      await sheet.getByLabel('Name on the card').fill('Remedios Cruz');
      await shot(page, 't248-1-card');
      await sheet.getByRole('button', { name: /^Take / }).click();
      await expect(page.getByRole('button', { name: 'Take the discount off' })).toBeVisible();
      await shot(page, 't248-2-charge');
      await page.getByRole('button', { name: /^Save sale · / }).click();
      const saved = page.getByTestId('offline-saved');
      await expect(saved).toBeVisible();
      await expect(page.getByText('Senior discount')).toBeVisible();
      await shot(page, 't248-3-saved');

      // Back online: the order has the smaller total and the discount that made it.
      await page.getByTestId('offline-chip').click();
      await expect(page.getByTestId('offline-sale-row')).toHaveCount(1);
      await context.setOffline(false);
      const sent = page.getByText(/^Sent as order /);
      await expect(sent).toHaveCount(1, { timeout: 60_000 });
      await sent.click();
      await expect(page.getByTestId('offline-info')).toBeVisible();
      await expect(page.getByText(/^Remedios Cruz/)).toBeVisible();
      await shot(page, 't248-4-order');
      expect(problems).toEqual([]);
    });
  });
}
