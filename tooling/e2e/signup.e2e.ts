import { expect, test, type Page } from '@playwright/test';
import { CODE, fakeWorld, pixelIds, sentTo, serverIds, sessionFor } from './signup.fake.js';

// What sign up must never lose (T215): the saved draft, the email code, an owner signed in without a shop,
// and Meta hearing each event once with one id. Run on the form before T215 first, then kept for the new one.

const EMAIL = 'nena@example.com';
const AD = '/signup?utm_source=facebook&utm_campaign=dec-food&fbclid=abc123';

// ---------- the form's own steps ----------
const SHOP = 'Aling Nena';
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const madeTitle = `${SHOP} is ready to set up`;

/** Step 1: the shop. */
async function yourShop(page: Page, kind: 'food' | 'retail' = 'food'): Promise<void> {
  await page.getByLabel('Shop name').fill(SHOP);
  await page
    .getByRole('button', { name: kind === 'food' ? 'We prepare it' : 'It is ready to sell' })
    .click();
}
async function toReachUs(page: Page, kind: 'food' | 'retail' = 'food'): Promise<void> {
  await yourShop(page, kind);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(heading(page, 'Where do we reach you?')).toBeVisible();
}
/** Step 2, filled in and not sent. */
async function reachUs(page: Page, email = EMAIL, kind: 'food' | 'retail' = 'food'): Promise<void> {
  await toReachUs(page, kind);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mobile number').fill('09175550142');
  await page.getByRole('checkbox').check();
}
const sendCode = (page: Page) => page.getByRole('button', { name: 'Send my code' });
async function toCode(page: Page, email = EMAIL, kind: 'food' | 'retail' = 'food'): Promise<void> {
  await reachUs(page, email, kind);
  await sendCode(page).click();
  await expect(heading(page, 'Check your email')).toBeVisible();
}
async function typeCode(page: Page, code = CODE): Promise<void> {
  await page.getByLabel('Code', { exact: true }).fill(code);
}
const madeShop = (page: Page) => expect(heading(page, madeTitle)).toBeVisible();

async function open(page: Page, path = '/signup'): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible({ timeout: 45_000 });
}

test('PageView: once, one id, with the ad, the click and the page address', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page, AD);
  await expect.poll(() => pixelIds(world, 'PageView')).toHaveLength(1);
  expect(serverIds(world, 'PageView')).toEqual(pixelIds(world, 'PageView'));
  const [seen] = sentTo(world, '/track');
  expect(seen).toMatchObject({ source: { channel: 'facebook_ad', campaign: 'dec-food' } });
  expect(seen?.['fbc']).toMatch(/^fb\.1\.\d{13}\.abc123$/);
  expect(seen?.['pageUrl']).toContain('/signup?utm_source=facebook');
});

for (const kind of ['food', 'retail'] as const)
  test(`a whole sign-up (${kind}): Lead and CompleteRegistration once each, ids shared`, async ({
    page,
  }) => {
    const world = await fakeWorld(page);
    await open(page, AD);
    await toCode(page, EMAIL, kind);
    // The last number opens the shop by itself.
    await typeCode(page);
    await madeShop(page);
    for (const name of ['Lead', 'CompleteRegistration']) {
      expect(pixelIds(world, name)).toHaveLength(1);
      expect(serverIds(world, name)).toEqual(pixelIds(world, name));
    }
    const [lead] = sentTo(world, '/signup/leads');
    expect(lead).toMatchObject({
      email: EMAIL,
      phone: '+639175550142',
      source: { channel: 'facebook_ad', campaign: 'dec-food' },
      fbp: 'fb.1.1700000000000.1234567890',
      shopName: SHOP,
      shopKind: kind,
    });
    expect(lead?.['fbc']).toMatch(/abc123$/);
    expect(String(lead?.['termsVersion'])).not.toBe('');
    const [shop] = sentTo(world, '/signup/shop');
    expect(shop).toMatchObject({ leadId: `lead-${EMAIL}`, shop: { shopName: 'Aling Nena', kind } });
    expect(shop?.['fbp']).toBe('fb.1.1700000000000.1234567890');
  });

test('going back and sending again, or tapping twice, is still one Lead', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await reachUs(page);
  await sendCode(page).dblclick();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  expect(sentTo(world, '/signup/leads')).toHaveLength(1);
  await page.getByRole('button', { name: 'Wrong email? Go back' }).click();
  await sendCode(page).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  expect(pixelIds(world, 'Lead')).toHaveLength(1);
});

test('a refresh on the code step comes back there, with no second Lead', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await toCode(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(page.getByText(EMAIL).first()).toBeVisible();
  expect(pixelIds(world, 'Lead')).toHaveLength(1);
  const draft = await page.evaluate(() => localStorage.getItem('sa-signup-draft'));
  expect(draft).not.toMatch(/password/i);
  await typeCode(page);
  await madeShop(page);
  // The shop typed before the refresh is the one that is made.
  expect(sentTo(world, '/signup/shop')[0]).toMatchObject({ shop: { shopName: SHOP } });
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem('sa-signup-draft'))).toBeNull();
});

test('Log in offers the way back to a waiting code', async ({ page }) => {
  await fakeWorld(page);
  await open(page);
  await toCode(page);
  await page.goto('/login');
  await expect(page.getByText('Finish signing up')).toBeVisible();
  await page.getByRole('button', { name: 'Continue sign-up' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
});

test('a wrong code says so and makes nothing; a new code can be sent', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await toCode(page);
  await typeCode(page, '999999');
  await expect(page.getByText("That code didn't work.", { exact: false })).toBeVisible();
  expect(sentTo(world, '/signup/shop')).toHaveLength(0);
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect.poll(() => sentTo(world, '/auth/sign-up/resend')).toHaveLength(1);
});

test('asked again within a minute: the code from a moment ago still works', async ({ page }) => {
  const world = await fakeWorld(page);
  world.failNext.set('/auth/sign-up', { status: 429, code: 'rate_limited' });
  await open(page);
  await toCode(page);
  await expect(page.getByText('We sent you a code a moment ago.', { exact: false })).toBeVisible();
});

test('an email that already has a shop is told to log in: no Lead', async ({ page }) => {
  const world = await fakeWorld(page);
  world.failNext.set('/signup/leads', { status: 409, code: 'email_taken' });
  await open(page);
  await reachUs(page);
  await sendCode(page).click();
  await expect(page.getByText('This email already has a shop.', { exact: false })).toBeVisible();
  expect(pixelIds(world, 'Lead')).toHaveLength(0);
});

test('signed in without a shop: only the shop is left, and it counts once', async ({ page }) => {
  const world = await fakeWorld(page, { session: sessionFor(EMAIL) });
  await open(page);
  await expect(page.getByRole('link', { name: 'Log out' })).toBeVisible();
  await yourShop(page, 'retail');
  await page.getByRole('button', { name: 'Open my shop' }).click();
  await madeShop(page);
  expect(sentTo(world, '/signup/leads')).toHaveLength(0);
  expect(sentTo(world, '/auth/sign-up')).toHaveLength(0);
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(1);
});

test('a shop that was made already opens, and counts nothing here', async ({ page }) => {
  const world = await fakeWorld(page, { session: sessionFor(EMAIL) });
  world.failNext.set('/signup/shop', { status: 409, code: 'already_has_shop' });
  await open(page);
  await yourShop(page);
  await page.getByRole('button', { name: 'Open my shop' }).click();
  await expect.poll(() => sentTo(world, '/signup/shop')).toHaveLength(1);
  await page.waitForTimeout(500);
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(0);
});

test('Contact: one tap on Messenger, one id', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await page.context().route('https://m.me/**', (route) => route.fulfill({ body: 'chat' }));
  await page.getByText('Ask us on Messenger').click();
  await expect.poll(() => pixelIds(world, 'Contact')).toHaveLength(1);
  await expect.poll(() => serverIds(world, 'Contact')).toEqual(pixelIds(world, 'Contact'));
});

test('no pixel outside sign up, and none for Super Admin', async ({ page }) => {
  const world = await fakeWorld(page);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible({ timeout: 45_000 });
  expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
  world.session = sessionFor('founder@example.com', { isAdmin: true, needsPassword: false });
  await page.goto('/signup');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
  expect(world.pixel).toHaveLength(0);
});

test('a corrected email: the new address gets the code, and Meta hears no second Lead', async ({
  page,
}) => {
  const world = await fakeWorld(page);
  await open(page);
  await toCode(page, 'worng@example.com');
  await page.getByRole('button', { name: 'Wrong email? Go back' }).click();
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await sendCode(page).click();
  await expect(page.getByText(EMAIL).first()).toBeVisible();
  await expect(heading(page, 'Check your email')).toBeVisible();
  const leads = sentTo(world, '/signup/leads');
  expect(leads.map((l) => [l['email'], l['leadSent']])).toEqual([
    ['worng@example.com', false],
    [EMAIL, true],
  ]);
  await typeCode(page);
  await madeShop(page);
  expect(sentTo(world, '/signup/shop')[0]).toMatchObject({ leadId: `lead-${EMAIL}` });
  expect(pixelIds(world, 'Lead')).toHaveLength(1);
});

test('the code worked but the shop did not save: one more tap, no second code, counted once', async ({
  page,
}) => {
  const world = await fakeWorld(page);
  world.failNext.set('/signup/shop', { status: 500, code: 'unknown' });
  await open(page);
  await toCode(page);
  await typeCode(page);
  await expect(page.getByRole('alert').first()).toBeVisible();
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(0);
  // A refresh here changes nothing: signed in, with the shop still filled in.
  await page.reload();
  await expect(page.getByLabel('Shop name')).toHaveValue(SHOP);
  await page.getByRole('button', { name: 'Open my shop' }).click();
  await madeShop(page);
  expect(sentTo(world, '/auth/sign-up/verify')).toHaveLength(1);
  expect(sentTo(world, '/signup/shop')[1]).toMatchObject({ leadId: `lead-${EMAIL}` });
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(1);
  expect(serverIds(world, 'CompleteRegistration').at(-1)).toBe(
    pixelIds(world, 'CompleteRegistration')[0],
  );
});

test('a refresh on step 2 keeps the shop; Back keeps everything', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await toReachUs(page, 'retail');
  await page.reload();
  await expect(heading(page, 'Where do we reach you?')).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(EMAIL);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByLabel('Shop name')).toHaveValue(SHOP);
  await expect(page.getByRole('button', { name: 'It is ready to sell' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(EMAIL);
  // No code was asked for, so Log in has nothing to continue.
  expect(world.calls.filter((c) => c.path.startsWith('/signup/'))).toHaveLength(0);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(page.getByText('Finish signing up')).toHaveCount(0);
});

test('the finish screen opens the dashboard; coming back to sign up does not start again', async ({
  page,
}) => {
  const world = await fakeWorld(page);
  await open(page);
  await toCode(page);
  await typeCode(page);
  await madeShop(page);
  for (const row of ['Menu photo', 'Logo and colour', 'City and Facebook page', 'Your name'])
    await expect(page.getByText(row, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open my dashboard' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  expect(await page.evaluate(() => 'fbq' in window)).toBe(false);
  await page.goto('/signup');
  await page.waitForURL((url) => url.pathname === '/');
  expect(sentTo(world, '/signup/shop')).toHaveLength(1);
  expect(pixelIds(world, 'CompleteRegistration')).toHaveLength(1);
});

test('#retail opens on the ready-made side; the shop name shows as it is typed', async ({
  page,
}) => {
  await fakeWorld(page);
  await open(page, '/signup#retail');
  await expect(page.getByRole('button', { name: 'It is ready to sell' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Products, sizes and colours', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Your shop's own app");
  await page.getByLabel('Shop name').fill(SHOP);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SHOP);
});

test('empty boxes say what to type, and take the focus', async ({ page }) => {
  const world = await fakeWorld(page);
  await open(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Type your shop name.')).toBeVisible();
  await expect(page.getByLabel('Shop name')).toBeFocused();
  await toReachUs(page);
  await sendCode(page).click();
  for (const text of [
    'Type an email like maria@gmail.com.',
    'Type a mobile number like 0917 555 0142.',
    'Tick the box to continue.',
  ])
    await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused();
  expect(sentTo(world, '/signup/leads')).toHaveLength(0);
});

for (const width of [360, 390, 890, 1280])
  test(`every step fits ${width} px with 44 px targets and no console errors`, async ({ page }) => {
    const said: string[] = [];
    page.on('console', (m) => {
      // TanStack Router's own lazy pages say this on development builds (Log in too, before its first paint);
      // the production build of React has no such message.
      if (m.text().includes('conditional-use-of-use')) return;
      if (m.type() === 'error' || m.type() === 'warning') said.push(m.text());
    });
    page.on('pageerror', (e) => said.push(e.message));
    await page.setViewportSize({ width, height: 844 });
    await fakeWorld(page);
    await open(page);
    const fits = async (step: string) => {
      const found = await page.evaluate(() => {
        const small = [
          ...document.querySelectorAll('main :is(button, a, input:not([type=checkbox]))'),
        ]
          .filter((el) => el.checkVisibility() && !el.closest('label') && !el.closest('[inert]'))
          .map((el) => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 1 && box.height > 1 && box.height < 44)
          .map(({ el, box }) => `${el.textContent?.trim().slice(0, 30)} ${Math.round(box.height)}`);
        return { small, extra: document.documentElement.scrollWidth - window.innerWidth };
      });
      expect(found, step).toEqual({ small: [], extra: 0 });
    };
    await fits('shop');
    await toReachUs(page);
    await fits('reach');
    await page.getByLabel('Email', { exact: true }).fill(EMAIL);
    await page.getByLabel('Mobile number').fill('09175550142');
    await page.getByRole('checkbox').check();
    await sendCode(page).click();
    await expect(heading(page, 'Check your email')).toBeVisible();
    await fits('code');
    await typeCode(page);
    await madeShop(page);
    await fits('finish');
    expect(said).toEqual([]);
  });
