// Storage failures the screen words from their code (hard rule 7): the phone is full, or the browser
// lost its storage (iOS "connection to the server lost" and the like) twice in a row.
export type OfflineStorageCode = 'phone_storage_full' | 'phone_storage_lost';

export class OfflineStorageError extends Error {
  readonly code: OfflineStorageCode;

  constructor(code: OfflineStorageCode, cause?: unknown) {
    super(code, { cause });
    this.name = 'OfflineStorageError';
    this.code = code;
  }
}

/** A sale that a store already holds under the same key: never written twice. */
export class OfflineDuplicateError extends Error {
  constructor(clientKey: string) {
    super(`duplicate ${clientKey}`);
    this.name = 'OfflineDuplicateError';
  }
}
