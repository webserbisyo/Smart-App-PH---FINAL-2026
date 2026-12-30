// The shop's Messenger, Facebook page and Google review links (T156). Owners paste whatever their phone
// copied: a username, an m.me link, a facebook.com page or profile link, a messenger.com chat. One reader
// keeps the part each button needs (Settings and NestJS on save, NestJS again when the storefront reads),
// and every place that opens Messenger builds the same address with `messengerUrl`.

export type LinkResult<T> = { ok: true; value: T } | { ok: false };

const FACEBOOK_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'mbasic.facebook.com',
  'business.facebook.com',
  'fb.com',
  'www.fb.com',
]);
const M_ME_HOSTS = new Set(['m.me', 'www.m.me']);
const MESSENGER_HOSTS = new Set(['messenger.com', 'www.messenger.com']);

// facebook.com paths that are never a page or a person, so they can't open a chat.
const NOT_A_PAGE = new Set([
  'groups',
  'share',
  'sharer',
  'sharer.php',
  'events',
  'watch',
  'photo',
  'photo.php',
  'photos',
  'story.php',
  'permalink.php',
  'marketplace',
  'reel',
  'reels',
  'login',
  'login.php',
  'home.php',
  'hashtag',
  'search',
  'help',
  'settings',
  'messages',
  'dialog',
  'l.php',
]);

// A Facebook username (letters, numbers, dots) or a numeric page or profile id.
const HANDLE = /^[A-Za-z0-9.]{2,100}$/;

function asUrl(text: string): URL | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function pathParts(url: URL): string[] {
  return url.pathname
    .split('/')
    .map((p) => decodeURIComponent(p).trim())
    .filter(Boolean);
}

function cleanHandle(raw: string | undefined): string | null {
  if (!raw) return null;
  const handle = raw.replace(/^@/, '').replace(/\.+$/, '');
  return HANDLE.test(handle) ? handle : null;
}

/** The handle of a facebook.com page or profile link, or null when the link is not one. */
function facebookHandle(url: URL): string | null {
  const parts = pathParts(url);
  const first = parts[0]?.toLowerCase();
  if (!first) return null;
  if (first === 'profile.php') return cleanHandle(url.searchParams.get('id') ?? undefined);
  // facebook.com/messages/t/<name> is the web inbox's chat with that page.
  if (first === 'messages' && parts[1] === 't') return cleanHandle(parts[2]);
  // Old style: facebook.com/pages/Shop-Name/123456 and facebook.com/people/Name/123456.
  if (first === 'pages' || first === 'people' || first === 'pg') {
    const id = parts.find((p) => /^\d{5,}$/.test(p));
    if (id) return id;
    return first === 'pg' ? cleanHandle(parts[1]) : null;
  }
  if (NOT_A_PAGE.has(first)) return null;
  return cleanHandle(parts[0]);
}

/**
 * The Messenger name to put after m.me/: from "halodessert", "@halodessert", "m.me/halodessert",
 * "facebook.com/halodessert", "facebook.com/profile.php?id=123", "messenger.com/t/halodessert".
 * Null for an empty box; not ok for a link that can't open a chat (a group, a post, another site).
 */
export function messengerHandle(input: string): LinkResult<string> | null {
  const text = input.trim();
  if (!text) return null;
  const plain = cleanHandle(text);
  if (plain && !text.includes('/')) return { ok: true, value: plain };
  const url = asUrl(text);
  if (!url) return { ok: false };
  const host = url.hostname.toLowerCase();
  let handle: string | null = null;
  if (M_ME_HOSTS.has(host)) handle = cleanHandle(pathParts(url)[0]);
  else if (MESSENGER_HOSTS.has(host)) {
    const parts = pathParts(url);
    handle = parts[0] === 't' ? cleanHandle(parts[1]) : null;
  } else if (FACEBOOK_HOSTS.has(host)) handle = facebookHandle(url);
  return handle ? { ok: true, value: handle } : { ok: false };
}

/**
 * What the storefront gets in the Messenger field (T156): the clean name, or null when the saved value
 * can't open a chat. NestJS reads it this way, so a full facebook.com link saved before T156 (the Halo
 * staging bug) opens the chat without a data fix, and the storefront needs no link reader of its own.
 */
export function savedMessenger(saved: string | null): string | null {
  const result = saved ? messengerHandle(saved) : null;
  return result?.ok ? result.value : null;
}

/**
 * The m.me address that opens a chat with the shop, from the clean name the storefront gets
 * (`savedMessenger`), with the order as its text when given. Small on purpose: the storefront's first
 * JavaScript is at its limit. Null when there is no name.
 */
export function messengerUrl(handle: string | null | undefined, text?: string): string | null {
  const name = handle?.trim().replace(/^@/, '');
  if (!name) return null;
  const base = `https://m.me/${encodeURIComponent(name)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * A Facebook page or profile link, tidied: https added, m.facebook.com and fb.com become
 * www.facebook.com, tracking bits dropped (only profile.php keeps its id).
 */
export function facebookPageUrl(input: string): LinkResult<string> | null {
  const text = input.trim();
  if (!text) return null;
  const url = asUrl(text.replace(/^@/, ''));
  if (!url) return { ok: false };
  const host = url.hostname.toLowerCase();
  if (host === 'fb.me' || host === 'www.fb.me') {
    const handle = cleanHandle(pathParts(url)[0]);
    return handle ? { ok: true, value: `https://www.facebook.com/${handle}` } : { ok: false };
  }
  if (!FACEBOOK_HOSTS.has(host)) {
    // A bare page name, like "halodessert".
    const handle = !text.includes('/') && !text.includes('.') ? cleanHandle(text) : null;
    return handle ? { ok: true, value: `https://www.facebook.com/${handle}` } : { ok: false };
  }
  const parts = pathParts(url);
  const first = parts[0]?.toLowerCase();
  if (!first || NOT_A_PAGE.has(first)) return { ok: false };
  if (first === 'profile.php') {
    const id = url.searchParams.get('id');
    return id && /^\d+$/.test(id)
      ? { ok: true, value: `https://www.facebook.com/profile.php?id=${id}` }
      : { ok: false };
  }
  return { ok: true, value: `https://www.facebook.com/${parts.map(encodeURIComponent).join('/')}` };
}

const GOOGLE_REVIEW_HOSTS = new Set([
  'g.page',
  'maps.app.goo.gl',
  'goo.gl',
  'g.co',
  'search.google.com',
  'www.google.com',
  'google.com',
  'maps.google.com',
  'www.google.com.ph',
  'google.com.ph',
  'business.google.com',
]);

/** A Google review link (g.page/r/…, maps.app.goo.gl/…, search.google.com/local/writereview?…), https added. */
export function googleReviewUrl(input: string): LinkResult<string> | null {
  const text = input.trim();
  if (!text) return null;
  const url = asUrl(text);
  if (!url || !GOOGLE_REVIEW_HOSTS.has(url.hostname.toLowerCase())) return { ok: false };
  if (url.hostname.toLowerCase() === 'goo.gl' && !url.pathname.startsWith('/maps')) {
    return { ok: false };
  }
  url.protocol = 'https:';
  return { ok: true, value: url.toString() };
}

/** Where the shop's pin or address opens in Google Maps (no Maps API, decision Location A). */
export function directionsUrl(contact: {
  showAddress: boolean;
  pin: { lat: number; lng: number } | null;
  address: string | null;
}): string | null {
  if (!contact.showAddress) return null;
  if (contact.pin) {
    return `https://www.google.com/maps/search/?api=1&query=${contact.pin.lat},${contact.pin.lng}`;
  }
  if (contact.address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`;
  }
  return null;
}

/**
 * The contact a customer's phone may read (T229). A shop that turned Show my address off, like one run from
 * home, keeps its address to itself: it never leaves the API, so nobody finds it in the page's data either.
 */
export function customerContact<T extends { showAddress: boolean; address: string | null }>(
  contact: T,
): T {
  return contact.showAddress ? contact : { ...contact, address: null };
}
