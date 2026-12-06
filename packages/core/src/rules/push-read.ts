// What a service worker shows for a push (launch phase 5, X9). The API sends the Declarative Web Push shape
// (R5); older pushes used a flat { title, body, url }. Anything unreadable still shows a notice: an iPhone
// drops a subscription whose push shows nothing (R4).

export interface ShownPush {
  title: string;
  body: string;
  /** A path on the worker's own address, so the backup address opens its own copy. */
  path: string;
  tag: string | undefined;
  /** Android's pictures (2026-12-05): the shop icon, the status-bar badge and the news photo. */
  icon: string | undefined;
  badge: string | undefined;
  image: string | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.slice(0, max) : null;
}

/** A picture address a notification may load: https only (a picture is fetched, never opened). */
function pictureUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512) return undefined;
  try {
    return new URL(value).protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** A same-site path from an absolute link or a path; never another site's address. */
export function pushPath(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export function readPushMessage(
  value: unknown,
  fallback: { title: string; body: string },
): ShownPush {
  const shape = isRecord(value) && isRecord(value.notification) ? value.notification : value;
  if (!isRecord(shape)) {
    return {
      ...fallback,
      path: '/',
      tag: undefined,
      icon: undefined,
      badge: undefined,
      image: undefined,
    };
  }
  return {
    title: text(shape.title, 80) ?? fallback.title,
    body: text(shape.body, 240) ?? fallback.body,
    path: pushPath(shape.navigate) ?? pushPath(shape.url) ?? '/',
    tag: text(shape.tag, 64) ?? undefined,
    icon: pictureUrl(shape.icon),
    badge: pictureUrl(shape.badge),
    image: pictureUrl(shape.image),
  };
}

/**
 * What a service worker tells the open pages when a push arrives (T147): they ask the server again at once,
 * so an order or payment photo shows about a second after its push instead of at the next 5 to 15 s check.
 * It carries nothing about the push itself.
 */
export const PUSH_ARRIVED = 'smartapp:push-arrived';

export function isPushArrived(data: unknown): boolean {
  return isRecord(data) && data.type === PUSH_ARRIVED;
}
