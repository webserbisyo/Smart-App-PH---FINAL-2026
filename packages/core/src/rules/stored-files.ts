import type { StoredFile } from '../schemas/settings.js';
import type { FileUse, StorageFolder } from '../schemas/owner-enums.js';
import { addDays, manilaDate } from './time.js';

/** Which photos the library shows: every one, the ones something needs, or the ones that may go. */
export const LIBRARY_FILTERS = ['all', 'in_use', 'can_delete'] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

export interface LibraryPick {
  folder: StorageFolder | null;
  filter: LibraryFilter;
  search: string;
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Every word typed must be in the photo's item, order number, customer, category or file name. */
export function fileMatches(file: StoredFile, pick: LibraryPick): boolean {
  if (pick.folder !== null && file.folder !== pick.folder) return false;
  if (pick.filter === 'in_use' && file.lock === null) return false;
  if (pick.filter === 'can_delete' && file.lock !== null) return false;
  const typed = plain(pick.search).split(/\s+/).filter(Boolean);
  if (typed.length === 0) return true;
  const text = plain([file.usedBy?.label, file.about, file.name].filter(Boolean).join(' '));
  return typed.every((word) => text.includes(word));
}

export type FileGroupKey = 'today' | 'yesterday' | 'this_month' | 'month';

export interface FileGroup {
  // "today", "yesterday", "this_month" or the month itself ("2026-11").
  id: string;
  key: FileGroupKey;
  // A day inside the group, for the month's name.
  day: string;
  files: StoredFile[];
}

/** The library's day groups (Manila), in the order the files already have. */
export function groupFilesByDay(files: readonly StoredFile[], now: Date): FileGroup[] {
  const today = manilaDate(now);
  const yesterday = addDays(today, -1);
  const groups = new Map<string, FileGroup>();
  for (const file of files) {
    const day = manilaDate(file.uploadedAt);
    const month = day.slice(0, 7);
    const key: FileGroupKey =
      day >= today
        ? 'today'
        : day === yesterday
          ? 'yesterday'
          : month === today.slice(0, 7)
            ? 'this_month'
            : 'month';
    const id = key === 'month' ? month : key;
    const group = groups.get(id);
    if (group) group.files.push(file);
    else groups.set(id, { id, key, day, files: [file] });
  }
  return [...groups.values()];
}

/** An archived item's photo: it still names its item, but nothing on the shop shows it. */
export const ofArchivedItem = (file: StoredFile): boolean =>
  file.usedBy?.kind === 'item' && file.lock === null;

// Adding a photo the shop already has (T205): pictures of food, products and the shop's look. Payment QRs,
// customers' payment photos and people's faces never go on the menu.
const REUSE_GROUP: Partial<Record<FileUse, ReuseGroup>> = {
  item: 'menu',
  category: 'menu',
  prize: 'menu',
  logo: 'look',
  banner: 'look',
  cover: 'look',
  news: 'look',
};
export const REUSE_GROUPS = ['menu', 'look'] as const;
export type ReuseGroup = (typeof REUSE_GROUPS)[number];

export interface ReusablePhoto {
  file: StoredFile;
  ref: string;
  group: ReuseGroup;
}

/** The photos to pick from, newest first, each once, without the ones already here (`taken`). */
export function reusablePhotos(
  files: readonly StoredFile[],
  taken: readonly string[],
): ReusablePhoto[] {
  const seen = new Set(taken);
  return files.flatMap((file) => {
    const group = file.usedBy ? REUSE_GROUP[file.usedBy.kind] : undefined;
    if (!group || file.ref === null || seen.has(file.ref)) return [];
    seen.add(file.ref);
    return [{ file, ref: file.ref, group }];
  });
}
