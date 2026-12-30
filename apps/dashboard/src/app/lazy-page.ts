import { lazyRouteComponent } from '@tanstack/react-router';
import { asMissingFile } from './new-version.js';

/**
 * A page that downloads its own file when first opened (T110). The router's own lazy pages reload the whole app
 * at once when that file can't load. With no internet that can leave a phone on the browser's error page in the
 * middle of a sale (T237), so the error goes to RouteError instead: it reloads only once the server answers.
 */
export function lazyPage<T extends Record<string, unknown>, K extends keyof T>(
  load: () => Promise<T>,
  name?: K,
) {
  return lazyRouteComponent(
    () => load().catch((error: unknown) => Promise.reject(asMissingFile(error))),
    name,
  );
}
