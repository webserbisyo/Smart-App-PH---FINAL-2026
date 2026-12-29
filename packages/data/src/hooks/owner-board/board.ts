// The kitchen and packing screen (T228): a tablet on a wall that nobody reloads, so it asks again by itself, waits
// longer while the connection is down, and never shows an old answer over a newer tap.
import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { BoardItem, KitchenBoard } from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import type { OwnerBoardAdapter } from '../../adapters/types';
import { ownerCatalogQk } from '../owner-catalog/qk';
import { ownerHomeQk } from '../owner-home/qk';
import { ownerOrdersQk } from '../owner-orders/qk';
import { qk } from '../storefront/qk';
import { ownerBoardQk } from './qk';

const LIVE_MS = 5_000;
// With no connection it asks after 10, 20, 40 and then every 60 seconds.
const SLOWEST_MS = 60_000;

const CHANGE = ['owner-board', 'change'] as const;
const changing = (client: QueryClient) => client.isMutating({ mutationKey: CHANGE });

export function useKitchenBoard() {
  const { ownerBoard } = useAdapters();
  const client = useQueryClient();
  const failures = useRef(0);
  return useQuery<KitchenBoard>({
    queryKey: ownerBoardQk.board(),
    queryFn: async () => {
      try {
        const board = await ownerBoard.getBoard();
        failures.current = 0;
        // Asked before a tap was saved: the board with that tap on it is newer.
        const shown = client.getQueryData<KitchenBoard>(ownerBoardQk.board());
        return shown && changing(client) > 0 ? shown : board;
      } catch (error) {
        failures.current += 1;
        throw error;
      }
    },
    staleTime: 0,
    retry: false,
    // Ask also when the browser thinks it is offline: some tablets say so with a working connection.
    networkMode: 'always',
    refetchInterval: () => Math.min(LIVE_MS * 2 ** failures.current, SLOWEST_MS),
    // The sound for a new order has to come from a tablet that shows another tab, too.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

/** Each change answers the board as it is after it. While more taps are on their way, the last answer counts. */
function useBoardChange<I>(
  send: (board: OwnerBoardAdapter, input: I) => Promise<KitchenBoard>,
  // Shown at once; the answer comes after. `takeBack` undoes only this one when it did not save, so other taps on
  // their way stay, and a tablet with no connection never shows a tick that nobody else has.
  now?: {
    show: (board: KitchenBoard, input: I) => KitchenBoard;
    takeBack: (board: KitchenBoard, input: I, before: KitchenBoard) => KitchenBoard;
  },
) {
  const { ownerBoard } = useAdapters();
  const client = useQueryClient();
  const key = ownerBoardQk.board();
  return useMutation({
    mutationKey: CHANGE,
    networkMode: 'always',
    mutationFn: (input: I) => send(ownerBoard, input),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<KitchenBoard>(key);
      if (now && before) client.setQueryData<KitchenBoard>(key, now.show(before, input));
      return { before };
    },
    onSuccess: async (board) => {
      if (changing(client) > 1) return;
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<KitchenBoard>(key, board);
    },
    onError: (_error, input, context) => {
      const before = context?.before;
      if (now && before)
        client.setQueryData<KitchenBoard>(key, (was) =>
          was ? now.takeBack(was, input, before) : undefined,
        );
      return client.invalidateQueries({ queryKey: key });
    },
  });
}

const withLine = (
  board: KitchenBoard,
  lineId: string,
  madeAt: (was: string | null) => string | null,
): KitchenBoard => ({
  ...board,
  tickets: board.tickets.map((t) =>
    t.lines.some((l) => l.id === lineId)
      ? {
          ...t,
          lines: t.lines.map((l) => (l.id === lineId ? { ...l, madeAt: madeAt(l.madeAt) } : l)),
        }
      : t,
  ),
});

export function useLineMade() {
  return useBoardChange((board, input: { lineId: string; made: boolean }) => board.setMade(input), {
    show: (was, { lineId, made }) => withLine(was, lineId, (at) => (made ? (at ?? was.at) : null)),
    takeBack: (was, { lineId }, before) =>
      withLine(
        was,
        lineId,
        () => before.tickets.flatMap((t) => t.lines).find((l) => l.id === lineId)?.madeAt ?? null,
      ),
  });
}

export function useBoardStep() {
  const client = useQueryClient();
  const change = useBoardChange((board, input: { orderId: string; to: 'preparing' | 'ready' }) =>
    board.step(input),
  );
  // A manager's Orders board is a tap away on the same tablet.
  const { mutateAsync } = change;
  return {
    ...change,
    mutateAsync: async (input: Parameters<typeof mutateAsync>[0]) => {
      const board = await mutateAsync(input);
      void client.invalidateQueries({ queryKey: ownerOrdersQk.all });
      return board;
    },
  };
}

export function useBoardUndo() {
  const client = useQueryClient();
  const { mutateAsync } = useBoardChange((board, input: { orderId: string }) => board.undo(input));
  return async (input: { orderId: string }) => {
    const board = await mutateAsync(input);
    void client.invalidateQueries({ queryKey: ownerOrdersQk.all });
    return board;
  };
}

/** The menu as photos, for "What ran out?". Read when it opens. */
export function useBoardItems(open: boolean) {
  const { ownerBoard } = useAdapters();
  return useQuery<BoardItem[]>({
    queryKey: ownerBoardQk.items(),
    queryFn: () => ownerBoard.listItems(),
    staleTime: 0,
    enabled: open,
  });
}

export function useBoardSoldOut(slug: string) {
  const { ownerBoard } = useAdapters();
  const client = useQueryClient();
  const key = ownerBoardQk.items();
  return useMutation({
    mutationFn: (input: { itemId: string; soldOut: boolean; sizeIds?: string[] }) =>
      ownerBoard.setSoldOut(input),
    onMutate: async ({ itemId, soldOut, sizeIds }) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<BoardItem[]>(key, (was) =>
        was?.map((item) => {
          if (item.id !== itemId) return item;
          const sizes = item.sizes.map((s) =>
            !sizeIds || sizeIds.includes(s.id) ? { ...s, soldOut } : s,
          );
          return {
            ...item,
            sizes,
            soldOut: sizes.length > 0 ? sizes.every((s) => s.soldOut) : soldOut,
          };
        }),
      );
    },
    onSuccess: (saved) => {
      client.setQueryData<BoardItem[]>(key, (was) =>
        was?.map((item) => (item.id === saved.id ? saved : item)),
      );
      void client.invalidateQueries({ queryKey: ownerCatalogQk.all });
      void client.invalidateQueries({ queryKey: ownerHomeQk.all });
      // New order sells from the shop's own menu.
      void client.invalidateQueries({ queryKey: qk.storefront(slug), exact: true });
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
}
