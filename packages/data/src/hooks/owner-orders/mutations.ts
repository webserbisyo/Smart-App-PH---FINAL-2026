import { ownerSettingsQk } from '../owner-settings/qk';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  BoardOrder,
  BookingRules,
  CreateOwnerOrderInput,
  EditOrderInput,
  OrderStatus,
  OwnerOrder,
  PauseMode,
  PaymentMethod,
  PublicShop,
  SetDiscountInput,
} from '@smartapp/core';
import { useAdapters } from '../../adapters/index';
import { ownerAsksQk } from '../owner-asks/qk';
import { ownerCatalogQk } from '../owner-catalog/qk';
import { ownerStockQk } from '../owner-stock/qk';
import { ownerHomeQk } from '../owner-home/qk';
import { ownerMembersQk } from '../owner-members/qk';
import { ownerTeamQk } from '../owner-team/qk';
import { qk as storefrontQk } from '../storefront/qk';
import { useSameSend } from '../same-send';
import { ownerOrdersQk } from './qk';

/** New order's menu shows what is left when there are few (T235): read again after an order, only when something is counted. */
function readCountsAgain(qc: QueryClient, slug: string): void {
  const shop = qc.getQueryData<PublicShop | null>(storefrontQk.storefront(slug));
  if (shop?.catalog.items.some((i) => i.variants.some((v) => v.left !== undefined)))
    void qc.invalidateQueries({ queryKey: storefrontQk.storefront(slug), exact: true });
  // The Menu and Stock pages read theirs again when somebody opens them.
  for (const queryKey of [ownerCatalogQk.items(), ownerStockQk.all])
    void qc.invalidateQueries({ queryKey, refetchType: 'none' });
}

export function useSetPause(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { mode: PauseMode }) => ownerOrders.setPause({ slug, mode: input.mode }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      // Busy and paused live on the shop: Home's notice and the Orders menu read them from there.
      qc.invalidateQueries({ queryKey: storefrontQk.storefront(slug), exact: true });
    },
  });
}

export function useAdvanceOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string; toStatus: OrderStatus; trackingUrl?: string }) =>
      ownerOrders.advanceOrder({
        slug,
        orderId: input.orderId,
        toStatus: input.toStatus,
        trackingUrl: input.trackingUrl,
      }),
    onMutate: async ({ orderId, toStatus }) => {
      const detailKey = ownerOrdersQk.detail(slug, orderId);
      await qc.cancelQueries({ queryKey: ownerOrdersQk.open(slug) });
      await qc.cancelQueries({ queryKey: detailKey });
      const lastStepAt = new Date().toISOString();
      const previous = qc.getQueryData<BoardOrder[]>(ownerOrdersQk.open(slug));
      if (previous) {
        qc.setQueryData<BoardOrder[]>(
          ownerOrdersQk.open(slug),
          previous.map((o) => (o.id === orderId ? { ...o, status: toStatus, lastStepAt } : o)),
        );
      }
      // The open panel reads the full order: once a finished order leaves the board, the panel must not
      // fall back to its old step and offer Done again while the server answers (T257).
      const previousDetail = qc.getQueryData<OwnerOrder>(detailKey);
      if (previousDetail)
        qc.setQueryData<OwnerOrder>(detailKey, { ...previousDetail, status: toStatus, lastStepAt });
      return { previous, previousDetail };
    },
    onError: (_err, vars, context) => {
      if (context?.previous) {
        qc.setQueryData(ownerOrdersQk.open(slug), context.previous);
      }
      if (context?.previousDetail) {
        qc.setQueryData(ownerOrdersQk.detail(slug, vars.orderId), context.previousDetail);
      }
    },
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useRecallOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string }) =>
      ownerOrders.recallOrder({ slug, orderId: input.orderId }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ownerOrdersQk.open(slug) });
      const previous = qc.getQueryData<BoardOrder[]>(ownerOrdersQk.open(slug));
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        qc.setQueryData(ownerOrdersQk.open(slug), context.previous);
      }
    },
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useCancelOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string; reason: string; itemsGone?: boolean }) =>
      ownerOrders.cancelOrder({ slug, ...input }),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useReviewPayment(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string; approve: boolean; rejectReason?: string }) =>
      ownerOrders.reviewPayment({
        slug,
        orderId: input.orderId,
        approve: input.approve,
        rejectReason: input.rejectReason,
      }),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useRecordPayment(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  const sameSend = useSameSend();

  return useMutation({
    // `paidSoFar` is what the screen shows as paid: after a new payment, the same amount again is another one.
    mutationFn: ({
      paidSoFar,
      ...input
    }: {
      orderId: string;
      method: PaymentMethod;
      amount?: number;
      paidSoFar: number;
    }) =>
      sameSend(
        `${input.orderId} ${input.method} ${input.amount ?? 'all'} ${paidSoFar}`,
        (requestKey) => ownerOrders.recordPayment({ slug, ...input, requestKey }),
      ),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useSaveDeliveryInfo(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      orderId: string;
      provider?: string;
      trackingUrl?: string;
      riderName?: string;
      riderPhone?: string;
    }) =>
      ownerOrders.saveDeliveryInfo({
        slug,
        orderId: input.orderId,
        provider: input.provider,
        trackingUrl: input.trackingUrl,
        riderName: input.riderName,
        riderPhone: input.riderPhone,
      }),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useMarkSeen(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string }) =>
      ownerOrders.markSeen({ slug, orderId: input.orderId }),
    onMutate: async ({ orderId }) => {
      await qc.cancelQueries({ queryKey: ownerOrdersQk.open(slug) });
      const previous = qc.getQueryData<BoardOrder[]>(ownerOrdersQk.open(slug));
      if (previous) {
        qc.setQueryData<BoardOrder[]>(
          ownerOrdersQk.open(slug),
          previous.map((o) =>
            o.id === orderId ? { ...o, seenAt: o.seenAt ?? new Date().toISOString() } : o,
          ),
        );
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        qc.setQueryData(ownerOrdersQk.open(slug), context.previous);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
    },
  });
}

export function useRescheduleOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string; scheduledAt: string; override?: boolean }) =>
      ownerOrders.rescheduleOrder({
        slug,
        orderId: input.orderId,
        scheduledAt: input.scheduledAt,
        override: input.override,
      }),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useSaveOwnerNote(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { orderId: string; note: string | null }) =>
      ownerOrders.saveOwnerNote({ slug, orderId: input.orderId, note: input.note }),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

export function useSaveBookingRules(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (input: { rules: BookingRules }) =>
      ownerOrders.saveBookingRules({ slug, rules: input.rules }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.bookingRules(slug) });
      // Settings › Ordering shows the same rules (T64).
      qc.invalidateQueries({ queryKey: ownerSettingsQk.settings() });
    },
  });
}

// The owner opened an order's chat (T87): its lines count as seen, on the list and in the order.
export function useMarkChatSeen(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: string }) =>
      ownerOrders.markChatSeen({ slug, orderId: input.orderId }),
    onSuccess: (_chat, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.chats(slug) });
      qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
    },
  });
}

// New order (T111): orders, Home and Members all change (a handed-over member order adds a stamp).
export function useCreateOwnerOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOwnerOrderInput) => ownerOrders.createOwnerOrder({ slug, input }),
    onSettled: (_data, _err, input) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      qc.invalidateQueries({ queryKey: ownerMembersQk.all });
      // Pesos off count to what a cashier may still give today (T231).
      if (input.payload.discount) {
        qc.invalidateQueries({ queryKey: ownerAsksQk.all });
        qc.invalidateQueries({ queryKey: ownerTeamQk.all });
      }
    },
  });
}

// Edit order (T111).
export function useEditOrder(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: string; input: EditOrderInput }) =>
      ownerOrders.editOrder({ slug, orderId: input.orderId, input: input.input }),
    onSuccess: (order) => {
      qc.setQueryData(ownerOrdersQk.detail(slug, order.id), order);
    },
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      qc.invalidateQueries({ queryKey: ownerMembersQk.all });
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}

/** A discount on an open order, or none (T231). */
export function useSetDiscount(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: string; input: SetDiscountInput }) =>
      ownerOrders.setDiscount({ slug, orderId: input.orderId, input: input.input }),
    onSuccess: (order) => {
      qc.setQueryData(ownerOrdersQk.detail(slug, order.id), order);
    },
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      qc.invalidateQueries({ queryKey: ownerAsksQk.all });
      qc.invalidateQueries({ queryKey: ownerTeamQk.all });
    },
  });
}

// The money was given back after an edit made the order smaller (T111).
export function useRecordGiveBack(slug: string) {
  const { ownerOrders } = useAdapters();
  const qc = useQueryClient();
  const sameSend = useSameSend();
  return useMutation({
    mutationFn: ({ orderId, paidSoFar }: { orderId: string; paidSoFar: number }) =>
      sameSend(`${orderId} ${paidSoFar}`, (requestKey) =>
        ownerOrders.recordGiveBack({ slug, orderId, requestKey }),
      ),
    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: ownerOrdersQk.orders(slug) });
      qc.invalidateQueries({ queryKey: ownerHomeQk.all });
      readCountsAgain(qc, slug);
      if (vars?.orderId) {
        qc.invalidateQueries({ queryKey: ownerOrdersQk.detail(slug, vars.orderId) });
      }
    },
  });
}
