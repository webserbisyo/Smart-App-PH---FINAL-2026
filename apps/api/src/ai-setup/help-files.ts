import type { IncomingMessage } from 'node:http';
import { AI_LIMITS } from '@smartapp/core';

export const READ_PATH = '/owner/ai-setup/read';
// Base64 is a third longer than the files, plus the text and the names.
export const READ_BODY_BYTES = Math.ceil((AI_LIMITS.totalBytes * 4) / 3) + 200_000;

/**
 * Which request may bring files with it (T254): only this one route, and only from a tab that says it helps a
 * shop. Everything else keeps the 100 kB limit; the service still checks who is asking.
 */
export const bringsFiles = (req: IncomingMessage): boolean =>
  req.method === 'POST' &&
  (req.url ?? '').split('?')[0] === READ_PATH &&
  typeof req.headers['x-help-shop'] === 'string' &&
  /(?:^|;\s*)(?:__Host-)?sa_help=/.test(req.headers.cookie ?? '') &&
  (req.headers['content-type'] ?? '').startsWith('application/json');
