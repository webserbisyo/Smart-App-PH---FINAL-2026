// A newer dashboard went live while this tab was open (every push to main deploys one). The old page then asks
// for files the new deploy no longer has: Vercel answers those with index.html, so the import fails. Whole
// pages already reload by themselves (TanStack's lazyRouteComponent); the parts a page loads later (Orders
// Calendar, Home and Members charts, the sign-up tour) did not, and showed the router's bare error screen.
// Here any missing file reloads the page onto the new version.
//
// The same error comes when the internet drops while a page opens. Safari then remembers the failure until the
// page loads again, so once the server answers the page has to reload too (T237). It never reloads before that:
// with no internet a reload can leave the phone with nothing on the screen.

const BUILD_ID = String(import.meta.env.VITE_BUILD_ID ?? 'dev');
// Automatic reloads in this tab: a few, so a file that is really gone can't make the page loop.
const RELOADS_KEY = 'smartapp:auto-reloads';
const RELOADS_MAX = 3;
const RELOADS_WINDOW_MS = 2 * 60_000;
const ANSWER_MS = 5000;

// Chrome and Edge, Firefox, Safari, and Vite's own CSS preload.
const MISSING_FILE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/;

/** The router's name for this error makes it reload at once, so a page's own file fails under this one. */
class MissingFileError extends Error {
  constructor(cause: unknown) {
    super('page file missing', { cause });
    this.name = 'MissingFileError';
  }
}

/** True when the error is a page part that could not be downloaded (a newer deploy, or no connection). */
export function isMissingFileError(error: unknown): boolean {
  if (error instanceof MissingFileError) return true;
  return error instanceof Error && MISSING_FILE.test(error.message);
}

export function asMissingFile(error: unknown): unknown {
  return isMissingFileError(error) ? new MissingFileError(error) : error;
}

/** The server really answers. `navigator.onLine` is true as soon as the Wi-Fi joins, often before that. */
export async function serverAnswers(): Promise<boolean> {
  if (!navigator.onLine) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_MS);
  try {
    // The worker never answers this file from a saved copy.
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** The automatic reloads of the last two minutes, from what this tab wrote down. */
export function recentReloads(raw: string | null, now: number): number[] {
  return (raw ?? '')
    .split(',')
    .map(Number)
    .filter((at) => at > 0 && at <= now && now - at < RELOADS_WINDOW_MS);
}

/**
 * Reloads by itself, at most 3 times in 2 minutes in this tab. False when it did not reload: the caller shows
 * Try again. Ask `serverAnswers` first.
 */
export function reloadByItself(): boolean {
  if (BUILD_ID === 'dev') return false;
  try {
    const now = Date.now();
    const recent = recentReloads(window.sessionStorage.getItem(RELOADS_KEY), now);
    if (recent.length >= RELOADS_MAX) return false;
    window.sessionStorage.setItem(RELOADS_KEY, [...recent, now].join(','));
  } catch {
    // Storage blocked: never reload, so a page can't loop.
    return false;
  }
  window.location.reload();
  return true;
}

/** Vite fires vite:preloadError when a lazy part's file can't load; reload once the server answers. */
export function listenForNewVersion(): void {
  let asking = false;
  window.addEventListener('vite:preloadError', () => {
    if (asking) return;
    asking = true;
    void serverAnswers().then((ok) => {
      asking = false;
      if (ok) reloadByItself();
    });
  });
}
