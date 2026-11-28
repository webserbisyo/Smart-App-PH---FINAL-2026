// The storefront's "New version ready · Refresh" bar (T13, T124, T130), loaded by AppWorker only when a new
// version of the service worker is waiting.
// The update bar: one at a time, and once per new version in this visit (a Refresh that came back on the
// old version, or a bar closed with X, doesn't bring the same version's bar back).
let offer: 'idle' | 'checking' | 'shown' = 'idle';
const SHOWN_KEY = 'smartapp:update-shown';
const VERSION_WAIT_MS = 1000;
// Refresh waits for the new version to take over, then reloads. The fallback still reloads when the browser
// never says so (iPhone Home Screen apps) or the old version stays busy; the bar then doesn't come back.
const RELOAD_FALLBACK_MS = 5000;

function readShown(): string | null {
  try {
    return window.sessionStorage.getItem(SHOWN_KEY);
  } catch {
    return null;
  }
}

function writeShown(version: string): void {
  try {
    window.sessionStorage.setItem(SHOWN_KEY, version);
  } catch {
    // Blocked storage: the bar may show again after a reload, as before.
  }
}

/** The waiting worker's version name (sw.ts), or null when it doesn't answer (an older worker). */
function workerVersion(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), VERSION_WAIT_MS);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      const value: unknown = event.data;
      resolve(typeof value === 'string' ? value : null);
    };
    worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}

function reloadOnNewVersion(): void {
  let reloading = false;
  const reload = () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  void navigator.serviceWorker
    .getRegistration()
    .then((registration) => {
      const waiting = registration?.waiting;
      // Nothing waiting: the new version already took over (another tab or the installed app).
      if (!waiting) return reload();
      waiting.addEventListener('statechange', () => {
        if (waiting.state === 'activated' || waiting.state === 'redundant') reload();
      });
      waiting.postMessage({ type: 'SKIP_WAITING' });
    })
    .catch(reload);
  window.setTimeout(reload, RELOAD_FALLBACK_MS);
}

/**
 * Shows the bar through `show` (AppWorker's toast) when a new version waits and its bar wasn't shown in this
 * visit; Refresh hands over to the new version and reloads once it runs.
 */
export async function offerUpdate(show: (refresh: () => void) => void): Promise<void> {
  if (offer !== 'idle') return;
  offer = 'checking';
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  const waiting = registration?.waiting;
  const version = waiting ? await workerVersion(waiting) : null;
  if (!waiting || (version !== null && readShown() === version)) {
    offer = 'idle';
    return;
  }
  offer = 'shown';
  if (version !== null) writeShown(version);
  show(reloadOnNewVersion);
}
