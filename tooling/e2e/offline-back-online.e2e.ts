import { expect, test, type Page } from '@playwright/test';
import { SCAN_PORTS } from './ui-scan.ports.js';

// T237, from the founder's iPhone: the Wi-Fi went off soon after the phone was turned on for offline sales. Home
// and other pages broke, and stayed broken after the Wi-Fi came back until the app was closed and opened again.
const BASE = process.env.OFFLINE_BASE ?? `http://127.0.0.1:${SCAN_PORTS.dashboard}`;

async function enterSample(page: Page): Promise<void> {
  await page.goto(`${BASE}/?mock=offline-sales`, { waitUntil: 'networkidle' });
  if (new URL(page.url()).pathname.startsWith('/login')) {
    await page.getByText('Look around with sample data').click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'));
    await page.waitForLoadState('networkidle');
  }
}

async function armThisPhone(page: Page): Promise<void> {
  await page.goto(`${BASE}/settings/devices`, { waitUntil: 'networkidle' });
  await page.getByLabel('Phone name').fill('Counter phone');
  await page.getByRole('button', { name: 'Sell offline on this phone' }).click();
  await expect(page.getByTestId('offline-armed')).toBeVisible();
}

const failed = (page: Page) => page.getByText('This page didn’t load');

test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(90_000);

test('a page that broke with no internet opens by itself once the internet really works', async ({
  page,
  context,
}) => {
  await enterSample(page);
  await page.goto(`${BASE}/settings/account`, { waitUntil: 'networkidle' });
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await context.setOffline(true);
  await page.evaluate(() => {
    history.pushState({}, '', '/members');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(failed(page)).toBeVisible({ timeout: 15_000 });

  // The Wi-Fi joins first; nothing answers for some seconds. Try again must not lose the app.
  await context.route('**/*', (route) => route.abort());
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.waitForTimeout(6000);
  await expect(failed(page)).toBeVisible();
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);

  await context.unroute('**/*');
  await expect(page.getByRole('heading', { name: 'Members' }).first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(failed(page)).toHaveCount(0);
});

test('Ready means every page opens with no internet, Home and its chart too', async ({
  page,
  context,
}) => {
  await enterSample(page);
  await armThisPhone(page);
  await expect(page.getByTestId('offline-files')).toContainText('The app opens without internet', {
    timeout: 30_000,
  });
  if (process.env.OFFLINE_SHOTS) {
    await page.screenshot({ path: `${process.env.OFFLINE_SHOTS}/ready.png` });
  }
  await context.setOffline(true);
  for (const path of ['/', '/orders', '/members', '/menu']) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    await expect(failed(page)).toHaveCount(0);
  }
});

test('the app files that a lost connection left out are saved when the internet is back', async ({
  page,
  context,
}) => {
  await enterSample(page);
  // One file fails while they are being saved.
  await context.route('**/assets/plus-jakarta-sans-latin-*', (route) => route.abort());
  await armThisPhone(page);
  await expect(page.getByTestId('offline-files')).toContainText('Getting ready');
  await page.waitForTimeout(4000);
  await expect(page.getByTestId('offline-files')).toContainText('Getting ready');
  await context.unroute('**/assets/plus-jakarta-sans-latin-*');
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(page.getByTestId('offline-files')).toContainText('The app opens without internet', {
    timeout: 30_000,
  });
});

test('a sale over the limit is refused before Save, and never says Saved', async ({
  page,
  context,
}) => {
  await enterSample(page);
  await armThisPhone(page);
  await expect(page.getByTestId('offline-files')).toContainText('The app opens without internet', {
    timeout: 30_000,
  });
  await context.setOffline(true);
  await page.goto(`${BASE}/orders/new`, { waitUntil: 'load' });
  await page.getByRole('button', { name: /^Add / }).first().click();
  const sheetAdd = page.getByRole('button', { name: /^Add · / });
  if (await sheetAdd.isVisible().catch(() => false)) await sheetAdd.click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const more = page.getByRole('button', { name: /^(More|One more|Add one)/ }).first();
  const note = page.getByText(/A sale without internet can be up to/).first();
  for (let i = 0; i < 80 && !(await note.isVisible()); i += 1) await more.click();
  await page
    .getByRole('button', { name: /^Charge / })
    .last()
    .click();
  await expect(note).toBeVisible();
  await expect(page.getByRole('button', { name: /^Save sale · / })).toBeDisabled();
  if (process.env.OFFLINE_SHOTS)
    await page.screenshot({ path: `${process.env.OFFLINE_SHOTS}/over-limit.png` });
});
