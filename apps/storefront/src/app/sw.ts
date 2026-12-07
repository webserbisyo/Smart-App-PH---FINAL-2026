// The storefront's one service worker (T13, decision T26), built by the /serwist route. Every shop app
// shares it at scope "/". Caching table: docs/decisions.md T26 and the PR body.
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from 'serwist';
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist, StaleWhileRevalidate } from 'serwist';
import { PUSH_ARRIVED, pushWords, readPushMessage } from '@smartapp/core';
import { isPrivateUrl, keepsOffline } from '../features/install/cache-rules';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const DAY = 24 * 60 * 60;

const SHOP_PAGES = 'shop-pages-2';
// The cache before 2026-12-07, which could hold two copies of one page (see the shop pages rule below).
const OLD_SHOP_PAGES = 'shop-pages';

function withoutSearch(address: string): string {
  const url = new URL(address);
  url.search = '';
  return url.href;
}

function isPageRequest(request: Request, url: URL): boolean {
  return request.headers.get('RSC') !== '1' && !url.searchParams.has('_rsc');
}

const runtimeCaching: RuntimeCaching[] = [
  { matcher: ({ url, sameOrigin }) => sameOrigin && isPrivateUrl(url), handler: new NetworkOnly() },
  {
    // Hashed file names never change, so the first copy is the right one.
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/_next/static/'),
    handler: new CacheFirst({
      cacheName: 'next-static',
      plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * DAY })],
    }),
  },
  {
    // Product, banner and brand photos (/demo/**, later the storage host) and the art.
    matcher: ({ request, sameOrigin }) => sameOrigin && request.destination === 'image',
    handler: new CacheFirst({
      cacheName: 'shop-images',
      plugins: [
        new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * DAY, maxAgeFrom: 'last-used' }),
      ],
    }),
  },
  {
    // The saved copy opens at once and a fresh one is fetched behind it for next time (decision T6, back
    // from T32's 3 s network wait in R47); the page itself refetches menu, stock and open/closed on load.
    // Never opened before: the network, then the offline page.
    matcher: ({ request, url, sameOrigin }) =>
      sameOrigin && keepsOffline(url.pathname) && isPageRequest(request, url),
    // One saved copy per page, kept under its address without the ?part (2026-12-07). The old cache matched
    // with ignoreSearch, so `/<shop>` and `/<shop>?fresh=8` were two copies and the older one always opened:
    // a new look never showed in the installed app.
    handler: new StaleWhileRevalidate({
      cacheName: SHOP_PAGES,
      plugins: [
        { cacheKeyWillBeUsed: ({ request }) => withoutSearch(request.url) },
        new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 7 * DAY }),
      ],
    }),
  },
  // Every other page goes to the network; one that can't load shows the offline page.
  { matcher: ({ request }) => request.mode === 'navigate', handler: new NetworkOnly() },
];

const precacheEntries = self.__SW_MANIFEST;

const serwist = new Serwist({
  // Empty in `next dev` (Serwist skips the precache there).
  ...(precacheEntries ? { precacheEntries } : {}),
  precacheOptions: { cleanupOutdatedCaches: true },
  // A new version waits until the customer taps Refresh (never reloads a form by itself).
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [{ url: '/~offline', matcher: ({ request }) => request.destination === 'document' }],
  },
});

serwist.addEventListeners();

// This version's pages live in SHOP_PAGES; the old copies go once it takes over.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete(OLD_SHOP_PAGES));
});

// This version's name (the offline page's revision, which follows the shop app's own files), so the page
// shows "New version ready" once per version and never again after a Refresh that landed early (T130).
const version =
  precacheEntries?.find(
    (entry): entry is PrecacheEntry => typeof entry !== 'string' && entry.url === '/~offline',
  )?.revision ?? 'dev';

self.addEventListener('message', (event) => {
  const data: unknown = event.data;
  if (isRecord(data) && data.type === 'GET_VERSION') event.ports[0]?.postMessage(version);
});

// Order status pushes (T13, launch phase 5). The API words the message in the Declarative Web Push shape;
// the worker shows it and opens the receipt. A push it can't read still shows a notice (X9): an iPhone drops
// a subscription whose push shows nothing.
function pushJson(data: PushMessageData | null): unknown {
  try {
    return data?.json();
  } catch {
    return null;
  }
}

self.addEventListener('push', (event) => {
  const push = readPushMessage(pushJson(event.data), {
    title: pushWords.fallbackTitle,
    body: pushWords.fallbackBody,
  });
  // Android shows the shop's icon, its badge in the status bar and the news photo (iPhone ignores them).
  // `image` is a Chrome option the DOM types leave out, so the options are built apart from the call.
  const options: NotificationOptions & { image?: string } = {
    body: push.body,
    ...(push.tag ? { tag: push.tag } : {}),
    ...(push.icon ? { icon: push.icon } : {}),
    ...(push.badge ? { badge: push.badge } : {}),
    ...(push.image ? { image: push.image } : {}),
    data: { url: push.path },
  };
  event.waitUntil(
    Promise.all([self.registration.showNotification(push.title, options), tellOpenPages()]),
  );
});

// Open pages of the shop ask the server again at once (T147): the order step or payment check shows in about
// a second. The message carries nothing about the push.
async function tellOpenPages(): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of windows) page.postMessage({ type: PUSH_ARRIVED });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function sameOriginPath(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
    ? value
    : null;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const url = isRecord(data) ? sameOriginPath(data.url) : null;
  if (!url) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const exact = windows.find((client) => client.url.endsWith(url));
      if (exact) {
        await exact.focus();
        return;
      }
      // The app is already open on another page: move that window, so a tap never stacks a second one (T145).
      const open = windows[0];
      if (open) {
        const focused = await open.focus().catch(() => open);
        const moved = await focused.navigate(url).catch(() => null);
        if (moved) return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
