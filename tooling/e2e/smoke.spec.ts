import { expect, test, type Page } from '@playwright/test';
import { ROUTES, urlFor } from './routes.js';

// Collects what must never happen on a page: console errors and warnings (React warnings
// included), and failed image or script requests.
function watch(page: Page, expectedStatus: 200 | 404 = 200): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error' && msg.type() !== 'warning') return;
    // The browser logs the document's own 404 on a Not found page; that one is the point of the page.
    const ownNotFound =
      expectedStatus === 404 &&
      msg.text().startsWith('Failed to load resource') &&
      msg.location().url === page.url();
    if (!ownNotFound) problems.push(`console.${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`exception: ${error.message}`));
  page.on('requestfailed', (request) => {
    if (['image', 'script'].includes(request.resourceType()))
      problems.push(`failed ${request.resourceType()}: ${request.url()}`);
  });
  page.on('response', (response) => {
    const type = response.request().resourceType();
    if (['image', 'script'].includes(type) && response.status() >= 400)
      problems.push(`${response.status()} ${type}: ${response.url()}`);
  });
  return problems;
}

// What each page is still loading, so a page that never goes quiet says which request kept it busy.
const loading = new WeakMap<Page, Set<string>>();

test.beforeEach(({ page }) => {
  const open = new Set<string>();
  loading.set(page, open);
  page.on('request', (request) => open.add(request.url()));
  page.on('requestfinished', (request) => open.delete(request.url()));
  page.on('requestfailed', (request) => open.delete(request.url()));
});

async function quiet(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 45_000 }).catch(() => {
    const open = [...(loading.get(page) ?? [])].join(', ') || 'no request';
    throw new Error(`The page never went quiet. Still open: ${open}`);
  });
}

async function settle(page: Page) {
  await quiet(page);
  // Scroll through once so lazy images load before they are checked.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
  });
  await quiet(page);
}

// Opens the order chat from the pay card. A tap that lands before the page is ready does nothing, so tap
// again until the chat is open.
async function openOrderChat(page: Page) {
  const chat = page.getByRole('dialog');
  await expect(async () => {
    if (!(await chat.isVisible())) await page.locator('#receipt-open-chat').click();
    await expect(chat).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

// Checkout opens with one button per order type (T220). Walk-in and pickup for now need one tap; delivery and
// anything booked open the "How and where" sheet on that type.
async function chooseHow(page: Page, type: 'Walk-in' | 'Pickup' | 'Delivery') {
  await page
    .getByRole('group', { name: 'How you’ll get it' })
    .getByRole('button', { name: type })
    .click({ timeout: 20_000 });
}

// The basket lines only: "Goes well with" is a list too.
function basketLines(page: Page) {
  return page
    .getByRole('dialog', { name: 'Your basket' })
    .getByRole('list', { name: 'Your basket' })
    .getByRole('listitem');
}

async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const d = document.documentElement;
    if (d.scrollWidth > d.clientWidth)
      out.push(`sideways scroll: ${d.scrollWidth} > ${d.clientWidth}`);
    for (const img of Array.from(document.images)) {
      if (img.complete && img.naturalWidth === 0 && img.getAttribute('src'))
        out.push(`broken image: ${img.currentSrc || img.src}`);
    }
    return out;
  });
}

for (const route of ROUTES) {
  test(`${route.name} opens cleanly`, async ({ page }) => {
    const problems = watch(page, route.notFound ? 404 : 200);
    await page.goto(urlFor(route.server, route.path));
    await settle(page);
    if (route.notFound)
      await expect(page.getByRole('heading', { level: 1, name: /not found/i })).toBeVisible();
    problems.push(...(await layoutProblems(page)));
    expect(problems).toEqual([]);
  });
}

test.describe('scenarios (dev server, ?mock=)', () => {
  test('offline shows the offline banner', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash?mock=offline'));
    await expect(page.getByRole('status').filter({ hasText: 'You’re offline' })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('closed shows the closed state', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash?mock=closed'));
    await expect(
      page
        .getByText(/^Closed · Opens/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible({ timeout: 15_000 });
    expect(problems).toEqual([]);
  });

  test('a basket shows the cart and opens the basket', async ({ page, isMobile }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash?mock=basket'));
    const opener = page.getByRole('button', { name: /^Basket, 3 items/ });
    await expect(opener).toBeVisible({ timeout: 15_000 });
    await opener.click();
    const sheet = page.getByRole('dialog', { name: 'Your basket' });
    await expect(sheet).toBeVisible();
    await expect(basketLines(page)).toHaveCount(3);
    if (isMobile) await expect(page.locator('[data-slot="storefront-dock"]')).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('remembered on the phone', () => {
  test('order type and zone survive a reload', async ({ page }) => {
    // Sunday noon, shop open: a closed shop would add a scheduled time to the bar.
    await page.goto(urlFor('dev', '/kanto-smash?now=2026-10-25T12:00:00%2B08:00'));
    await page.getByRole('button', { name: /Change how and where/ }).click();
    const sheet = page.getByRole('dialog', { name: 'How and where' });
    await sheet.getByText('Delivery', { exact: true }).click();
    await sheet.getByText('Marikina Heights and Parang').click();
    await sheet.getByRole('button', { name: 'Save' }).click();
    const bar = page.getByRole('button', { name: /Delivery · Marikina Heights and Parang · ₱60/ });
    await expect(bar).toBeVisible();
    await page.reload();
    await expect(bar).toBeVisible();
  });

  test('basket lines survive a reload, and Undo puts a removed line back', async ({ page }) => {
    await page.goto(urlFor('dev', '/kanto-smash?mock=basket'));
    const opener = page.getByRole('button', { name: /^Basket, 3 items/ });
    await expect(opener).toBeVisible({ timeout: 15_000 });
    await opener.click();
    const sheet = page.getByRole('dialog', { name: 'Your basket' });
    await sheet
      .getByRole('button', { name: /^Remove / })
      .first()
      .click();
    await expect(basketLines(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(basketLines(page)).toHaveCount(3);
    await page.goto(urlFor('dev', '/kanto-smash'));
    await expect(page.getByRole('button', { name: /^Basket, 3 items/ })).toBeVisible({
      timeout: 15_000,
    });
  });
});

test.describe('banner carousel (T06)', () => {
  test('carousel autoplay advances on desktop without reduced motion', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop only check');
    await page.goto(urlFor('prod', '/kanto-smash'));
    const banner1Dot = page.getByRole('button', { name: 'Show banner 1' });
    const banner2Dot = page.getByRole('button', { name: 'Show banner 2' });
    await expect(banner1Dot).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
    await expect(banner2Dot).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
  });

  test('carousel autoplay does not advance with reducedMotion: reduce', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop only check');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(urlFor('prod', '/kanto-smash'));
    const banner1Dot = page.getByRole('button', { name: 'Show banner 1' });
    const banner2Dot = page.getByRole('button', { name: 'Show banner 2' });
    await expect(banner1Dot).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
    await page.waitForTimeout(6000);
    await expect(banner1Dot).toHaveAttribute('aria-current', 'true');
    await expect(banner2Dot).not.toHaveAttribute('aria-current', 'true');
  });

  // Checked on the production build, by what the scripts contain: the dev server groups chunks its own
  // way (a Turbopack dev chunk can list the slides for a page that never renders them, T82).
  test('shops with no banners ship no carousel chunk', async ({ page }) => {
    const bodies: Promise<string>[] = [];
    page.on('response', (res) => {
      if (res.request().resourceType() === 'script') bodies.push(res.text().catch(() => ''));
    });
    // '--banner-delay' is only in the slides code (banner-carousel-slides.tsx).
    const shipsSlides = async () =>
      (await Promise.all(bodies)).some((js) => js.includes('--banner-delay'));

    await page.goto(urlFor('prod', '/test-blank'));
    await settle(page);
    expect(await shipsSlides()).toBe(false);

    // The marker is real: a shop with banners loads the slides once its first banner is up.
    await page.goto(urlFor('prod', '/kanto-smash'));
    await settle(page);
    await expect.poll(shipsSlides, { timeout: 15_000 }).toBe(true);
  });
});

// From 1024 px the search box is in the top bar, behind its icon (T251); a phone has it on the page.
async function openMenuSearch(page: Page, isMobile: boolean) {
  if (!isMobile) await page.getByRole('button', { name: 'Search', exact: true }).click();
  return page.getByRole('searchbox', { name: 'Search menu' });
}

test.describe('menu and item sheet (T07)', () => {
  test('menu search and empty search result', async ({ page, isMobile }) => {
    const problems = watch(page);
    await page.goto(urlFor('prod', '/kanto-smash/menu'));
    await settle(page);

    const searchInput = await openMenuSearch(page, isMobile);
    await expect(searchInput).toBeVisible();

    // Type search
    await searchInput.fill('Classic');
    await expect(page.getByRole('heading', { name: 'Classic Smash' })).toBeVisible();

    // Type no match
    await searchInput.fill('xyznonexistentquery');
    await expect(page.getByText('No match for "xyznonexistentquery"')).toBeVisible();

    // Clear search
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Classic Smash' })).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('menu search takes two words, typed letter by letter (T199)', async ({ page, isMobile }) => {
    await page.goto(urlFor('prod', '/kanto-smash/menu'));
    await settle(page);
    const searchInput = await openMenuSearch(page, isMobile);
    // The space used to be dropped while typing: "classic smash" became "classicsmash".
    await searchInput.pressSequentially('classic smash', { delay: 80 });
    await expect(searchInput).toHaveValue('classic smash');
    await expect(page).toHaveURL(/q=classic\+smash/);
    await expect(page.getByRole('heading', { name: 'Classic Smash' })).toBeVisible();
  });

  test('the top bar search works from Home and closes with Escape (T251)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop only: phones search on the Menu page');
    await page.goto(urlFor('prod', '/kanto-smash'));
    await settle(page);
    const searchInput = await openMenuSearch(page, isMobile);
    await expect(searchInput).toBeFocused();
    await searchInput.fill('classic');
    await searchInput.press('Enter');
    await expect(page).toHaveURL(/\/menu\?q=classic/);
    await expect(page.getByRole('heading', { name: 'Classic Smash' })).toBeVisible();
    await expect(searchInput).toHaveValue('classic');
    await searchInput.press('Escape');
    await expect(searchInput).toHaveCount(0);
    await expect(page).toHaveURL(/\/menu$/);
  });

  test('favourites filter toggle', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('prod', '/kanto-smash/menu'));
    await settle(page);

    // Save Classic Smash
    const heartBtn = page.getByRole('button', { name: 'Save Classic Smash' });
    await expect(heartBtn).toBeVisible();
    await heartBtn.click();

    // Favourites chip appears
    const favChip = page.getByRole('button', { name: 'Filter favourites' });
    await expect(favChip).toBeVisible();
    await favChip.click();

    // URL has ?fav=1 and Classic Smash is displayed
    await expect(page).toHaveURL(/fav=1/);
    await expect(page.getByRole('heading', { name: 'Classic Smash' })).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('food item sheet: opens, picks options, adds to basket, updates dock count, persists reload', async ({
    page,
    isMobile,
  }) => {
    const problems = watch(page);
    await page.goto(urlFor('prod', '/kanto-smash/menu?item=ks-classic-smash'));
    await settle(page);

    // Item sheet is open with title
    await expect(page.getByRole('heading', { name: 'Classic Smash' }).first()).toBeVisible();

    // Dock is hidden while item sheet is open on phone
    if (isMobile) {
      await expect(page.locator('[data-slot="storefront-dock"]')).not.toBeVisible();
    }

    // Add button
    const addBtn = page.getByRole('button', { name: /^Add · ₱/ });
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    // Toast appears
    await expect(page.getByText('Classic Smash added')).toBeVisible();

    // Dock reappears on mobile and shows 1 item
    const cartButton = page.getByRole('button', { name: /^Basket, 1 item/ });
    await expect(cartButton).toBeVisible();

    // Reload page
    await page.reload();
    await expect(page.getByRole('button', { name: /^Basket, 1 item/ })).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('retail item sheet: Tala Basic Tee 2 axes and sold out combinations', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('prod', '/tala-apparel/menu?item=ta-tala-basic-tee'));
    await settle(page);

    await expect(page.getByRole('heading', { name: 'Tala Basic Tee' }).first()).toBeVisible();

    // Select Size M
    const mSize = page.getByRole('button', { name: 'M', exact: true });
    await mSize.click();

    // Sand is sold out only in M, so it stays pickable: tapping it moves the size to one with Sand in stock
    // (T120, audit F-08), never to the sold-out pair.
    const sandChip = page.getByRole('button', { name: 'Sand', exact: true });
    await expect(sandChip).toBeEnabled();
    await sandChip.click();
    await expect(sandChip).toHaveAttribute('aria-pressed', 'true');
    await expect(mSize).not.toHaveAttribute('aria-pressed', 'true');

    // Back to Black in M
    const blackChip = page.getByRole('button', { name: 'Black', exact: true });
    await expect(blackChip).toBeEnabled();
    await blackChip.click();
    await mSize.click();
    await expect(mSize).toHaveAttribute('aria-pressed', 'true');

    // Add to cart
    const addBtn = page.getByRole('button', { name: 'Add · ₱450' });
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    await expect(page.getByText('Tala Basic Tee added')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('keyboard accessible: open item, pick, and add', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('prod', '/kanto-smash/menu'));
    await settle(page);

    // Focus a product card button and press Enter
    const cardOpener = page.getByRole('button', { name: /Classic Smash/ }).first();
    await cardOpener.focus();
    await page.keyboard.press('Enter');

    // Item sheet opens and takes focus, as a keyboard user would find it
    await expect(page.getByRole('heading', { name: 'Classic Smash' }).first()).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))))
      .toBe(true);

    // Press Escape to close
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();

    expect(problems).toEqual([]);
  });
});

test.describe('basket (T08)', () => {
  test('clear basket at once with Undo', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/menu'));

    // One basket at every width: the dock's cart on phones, the top bar's from 1024 px (decision R1).
    const cartButton = page.getByRole('button', { name: /^Basket/ });
    await expect(cartButton).toBeVisible({ timeout: 15_000 });
    await cartButton.click();
    const basket = page.getByRole('dialog', { name: 'Your basket' });

    // Basket has lines
    await expect(basket.getByRole('heading', { name: 'Your basket' })).toBeVisible({
      timeout: 15_000,
    });

    // One Clear button, no menu or confirm (decision T45): it empties at once, Undo brings it back.
    await expect(basket.getByRole('button', { name: 'More options' })).toHaveCount(0);
    await basket.getByRole('button', { name: 'Clear basket' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(basket.getByText('Your basket is empty')).toBeVisible();

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(basket.getByRole('button', { name: 'Clear basket' })).toBeVisible();
    await basket.getByRole('button', { name: 'Clear basket' }).click();
    await expect(basket.getByText('Your basket is empty')).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('flagged line excluded from total', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
            {
              itemId: 'ks-onion-rings',
              variantId: 'ks-onion-rings--base',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    // Sunday noon, shop open: the result must not depend on the real clock.
    await page.goto(urlFor('dev', '/kanto-smash/menu?now=2026-10-25T12:00:00%2B08:00'));

    // One basket at every width: the dock's cart on phones, the top bar's from 1024 px (decision R1).
    const cartButton = page.getByRole('button', { name: /^Basket/ });
    await expect(cartButton).toBeVisible({ timeout: 15_000 });
    await cartButton.click();
    const basket = page.getByRole('dialog', { name: 'Your basket' });

    // Verify Onion Rings shows warning banner
    await expect(basket.getByText('Sold out today')).toBeVisible({ timeout: 15_000 });
    await expect(basket.getByRole('button', { name: 'Remove Onion Rings' })).toBeVisible();

    // Verify total excludes Onion Rings (total is ₱149, not ₱248)
    const checkoutBtn = basket.getByRole('button', { name: /Checkout · ₱149/ });
    await expect(checkoutBtn).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('closed shop alert and schedule button at 04:30', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:lola-remy',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'lr-spanish-bread',
              variantId: 'lr-spanish-bread--base',
              optionIds: [],
              note: '',
              qty: 2,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/lola-remy/menu?now=2026-10-25T04:30:00%2B08:00'));

    // One basket at every width: the dock's cart on phones, the top bar's from 1024 px (decision R1).
    const cartButton = page.getByRole('button', { name: /^Basket/ });
    await expect(cartButton).toBeVisible({ timeout: 15_000 });
    await cartButton.click();
    const basket = page.getByRole('dialog', { name: 'Your basket' });

    // Verify closed alert
    await expect(basket.getByText('Closed now · Opens 5 AM. Your basket is saved.')).toBeVisible({
      timeout: 15_000,
    });

    // The schedule button offers the shop's own first time: opens 5 AM, 20 minutes prep, hourly times (T129).
    const scheduleBtn = basket.getByRole('button', { name: 'Schedule for Today 6 AM' });
    await expect(scheduleBtn).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('offline basket notice and prices as last seen', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/menu?mock=offline'));

    // One basket at every width: the dock's cart on phones, the top bar's from 1024 px (decision R1).
    const cartButton = page.getByRole('button', { name: /^Basket/ });
    await expect(cartButton).toBeVisible({ timeout: 15_000 });
    await cartButton.click();
    const basket = page.getByRole('dialog', { name: 'Your basket' });

    // Verify offline alert
    await expect(basket.getByRole('alert')).toContainText("You're offline. Your basket is saved.");

    // Verify prices as last seen notice
    await expect(basket.getByText('Prices as last seen')).toBeVisible();

    // Verify CTA button is disabled with offline reason
    const disabledBtn = basket.getByRole('button', { name: /You're offline/ });
    await expect(disabledBtn).toBeVisible();
    await expect(disabledBtn).toBeDisabled();

    expect(problems).toEqual([]);
  });

  test('desktop 1280 has one basket: the top bar cart opens the drawer', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop only check');
    const problems = watch(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/menu'));

    const cartButton = page.getByRole('button', { name: /^Basket, 1 item/ });
    await expect(cartButton).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('aside[aria-label="Your basket"]')).toHaveCount(0);
    await cartButton.click();
    await expect(
      page
        .getByRole('dialog', { name: 'Your basket' })
        .getByRole('heading', { name: 'Your basket' }),
    ).toBeVisible();

    expect(problems).toEqual([]);
  });

  test('checkout walk-in cash order placement navigates to receipt', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    // Sunday noon, shop open: the result must not depend on the real clock. The menu comes first, so the
    // history is menu, checkout.
    await page.goto(urlFor('dev', '/kanto-smash/menu?now=2026-10-25T12:00:00%2B08:00'));
    await page.goto(urlFor('dev', '/kanto-smash/checkout?now=2026-10-25T12:00:00%2B08:00'));

    // Walk-in is one tap while the shop is open: no sheet, and Change takes the buttons' place.
    await chooseHow(page, 'Walk-in');
    await expect(page.locator('#checkout-change-location')).toBeVisible();
    await expect(page.locator('#how-where-save')).toHaveCount(0);

    // Fill customer info
    await page.locator('#checkout-name').fill('Juan dela Cruz');
    await page.locator('#checkout-phone').fill('09171234567');

    // Place order
    const placeBtn = page.locator('#checkout-place-order');
    await expect(placeBtn).toBeEnabled({ timeout: 10_000 });
    await placeBtn.click();

    // Verify receipt navigation
    await expect(page).toHaveURL(/\/kanto-smash\/o\//, { timeout: 30_000 });

    // The receipt replaced checkout, so back never lands on a spent checkout (decision R45).
    await page.goBack();
    await expect(page).toHaveURL(/\/kanto-smash\/menu/, { timeout: 10_000 });
    expect(problems).toEqual([]);
  });

  test('checkout delivery with COD under limit enables place order', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    // Sunday noon, shop open: a closed shop can't take the order.
    await page.goto(urlFor('dev', '/kanto-smash/checkout?now=2026-10-25T12:00:00%2B08:00'));

    // Delivery opens the sheet at the address
    await chooseHow(page, 'Delivery');
    await page.locator('#rider-address').fill('123 Kalayaan Ave');
    await page.locator('#rider-landmark').fill('Near Barangay Hall');
    await page.locator('#how-where-save').click();
    await expect(page.locator('#how-where-save')).not.toBeVisible({ timeout: 10_000 });

    // Fill customer info
    await page.locator('#checkout-name').fill('Maria Santos');
    await page.locator('#checkout-phone').fill('09181234567');

    // Select COD (each way to pay is keyed by its account id, T84)
    await page.locator('label[for="pay-ks-pay-cod"]').click();

    const placeBtn = page.locator('#checkout-place-order');
    await expect(placeBtn).toBeEnabled({ timeout: 10_000 });
    await expect(placeBtn).toContainText('Place order');
    expect(problems).toEqual([]);
  });

  test('checkout delivery blocks COD over ₱3,000 limit', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 25, // 25 * ₱180 = ₱4,500 > ₱3,000 COD limit
            },
          ],
        }),
      );
    });
    // Sunday noon, shop open: a closed shop can't take the order.
    await page.goto(urlFor('dev', '/kanto-smash/checkout?now=2026-10-25T12:00:00%2B08:00'));

    // Delivery opens the sheet at the address
    await chooseHow(page, 'Delivery');
    await page.locator('#rider-address').fill('123 Kalayaan Ave');
    await page.locator('#rider-landmark').fill('Near Barangay Hall');
    await page.locator('#how-where-save').click();
    await expect(page.locator('#how-where-save')).not.toBeVisible({ timeout: 10_000 });

    // Verify COD option is disabled and alert is shown
    await expect(page.getByText('Orders above ₱3,000 need payment first')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('#pay-ks-pay-cod')).toBeDisabled();
    expect(problems).toEqual([]);
  });

  test('delivery resolves valid Google Maps link', async ({ page }) => {
    const problems = watch(page);
    // Checkout with an empty basket shows Browse menu instead (T114), so put one item in first.
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/checkout'));

    await chooseHow(page, 'Delivery');

    // Input coordinates near Makati within range (14.5547, 121.0244)
    await page.locator('#maps-link-input').fill('https://maps.google.com/?q=14.5547,121.0244');
    await expect(page.getByText('Link verified')).toBeVisible({ timeout: 15_000 });

    expect(problems).toEqual([]);
  });

  // The sheet puts the cursor in the street address once it has opened, but never takes it out of a box
  // the customer already tapped: what they type would land in the wrong one.
  test('the delivery sheet leaves the cursor where the customer put it', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
      // Taps the link box the moment it exists, before the sheet has finished opening.
      new MutationObserver((_, observer) => {
        const box = document.getElementById('maps-link-input');
        if (!box) return;
        observer.disconnect();
        requestAnimationFrame(() => box.focus());
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(urlFor('dev', '/kanto-smash/checkout'));
    await chooseHow(page, 'Delivery');
    await expect(page.locator('#maps-link-input')).toBeVisible();
    await page.waitForTimeout(700);
    await expect(page.locator('#maps-link-input')).toBeFocused();
    expect(problems).toEqual([]);
  });

  test('checkout disabled when offline', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/checkout?mock=offline'));

    const placeBtn = page.locator('#checkout-place-order');
    await expect(placeBtn).toBeVisible({ timeout: 15_000 });
    await expect(placeBtn).toBeDisabled();
    await expect(placeBtn).toContainText('offline');
    expect(problems).toEqual([]);
  });
});

// iPhone zooms the page into any field under 16 px (decision R43), so every text field on a phone stays at
// 16 px or more, whatever class a screen adds to it.
test.describe('fields never zoom on a phone (R43)', () => {
  test('search, item note, checkout, join and proof fields are 16 px or more', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Phone only: from 768 px a field may be 14 px');
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    const paths = [
      '/kanto-smash/menu?item=ks-classic-smash',
      '/kanto-smash/checkout',
      '/kanto-smash/join',
      '/kape-juan/o/demo-placed-transfer',
    ];
    for (const path of paths) {
      await page.goto(urlFor('prod', path));
      await page.waitForLoadState('networkidle');
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll('input, textarea, select'))
          .filter((field) => {
            const type = field.getAttribute('type') ?? 'text';
            if (['checkbox', 'radio', 'range', 'file', 'hidden'].includes(type)) return false;
            // A library's hidden native twin (aria-hidden, never focused) is not a field anyone taps.
            if (field.getAttribute('aria-hidden') === 'true') return false;
            const box = field.getBoundingClientRect();
            return box.width > 0 && parseFloat(getComputedStyle(field).fontSize) < 16;
          })
          .map((field) => `${field.id || field.tagName}: ${getComputedStyle(field).fontSize}`),
      );
      expect(small, path).toEqual([]);
    }
  });
});

// Pull to refresh (R46): a drag down from the top of the page past the line refreshes and glides back; a
// short pull or a sideways first move (carousels, chip rows) never does.
test.describe('pull to refresh (R46)', () => {
  test('pulls past the line to refresh, never on a short or sideways drag', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Touch screens only');
    const problems = watch(page);
    await page.goto(urlFor('prod', '/kanto-smash'));
    await page.waitForLoadState('networkidle');
    const cdp = await page.context().newCDPSession(page);
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (let step = 1; step <= 20; step += 1) {
        const point = {
          x: from.x + ((to.x - from.x) * step) / 20,
          y: from.y + ((to.y - from.y) * step) / 20,
        };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
      }
    };
    const release = () =>
      cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const main = page.locator('main');

    // A quiet network does not mean the page listens yet: on a busy machine React wires the pull up later, and
    // a finger that was already down is never heard. So an unheard first pull lifts the finger and tries again.
    await expect(async () => {
      await drag({ x: 195, y: 300 }, { x: 195, y: 360 });
      const heard = await main.getAttribute('data-pull');
      if (heard === null) await release();
      expect(heard).toBe('pulling');
    }).toPass({ timeout: 15_000 });
    await release();
    await expect(main).toHaveAttribute('data-pull', 'settling');
    await expect(main).not.toHaveAttribute('data-pull');

    await drag({ x: 195, y: 250 }, { x: 195, y: 500 });
    await release();
    await expect(main).toHaveAttribute('data-pull', 'refreshing');
    await expect(main).not.toHaveAttribute('data-pull', { timeout: 3000 });

    await drag({ x: 100, y: 300 }, { x: 260, y: 360 });
    await expect(main).not.toHaveAttribute('data-pull');
    await release();
    expect(problems).toEqual([]);
  });
});

test.describe('order receipt and payment proof (T10)', () => {
  test('receipt shows pay countdown and thermal slip for unpaid transfer', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash/o/demo-placed-transfer'));
    await settle(page);

    await expect(page.locator('#receipt-order-number')).toBeVisible();
    await expect(page.locator('#receipt-pay-countdown')).toBeVisible();
    await expect(page.locator('#receipt-thermal-slip')).toBeVisible();
    // A pickup receipt says how to find the shop (T229), as Settings promises.
    await expect(page.getByText('Near the Concepcion Uno barangay hall.')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('receipt proof: pick a photo, see it made smaller, send it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kape-juan/o/demo-placed-transfer'));
    await settle(page);

    // The photo is sent in the order chat (T81), opened from the pay card.
    await openOrderChat(page);
    const chat = page.getByRole('dialog');
    const fileInput = chat.locator('input[type="file"]');
    await expect(fileInput).toBeAttached();

    // A real 1x1 PNG: the phone compresses it to WebP before anything is sent (decision R33).
    await fileInput.setInputFiles({
      name: 'proof.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(chat.getByText(/to .* · WebP/)).toBeVisible({ timeout: 15_000 });
    await chat.locator('#receipt-send-proof').click();

    await expect(chat.getByText('Proof sent', { exact: true })).toBeVisible({ timeout: 15_000 });
    // The photo shows in the order chat, from the copy kept on this phone.
    await expect(chat.locator('#receipt-order-thread img').first()).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('receipt proof: a file that is not a photo asks for another one', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kape-juan/o/demo-placed-transfer'));
    await settle(page);
    await openOrderChat(page);
    await page
      .getByRole('dialog')
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'proof.png',
        mimeType: 'image/png',
        buffer: Buffer.from('not a picture'),
      });
    await expect(page.getByText("Couldn't read this photo. Pick another one.")).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('receipt rejected alert shows reason and allows reupload', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash/o/demo-proof-rejected'));
    await settle(page);

    await expect(page.getByText('Payment not accepted')).toBeVisible();
    // The shop answered, so the chat head has a dot; the new photo goes in the chat.
    await expect(page.locator('#receipt-chat-head')).toHaveAccessibleName(/new reply/);
    await openOrderChat(page);
    await expect(page.locator('#receipt-upload-proof-button')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('receipt image returns PNG status 200', async ({ request }) => {
    const response = await request.get(urlFor('dev', '/kanto-smash/o/demo-completed/image'));
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
  });

  test('receipt offline copy shows last updated notice', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash/o/demo-ready-pickup?mock=offline'));
    await settle(page);

    await expect(page.getByText("You're offline")).toBeVisible();
    await expect(page.getByText('Last updated')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('receipt unknown token shows empty not found pattern', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash/o/non-existent-order-token'));
    await settle(page);

    await expect(page.locator('#receipt-not-found')).toBeVisible();
    await expect(page.getByText("We can't find this order")).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('scheduling (O6)', () => {
  function cakeBasket() {
    localStorage.setItem(
      'smartapp:basket:lola-remy',
      JSON.stringify({
        v: 1,
        data: [
          {
            itemId: 'lr-ube-macapuno-cake',
            variantId: 'lr-ube-macapuno-cake--6',
            optionIds: [],
            note: '',
            qty: 1,
          },
        ],
      }),
    );
  }

  test('a cake that needs notice books days ahead, and the receipt shows the code and date', async ({
    page,
  }) => {
    const problems = watch(page);
    await page.addInitScript(cakeBasket);
    // Tuesday 10 AM: the cake needs 2 days' notice, so today and tomorrow are too soon.
    const now = '?now=2026-10-27T10:00:00%2B08:00';
    await page.goto(urlFor('dev', `/lola-remy/menu${now}`));
    await page.goto(urlFor('dev', `/lola-remy/checkout${now}`));

    await chooseHow(page, 'Pickup');
    const sheet = page.getByRole('dialog', { name: 'How and where' });
    await expect(page.locator('#when-asap')).toBeDisabled();
    await expect(sheet.getByText(/needs 2 days’ notice/).first()).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Today, Too soon' })).toBeDisabled();
    await expect(sheet.getByRole('button', { name: 'Tomorrow, Too soon' })).toBeDisabled();

    // The earliest open time is picked; pick another one on that day.
    await expect(sheet.getByText(/^Pickup Thu 29 Oct/)).toBeVisible();
    // Times sit in Hour and AM or PM columns (T129): switch to PM, then pick its second open hour.
    await sheet
      .getByRole('group', { name: 'AM or PM' })
      .getByRole('button', { name: 'PM' })
      .click();
    const hours = sheet
      .getByRole('group', { name: 'Hour' })
      .getByRole('button', { disabled: false });
    await hours.nth(1).click();
    const summary = (await sheet.getByText(/^Pickup Thu 29 Oct/).textContent()) ?? '';
    await page.locator('#how-where-save').click();
    await expect(page.locator('#how-where-save')).not.toBeVisible({ timeout: 10_000 });
    // Checkout names the booked time once, in the How line ("Pickup · Thu 29 Oct, 3 PM", T127).
    const booked = summary.replace(/^Pickup /, 'Pickup · ');
    await expect(page.getByText(booked, { exact: true }).filter({ visible: true })).toHaveCount(1);

    await page.locator('#checkout-name').fill('Ana Reyes');
    await page.locator('#checkout-phone').fill('09171234567');
    const placeBtn = page.locator('#checkout-place-order');
    await expect(placeBtn).toBeEnabled({ timeout: 10_000 });
    await placeBtn.click();
    await expect(page).toHaveURL(/\/lola-remy\/o\//, { timeout: 30_000 });
    await expect(page.locator('#receipt-pickup-code')).toHaveText(/^Code [A-Z0-9]{4}$/);
    const code = page.locator('figcaption', { has: page.locator('#receipt-pickup-code') });
    await expect(code).toContainText('Show this at pickup');
    // The receipt words the date its own way ("Thu, Oct 29, 3 PM", Q10).
    await expect(code).toContainText(/Pickup (\w{3}, )?Oct 29, \d/);
    expect(problems).toEqual([]);
  });

  test('a full or too-soon day cannot be picked, and ASAP is offered when the shop can start now', async ({
    page,
  }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
    });
    await page.goto(urlFor('dev', '/kanto-smash/checkout?now=2026-10-25T12:00:00%2B08:00'));
    // Pickup for now is one tap; Change opens the sheet to book a time.
    await chooseHow(page, 'Pickup');
    await page.locator('#checkout-change-location').click();
    await expect(page.locator('#when-asap')).toBeEnabled();
    await page.locator('label[for="when-schedule"]').click();
    const sheet = page.getByRole('dialog', { name: 'How and where' });
    await expect(sheet.getByText('Pick a time', { exact: true })).toBeVisible();
    for (const chip of await sheet.getByRole('button', { name: /, (Closed|Full|Too soon)$/ }).all())
      await expect(chip).toBeDisabled();
    expect(problems).toEqual([]);
  });
});

test.describe('Welcome stamp (T258, T259)', () => {
  test('one tap on the card asks the phone once and the stamp comes down on it', async ({
    page,
  }) => {
    const problems = watch(page);
    // An iPhone in the Home Screen app: a second question without a fresh tap answers "denied".
    await page.addInitScript(() => {
      let asked = 0;
      let permission = 'default';
      class PhoneNotification {
        static get permission() {
          return permission;
        }
        static requestPermission() {
          asked += 1;
          document.documentElement.dataset['asked'] = String(asked);
          permission = 'granted';
          return Promise.resolve(asked === 1 ? 'granted' : 'denied');
        }
      }
      Object.defineProperty(window, 'Notification', { value: PhoneNotification });
    });
    await page.goto(urlFor('dev', '/kanto-smash/join'));
    await page.locator('#join-name').fill('Ana Reyes', { timeout: 20_000 });
    await page.locator('#join-phone').fill('0917 555 0199');
    await page.locator('#join-email').fill('ana.reyes@example.com');
    await page.locator('#join-send-code').click();
    await page.locator('#join-code').fill('123456');
    const card = page.locator('[data-slot="stamp-card"]');
    await expect(card.getByText('Your free stamp goes here')).toBeVisible();
    await card.getByRole('button', { name: 'Turn on and get my stamp' }).click();
    await expect(card.getByText(/^First stamp in!/)).toBeVisible();
    await expect(card.getByRole('img', { name: /^1 of/ })).toBeVisible();
    await expect(card.getByRole('button', { name: 'See the menu' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-asked', '1');
    expect(await layoutProblems(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
});

test.describe('PIN login (T216)', () => {
  test('a starter PIN from the shop leads to setting an own PIN, then opens the card', async ({
    page,
  }) => {
    const problems = watch(page);
    // Every sample member opens with the demo starter PIN.
    await page.goto(urlFor('dev', '/kanto-smash/login?card=KS-1'));
    const who = page.getByLabel('Mobile number or member code');
    await expect(who).toHaveValue('KS-1', { timeout: 15_000 });
    await who.fill('0917 000 2009');
    await page.locator('#pin-pin').fill('9999');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page.getByText('That didn’t match')).toBeVisible();
    await page.locator('#pin-pin').fill('4071');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Set your own PIN' })).toBeVisible();
    await page.locator('#setup-pin').fill('7294');
    await page.locator('#setup-again').fill('7294');
    await page.getByRole('button', { name: 'Save and open my card' }).click();
    await page.waitForURL('**/kanto-smash/rewards');
    expect(await layoutProblems(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
});

test.describe('A member changes their own details (T217)', () => {
  test('a new PIN, then a new mobile with it, and one default address', async ({ page }) => {
    const problems = watch(page);
    await page.goto(urlFor('dev', '/kanto-smash/account/details?as=member'));
    await page.getByRole('button', { name: 'Set a PIN' }).click({ timeout: 20_000 });
    await page.getByRole('button', { name: /^Send a code to/ }).click();
    await page.locator('#proof-code').fill('123456');
    await page.locator('#my-pin').fill('7294');
    await page.locator('#my-pin-again').fill('7294');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('You have a PIN')).toBeVisible();

    await page.getByRole('button', { name: 'Change: Name and mobile' }).click();
    await page.locator('#my-phone').fill('0918 222 3344');
    await page.locator('#proof-pin').fill('1111');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('That PIN is not right')).toBeVisible();
    await page.locator('#proof-pin').fill('7294');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('0918 222 3344')).toBeVisible();

    await page.getByRole('button', { name: /^Edit 88 Rizal/ }).click();
    await page.getByRole('checkbox', { name: 'Use this at checkout by default' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Edit address' })).toBeHidden();
    await expect(page.getByText('Default', { exact: true })).toHaveCount(1);
    expect(await layoutProblems(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('a name typed at checkout goes on the account when ticked', async ({ page }) => {
    const problems = watch(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'smartapp:basket:kanto-smash',
        JSON.stringify({
          v: 1,
          data: [
            {
              itemId: 'ks-classic-smash',
              variantId: 'ks-classic-smash--single',
              optionIds: [],
              note: '',
              qty: 1,
            },
          ],
        }),
      );
      localStorage.setItem(
        'smartapp:order-type:kanto-smash',
        JSON.stringify({ v: 1, data: 'pickup' }),
      );
    });
    await page.goto(
      urlFor('dev', '/kanto-smash/checkout?as=member&now=2026-10-25T12:00:00%2B08:00'),
    );
    await chooseHow(page, 'Pickup');
    await page.locator('#checkout-edit-details').click();
    await expect(page.locator('#checkout-keep')).toHaveCount(0);
    await page.locator('#checkout-name').fill('Juan M. Reyes');
    await page.locator('#checkout-phone').fill('09182223344');
    await page.getByRole('checkbox', { name: 'Save this name to my account too' }).click();
    await expect(page.getByRole('link', { name: 'Change it in my account' })).toBeVisible();
    await page.locator('#checkout-place-order').click({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/kanto-smash\/o\//, { timeout: 30_000 });
    // The same visit: the account menu, then Account.
    await page.getByRole('button', { name: 'Your account' }).click();
    await page.getByRole('menuitem', { name: 'Account', exact: true }).click();
    await expect(page.getByText('Juan M. Reyes').first()).toBeVisible({ timeout: 15_000 });
    expect(problems).toEqual([]);
  });
});
