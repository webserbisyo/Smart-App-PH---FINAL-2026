// An uploader over the data adapter (T180): the same outcomes as webUploader, for a build that reads sample
// data (the mock adapter) or any adapter that throws ApiRequestError. Never throws.
import type { OfflineSale, OfflineSaleUploadV1, OfflineUploadAnswer } from '@smartapp/core';
import { ApiRequestError } from '../../api-client.js';
import { toUpload } from './build-sale.js';
import type { UploadOutcome, Uploader } from './ports.js';

export function outcomeOfError(error: unknown): UploadOutcome {
  if (!(error instanceof ApiRequestError)) return { kind: 'server_error' };
  const { status, code } = error.apiError;
  if (status === 0 || code === 'offline') return { kind: 'network' };
  if (status === 401 || code === 'not_signed_in') return { kind: 'signed_out' };
  if (status === 429) return { kind: 'rate_limited', retryAfterMs: null };
  if (status >= 500 || status === 408) return { kind: 'server_error' };
  return { kind: 'refused', code };
}

export function adapterUploader(
  send: (upload: OfflineSaleUploadV1) => Promise<OfflineUploadAnswer>,
): Uploader {
  return async (sale: OfflineSale, signal: AbortSignal): Promise<UploadOutcome> => {
    if (signal.aborted) return { kind: 'timeout' };
    try {
      return { kind: 'ok', answer: await send(toUpload(sale)) };
    } catch (error) {
      return signal.aborted ? { kind: 'timeout' } : outcomeOfError(error);
    }
  };
}
