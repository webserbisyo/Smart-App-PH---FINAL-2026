import { describe, expect, it } from 'vitest';
import {
  fileMatches,
  groupFilesByDay,
  ofArchivedItem,
  reusablePhotos,
  type StoredFile,
} from '../src/index.js';

const file = (over: Partial<StoredFile>): StoredFile => ({
  id: 'f',
  folder: 'menu',
  name: 'item-20261223.webp',
  bytes: 1000,
  uploadedAt: '2026-12-23T04:00:00.000Z',
  ref: null,
  usedBy: { kind: 'item', id: 'i', label: 'Crème Brûlée' },
  about: 'Desserts',
  lock: 'in_use',
  amount: null,
  ...over,
});
const everything = { folder: null, filter: 'all', search: '' } as const;

describe('the photo library (T202)', () => {
  it('finds a photo by its item, category, order or customer, in any order and without accents', () => {
    const proof = file({
      folder: 'proofs',
      usedBy: { kind: 'order', id: 'o', label: '#012' },
      about: 'Ana Cruz',
      lock: null,
    });
    const found = (f: StoredFile, search: string) => fileMatches(f, { ...everything, search });
    expect(found(file({}), 'brulee creme')).toBe(true);
    expect(found(file({}), 'dessert')).toBe(true);
    expect(found(file({}), 'burger')).toBe(false);
    expect(found(proof, '#012')).toBe(true);
    expect(found(proof, 'cruz')).toBe(true);
    expect(found(proof, '  ')).toBe(true);
  });

  it('filters by kind, and by whether the photo may go', () => {
    const free = file({ lock: null });
    expect(fileMatches(free, { ...everything, filter: 'can_delete' })).toBe(true);
    expect(fileMatches(free, { ...everything, filter: 'in_use' })).toBe(false);
    expect(fileMatches(file({}), { ...everything, filter: 'in_use' })).toBe(true);
    expect(fileMatches(file({}), { ...everything, folder: 'proofs' })).toBe(false);
    expect(ofArchivedItem(free)).toBe(true);
    expect(ofArchivedItem(file({}))).toBe(false);
  });

  it('groups by Manila day: today, yesterday, earlier this month, then months', () => {
    // 1 AM in Manila on 23 December is still the 22nd in UTC.
    const now = new Date('2026-12-22T17:00:00.000Z');
    const at = (id: string, uploadedAt: string) => file({ id, uploadedAt });
    const groups = groupFilesByDay(
      [
        at('a', '2026-12-22T16:30:00.000Z'),
        at('b', '2026-12-22T15:59:00.000Z'),
        at('c', '2026-12-01T00:00:00.000Z'),
        at('d', '2026-11-20T00:00:00.000Z'),
        at('e', '2026-11-02T00:00:00.000Z'),
      ],
      now,
    );
    expect(groups.map((g) => [g.id, g.files.map((f) => f.id).join('')])).toEqual([
      ['today', 'a'],
      ['yesterday', 'b'],
      ['this_month', 'c'],
      ['2026-11', 'de'],
    ]);
  });
});

describe('My photos (T205)', () => {
  it('offers the menu and the look once each, never a payment photo, a QR, a face or one already here', () => {
    const files = [
      file({ id: '1', ref: 'a' }),
      file({ id: '2', ref: 'a' }),
      file({ id: '3', ref: 'b', usedBy: { kind: 'banner', id: 'x', label: '1' } }),
      file({ id: '4', ref: 'c' }),
      file({ id: '5', ref: 'q', usedBy: { kind: 'qr', id: 'x', label: 'GCash' } }),
      file({ id: '6', ref: 'm', usedBy: { kind: 'member', id: 'x', label: 'Ana' } }),
      file({ id: '7', ref: null, usedBy: { kind: 'order', id: 'x', label: '#041' } }),
      file({ id: '8', ref: 'u', usedBy: null, folder: 'unused' }),
    ];
    expect(reusablePhotos(files, ['c']).map((p) => [p.file.id, p.group])).toEqual([
      ['1', 'menu'],
      ['3', 'look'],
    ]);
  });
});
