import { formatPeso, ofArchivedItem, settingsWords, type StoredFile } from '@smartapp/core';

const W = settingsWords.storage.library;

/** The quiet second line: who paid and how much, the item's category, or where the photo shows. */
export function fileLine(file: StoredFile): string {
  if (file.amount !== null) return W.paid(formatPeso(file.amount), file.about);
  if (ofArchivedItem(file)) return W.archived(file.about);
  if (file.about) return file.about;
  if (file.usedBy) return W.places[file.usedBy.kind];
  return file.lock === null ? W.clearsItself : W.arriving;
}

/** Why it may go or has to stay, in one line. */
export function fileWhy(file: StoredFile): string {
  if (file.folder === 'unused') return file.lock === null ? W.why.unused : W.why.arriving;
  if (file.lock) return W.why[file.lock];
  return ofArchivedItem(file) ? W.why.archived : W.why.finished;
}

export const totalBytes = (files: readonly StoredFile[]): number =>
  files.reduce((total, file) => total + file.bytes, 0);
