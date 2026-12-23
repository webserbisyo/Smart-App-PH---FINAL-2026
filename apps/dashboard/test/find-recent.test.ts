import { describe, expect, it } from 'vitest';
import { addRecent, type RecentlyOpened } from '../src/app/find/recent';

const item = (id: string): RecentlyOpened => ({ kind: 'item', id });

describe('"You opened these" in Find (T201)', () => {
  it('puts the newest first, once, and keeps four', () => {
    let list: RecentlyOpened[] = [];
    for (const id of ['a', 'b', 'c', 'a', 'd', 'e']) list = addRecent(list, item(id));
    expect(list.map((x) => x.id)).toEqual(['e', 'd', 'a', 'c']);
  });

  it('keeps a member and an item with the same id apart', () => {
    expect(addRecent([item('x')], { kind: 'member', id: 'x' })).toHaveLength(2);
  });
});
