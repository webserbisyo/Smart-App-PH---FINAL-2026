// "You opened these" in Find (T201): the last members and items this owner opened, kept in this browser as ids
// only. Names, stamps and prices are read fresh, so nothing about a customer is stored here.
import { useEffect } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { z } from 'zod';

const MAX_KEPT = 4;
const RecentSchema = z.array(
  z.object({ kind: z.enum(['member', 'item']), id: z.string().min(1).max(64) }),
);
export type RecentlyOpened = z.infer<typeof RecentSchema>[number];

const keyOf = (slug: string) => `smartapp.dashboard.opened.${slug}`;

export function readRecent(slug: string): RecentlyOpened[] {
  try {
    const parsed = RecentSchema.safeParse(JSON.parse(localStorage.getItem(keyOf(slug)) ?? '[]'));
    return parsed.success ? parsed.data.slice(0, MAX_KEPT) : [];
  } catch {
    return [];
  }
}

/** Newest first, each one once. */
export function addRecent(list: readonly RecentlyOpened[], opened: RecentlyOpened) {
  return [opened, ...list.filter((x) => x.kind !== opened.kind || x.id !== opened.id)].slice(
    0,
    MAX_KEPT,
  );
}

/** Follows the address in the shell: a member or an item opened from anywhere counts. */
export function useRememberOpened(slug: string): void {
  const opened = useRouterState({
    select: ({ location: { pathname, search } }) => {
      if (pathname === '/members' && search.member) return `member ${search.member}`;
      if (pathname === '/catalog' && search.item) return `item ${search.item}`;
      return null;
    },
  });
  useEffect(() => {
    if (opened === null) return;
    const [kind, id = ''] = opened.split(' ');
    const next = RecentSchema.element.safeParse({ kind, id });
    if (!next.success) return;
    try {
      localStorage.setItem(keyOf(slug), JSON.stringify(addRecent(readRecent(slug), next.data)));
    } catch {
      // Private browsing or a full disk: Find just shows no recent rows.
    }
  }, [opened, slug]);
}
