// The dashboard's only service worker (launch phase 5, Q2): new-order and payment-photo alerts, and since T179
// the app shell for offline New order. For every shop where no phone sells offline (all real shops: offline
// sales are on only for test and sample shops) it caches nothing and handles no page loads, exactly as before:
// the shell is kept only after a phone is turned on for offline sales (the page sends OFFLINE_SHELL_ON).
import {
  OFFLINE_ARMED_CACHE,
  OFFLINE_SHELL_OFF,
  OFFLINE_SHELL_ON,
  OFFLINE_SHELL_PREFIX,
  OFFLINE_SHELL_SKIP_WAITING,
  PUSH_ARRIVED,
  pushWords,
  readPushMessage,
} from '@smartapp/core';

interface ManifestEntry {
  url: string;
  revision: string | null;
}

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: (ManifestEntry | string)[] };

// The build's files (index.html, the app's scripts and styles, the shell font), from Serwist's build.
const MANIFEST = self.__SW_MANIFEST;
// One cache per build, so a page on the old build keeps its files until the new worker takes over (6.5 rule 6).
const SHELL_PREFIX = OFFLINE_SHELL_PREFIX;
const ARMED_CACHE = OFFLINE_ARMED_CACHE;
const PHOTOS_CACHE = 'smartapp-photos';
const PHOTOS_MAX = 150;
const NAV_TIMEOUT_MS = 4000;
// Never answered from a cache: the API (another origin anyway), the update check and this worker.
const NEVER = [/^\/api(\/|$)/, /^\/push-sw\.js$/, /^\/version\.json$/];

function manifestUrls(): string[] {
  return MANIFEST.map((e) => new URL(typeof e === 'string' ? e : e.url, self.location.origin).href);
}

function shellName(): string {
  // The build's own list names it: same files, same cache.
  let hash = 0;
  for (const e of MANIFEST) {
    const text = typeof e === 'string' ? e : `${e.url}@${e.revision ?? ''}`;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return `${SHELL_PREFIX}${(hash >>> 0).toString(36)}`;
}

// Whether a phone sells offline here: null until read (each time the worker wakes up).
let armedNow: boolean | null = null;

async function armed(): Promise<boolean> {
  armedNow = await caches.has(ARMED_CACHE);
  return armedNow;
}
void armed();

/**
 * One file of the shell, fresh from the server. The host answers a file it doesn't have with the page
 * itself, so a script that comes back as a page is refused rather than saved.
 */
async function fetchShellFile(url: string): Promise<Response> {
  const res = await fetch(url, { cache: 'reload' });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || (!url.endsWith('.html') && type.includes('text/html'))) {
    throw new Error('shell file missing');
  }
  return res;
}

/**
 * Saves this build's shell, the page itself last: only the page opens the app offline, so a half shell is never
 * used. What was saved before a lost connection stays, and the next try goes on from there (T237).
 */
async function saveShell(): Promise<void> {
  const cache = await caches.open(shellName());
  const keep = async (url: string) => {
    if (await cache.match(url, { ignoreVary: true })) return;
    await cache.put(url, await fetchShellFile(url));
  };
  const page = new URL('/index.html', self.location.origin).href;
  const urls = manifestUrls().filter((url) => url !== page);
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(keep));
  }
  await keep(page);
}

async function dropOldShells(): Promise<void> {
  const keep = shellName();
  for (const key of await caches.keys()) {
    if (key.startsWith(SHELL_PREFIX) && key !== keep) await caches.delete(key);
  }
}

async function turnOff(): Promise<void> {
  armedNow = false;
  for (const key of await caches.keys()) {
    if (key.startsWith(SHELL_PREFIX) || key === ARMED_CACHE || key === PHOTOS_CACHE) {
      await caches.delete(key);
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (!(await armed())) {
        // No offline phone: take over at once, as before (T117 Q2).
        await self.skipWaiting();
        return;
      }
      // An offline phone keeps the old worker until the page says it may switch (no sale is sending).
      await saveShell();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (await armed()) await dropOldShells();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data: unknown = event.data;
  const type =
    typeof data === 'object' && data !== null && 'type' in data && typeof data.type === 'string'
      ? data.type
      : '';
  if (type === OFFLINE_SHELL_ON) {
    event.waitUntil(
      (async () => {
        await caches.open(ARMED_CACHE);
        armedNow = true;
        await saveShell();
        await dropOldShells();
        event.source?.postMessage({ type: OFFLINE_SHELL_ON, ok: true });
      })().catch(() => event.source?.postMessage({ type: OFFLINE_SHELL_ON, ok: false })),
    );
  } else if (type === OFFLINE_SHELL_OFF) {
    event.waitUntil(turnOff());
  } else if (type === OFFLINE_SHELL_SKIP_WAITING) {
    event.waitUntil(self.skipWaiting());
  }
});

/** A page load: the network within 4 seconds, else the saved page (the app opens offline, 6.5 rule 3). */
async function page(request: Request): Promise<Response> {
  const saved = async () => {
    const cache = await caches.open(shellName());
    return (await cache.match(new URL('/index.html', self.location.origin).href)) ?? null;
  };
  try {
    const network = fetch(request);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    return (await saved()) ?? (await network);
  } catch {
    const fallback = await saved();
    if (fallback) return fallback;
    throw new Error('offline');
  }
}

/** A script, style or font of the app: the saved copy first (files are named by their content). */
async function file(request: Request): Promise<Response> {
  // ignoreVary: a module script asks with an Origin header and some hosts answer "Vary: Origin"; the saved
  // copy was fetched without one, and a file named by its content is the same file either way.
  const hit = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  // A part left out of the saved shell (charts, the QR reader) is kept once it has loaded, unless the phone
  // was turned off while it loaded (that would leave a shell behind).
  if (res.ok && (await armed())) await (await caches.open(shellName())).put(request, res.clone());
  return res;
}

/** Menu photos: the saved copy first, kept to the newest 150 (10.3, like the storefront). */
async function photo(request: Request): Promise<Response> {
  const hit = await caches.match(request, { cacheName: PHOTOS_CACHE, ignoreVary: true });
  if (hit) return hit;
  let res: Response;
  try {
    res = await fetch(request);
  } catch (error) {
    // No signal: another size or format of the same photo is just as good (T190).
    const sibling = await samePhoto(request.url);
    if (sibling) return sibling;
    throw error;
  }
  if ((res.ok || res.type === 'opaque') && (await armed())) {
    const cache = await caches.open(PHOTOS_CACHE);
    await cache.put(request, res.clone());
    const keys = await cache.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - PHOTOS_MAX))) await cache.delete(old);
  }
  return res;
}

// A sample photo's sizes and formats share one name: kanto-smash/items/burger-400.avif, …-800.webp.
const SIZED = /-\d+\.(?:avif|webp|jpe?g|png)$/;

async function samePhoto(url: string): Promise<Response | undefined> {
  if (!SIZED.test(url)) return undefined;
  const stem = url.replace(SIZED, '');
  const cache = await caches.open(PHOTOS_CACHE);
  const key = (await cache.keys()).find((k) => k.url.replace(SIZED, '') === stem);
  return key ? cache.match(key, { ignoreVary: true }) : undefined;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && NEVER.some((r) => r.test(url.pathname))) return;
  const kind =
    request.mode === 'navigate' && sameOrigin
      ? 'page'
      : sameOrigin && url.pathname.startsWith('/assets/')
        ? 'file'
        : request.destination === 'image'
          ? 'photo'
          : null;
  // Only while a phone sells offline; otherwise the browser loads everything as if there were no worker.
  if (!kind || armedNow === false) return;
  event.respondWith(
    (async () => {
      if (!(await armed())) return fetch(request);
      if (kind === 'page') return page(request);
      if (kind === 'file') return file(request);
      return photo(request);
    })(),
  );
});

function pushJson(data: PushMessageData | null): unknown {
  try {
    return data?.json();
  } catch {
    return null;
  }
}

// Always shows a notice, even for a push it can't read (X9): an iPhone drops a subscription that shows nothing.
self.addEventListener('push', (event) => {
  const push = readPushMessage(pushJson(event.data), {
    title: pushWords.fallbackTitle,
    body: pushWords.fallbackBody,
  });
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(push.title, {
        body: push.body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        ...(push.tag ? { tag: push.tag } : {}),
        data: { path: push.path },
      }),
      tellOpenPages(),
    ]),
  );
});

// Open dashboard tabs ask the server again at once (T147), so the order or payment photo shows in about a
// second. The message carries nothing about the push.
async function tellOpenPages(): Promise<void> {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of windows) page.postMessage({ type: PUSH_ARRIVED });
}

function pathOf(data: unknown): string {
  if (typeof data !== 'object' || data === null || !('path' in data)) return '/orders';
  const path = data.path;
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
    ? path
    : '/orders';
}

// A tap opens the order: an open dashboard tab moves to it, or a new one opens.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = pathOf(event.notification.data);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows[0];
      if (open) {
        await open.focus();
        if ('navigate' in open) await open.navigate(path);
        return;
      }
      await self.clients.openWindow(path);
    })(),
  );
});
