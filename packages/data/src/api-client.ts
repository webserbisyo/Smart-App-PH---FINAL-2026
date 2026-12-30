import { ApiErrorSchema, shopErrorWords, type ApiError, type ErrorCode } from '@smartapp/core';
import type { z } from 'zod';

export class ApiRequestError extends Error {
  readonly apiError: ApiError;

  constructor(apiError: ApiError) {
    super(apiError.message);
    this.name = 'ApiRequestError';
    this.apiError = apiError;
  }
}

/** The error code of a failed request ('unknown' for anything else), so screens word errors from it. */
export function errorCodeOf(error: unknown): ErrorCode {
  return error instanceof ApiRequestError ? error.apiError.code : 'unknown';
}

// Help mode (T134, audit M3): the shop this tab helps. The API's help cookie is shared by every tab, so each
// call names its tab's shop; when another tab moved help to another shop, the API answers support_moved
// instead of writing into the wrong shop.
let helpShop: string | null = null;

export function setHelpShop(shopId: string | null): void {
  helpShop = shopId;
}

/** A fresh key for one action (a dialog's Save): the API runs a retried write once (T134, audit S6). */
export function newRequestKey(): string {
  return crypto.randomUUID();
}

/** The header that carries the key; without a key, no header. */
export function sendOnce(requestKey: string | undefined): Record<string, string> {
  return requestKey ? { 'Idempotency-Key': requestKey } : {};
}

export async function fetchApi<T>(
  url: string,
  schema: z.ZodType<T>,
  options?: RequestInit,
): Promise<T> {
  let res: Response;
  // The owner's session rides in httpOnly cookies set by the API (T116), so every call sends them; our own
  // header marks the call as ours (the API refuses writes without it: a CSRF guard).
  const headers = new Headers(options?.headers);
  headers.set('x-smartapp', '1');
  if (helpShop) headers.set('x-help-shop', helpShop);
  try {
    res = await fetch(url, { ...options, headers, credentials: options?.credentials ?? 'include' });
  } catch {
    // The request never left the phone or got no answer: word it as offline, not a server error.
    throw new ApiRequestError({ status: 0, code: 'offline', message: shopErrorWords('offline') });
  }
  if (!res.ok) {
    let errorJson: unknown = null;
    try {
      errorJson = await res.json();
    } catch {
      // Non-JSON response
    }
    const parsed = ApiErrorSchema.safeParse(errorJson);
    if (parsed.success) {
      throw new ApiRequestError(parsed.data);
    }
    throw new ApiRequestError({
      status: res.status,
      code: 'unknown',
      message: shopErrorWords('unknown'),
    });
  }
  const json: unknown = await res.json();
  return schema.parse(json);
}

/**
 * fetchApi that gives up after a while. On weak wifi a request can hang for minutes without failing, and a screen
 * that asks again by itself would stand still without saying so (T228).
 */
export async function fetchApiWithin<T>(
  ms: number,
  url: string,
  schema: z.ZodType<T>,
  options?: RequestInit,
): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await fetchApi(url, schema, { ...options, signal: stop.signal });
  } catch (error) {
    if (!stop.signal.aborted || error instanceof ApiRequestError) throw error;
    // Cut off in the middle of the answer.
    throw new ApiRequestError({ status: 0, code: 'offline', message: shopErrorWords('offline') });
  } finally {
    clearTimeout(timer);
  }
}
