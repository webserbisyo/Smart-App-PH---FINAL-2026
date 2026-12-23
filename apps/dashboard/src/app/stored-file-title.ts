import { settingsWords, type StoredFile } from '@smartapp/core';

const W = settingsWords.storage.library;

/** A photo's name: its order, its item, or what it is on the shop. */
export function fileTitle(file: StoredFile): string {
  const use = file.usedBy;
  if (!use) return file.folder === 'unused' ? W.titles.unused : file.name;
  switch (use.kind) {
    case 'order':
      return W.order(use.label);
    case 'logo':
      return W.titles.logo;
    case 'banner':
      return W.titles.banner(use.label);
    case 'cover':
      return W.titles.cover;
    case 'qr':
      return W.titles.qr(use.label);
    case 'avatar':
      return W.titles.avatar;
    case 'item':
    case 'category':
    case 'news':
    case 'prize':
    case 'member':
      return use.label;
  }
}
