// TanStack Query hooks for the storefront. Queries pause offline; mutations never queue or retry in the background.
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  errorWords,
  isFinal,
  type CustomerAddress,
  type OrderPayload,
  type OrderReceipt,
  type OrderType,
  type OwnerAvatar,
  type PaymentMethod,
} from '@smartapp/core';
import { useShopAdapters } from '../../adapters/index';
import { ApiRequestError } from '../../api-client';
import { putProofFile, saveProofPreview } from '../../proof-files';
import { rememberOrderToken, saveReceipt, useGuestOrderTokens, useOnline } from './device';
import { qk } from './qk';

const ORDER_POLL_MS = 15_000;
const PAYMENT_POLL_MS = 5_000;
const QUOTE_DEBOUNCE_MS = 400;

function offlineError(): ApiRequestError {
  return new ApiRequestError({ status: 0, code: 'unknown', message: errorWords('unknown') });
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export function useStorefront(slug: string) {
  const { storefront } = useShopAdapters();
  return useQuery({
    queryKey: qk.storefront(slug),
    queryFn: () => storefront.getStorefront({ slug }),
    // Back in the app after a while: the menu, stock and open/closed are read again (decision R47).
    refetchOnWindowFocus: true,
  });
}

/** Pull to refresh (decision R46): reads the shop, its orders and the account again; resolves when they are back. */
export function useRefreshShop(slug: string): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: qk.storefront(slug) });
}

/** Re-quoted 400 ms after the basket or checkout changes; keeps the last good answer while it refetches. */
export function useQuote(slug: string, payload: OrderPayload | null) {
  const { storefront } = useShopAdapters();
  const debounced = useDebounced(payload, QUOTE_DEBOUNCE_MS);
  const query = useQuery({
    queryKey: qk.quote(slug, debounced),
    queryFn: () => {
      if (!debounced) throw offlineError();
      return storefront.quoteOrder({ slug, payload: debounced });
    },
    enabled: debounced !== null,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  // The shown answer is for the order as it is now (T127): not the last answer kept on screen while the
  // new one loads, nor one for the order before the debounce caught up. Place order waits for a current one.
  const isCurrent =
    query.data !== undefined &&
    !query.isPlaceholderData &&
    JSON.stringify(debounced) === JSON.stringify(payload);
  return Object.assign(query, { isCurrent });
}

/** Place order: off while offline, never retried in the background (the clientKey makes a manual retry safe). */
export function usePlaceOrder(slug: string) {
  const { storefront } = useShopAdapters();
  const online = useOnline();
  const client = useQueryClient();
  const mutation = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: { payload: OrderPayload; clientKey: string }) => {
      if (!online) throw offlineError();
      return storefront.placeOrder({ slug, ...input });
    },
    // The receipt is fetched into the cache before the call resolves, so it opens with no skeleton
    // (decision R32). A failed fetch only means the receipt loads as usual.
    onSuccess: async (placed) => {
      rememberOrderToken(slug, placed.token, new Date());
      // A phone that already said yes follows the new order without a tap (T145); a failure only means the
      // receipt's Notify me shows Off.
      void storefront
        .linkPhoneToOrder({ slug, token: placed.token })
        .then((result) => client.setQueryData(qk.orderPush(slug, placed.token), result))
        .catch(() => undefined);
      void client.invalidateQueries({ queryKey: qk.myOrdersAll(slug) });
      void client.invalidateQueries({ queryKey: qk.account(slug) });
      await client.prefetchQuery({
        queryKey: qk.order(slug, placed.token),
        queryFn: () => storefront.getOrder({ slug, token: placed.token }),
      });
    },
  });
  return { ...mutation, canPlace: online };
}

/** Polls every 15 s (5 s while a payment photo waits for the check, T147) while the order is open and stops when it ends; keeps a copy on the phone for offline. */
export function useOrder(slug: string, token: string, initialOrder?: OrderReceipt | null) {
  const { storefront } = useShopAdapters();
  const query = useQuery({
    queryKey: qk.order(slug, token),
    queryFn: () => storefront.getOrder({ slug, token }),
    initialData: initialOrder ?? undefined,
    // The server copy paints first; the phone asks for the live order right away.
    initialDataUpdatedAt: 0,
    refetchInterval: (q) => {
      const order = q.state.data;
      if (order && isFinal(order.status)) return false;
      // A payment photo waiting for the shop's check asks every 5 s (T147).
      return order?.paymentStatus === 'pending' ? PAYMENT_POLL_MS : ORDER_POLL_MS;
    },
  });
  const data = query.data;
  useEffect(() => {
    if (data) saveReceipt(slug, data, new Date());
  }, [slug, data]);
  return query;
}

export function useMyOrders(slug: string) {
  const { storefront } = useShopAdapters();
  const tokens = useGuestOrderTokens(slug);
  return useQuery({
    queryKey: qk.myOrders(slug, tokens),
    queryFn: () => storefront.listMyOrders({ slug, tokens }),
  });
}

// Order again on My orders: loads the full order (its lines) when the button is tapped.
export function useLoadOrder(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (token: string) =>
      client.fetchQuery({
        queryKey: qk.order(slug, token),
        queryFn: () => storefront.getOrder({ slug, token }),
        staleTime: 60_000,
      }),
  });
}

export function useSubmitProof(slug: string, token: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    // The compressed photo goes to the upload URL first, then the proof row points at its path.
    mutationFn: async (input: { method: PaymentMethod; referenceNo: string; file: Blob }) => {
      const upload = await storefront.createProofUploadUrl({ slug, token });
      await putProofFile(upload, input.file);
      await saveProofPreview(slug, upload.path, input.file);
      return storefront.submitProof({
        slug,
        token,
        method: input.method,
        referenceNo: input.referenceNo,
        path: upload.path,
      });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.order(slug, token) }),
  });
}

export function useRateOrder(slug: string, token: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: { stars: number; comment: string | null }) =>
      storefront.rateOrder({ slug, token, ...input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.order(slug, token) }),
  });
}

// The push key, read before the tap so Notify me asks right away (iPhone wants the ask on the tap itself).
export function usePushKey(enabled: boolean) {
  const { storefront } = useShopAdapters();
  return useQuery({
    queryKey: qk.pushKey(),
    queryFn: () => storefront.getPushKey(),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** Whether this phone follows the order, as the server says (T145): the receipt's Notify me switch. */
export function useOrderPush(slug: string, token: string, enabled: boolean) {
  const { storefront } = useShopAdapters();
  return useQuery({
    queryKey: qk.orderPush(slug, token),
    queryFn: () => storefront.checkOrderPush({ slug, token }),
    enabled,
  });
}

// Notify me on the receipt (T10). T13 passes the service worker's subscription.
export function useSubscribePush(slug: string, token: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (subscription: PushSubscriptionJSON | null) =>
      storefront.subscribePush({ slug, token, subscription }),
    onSuccess: () => {
      client.setQueryData(qk.orderPush(slug, token), { on: true });
      // The phone now gets this shop's pushes (Account › Notifications shows On).
      client.setQueryData(qk.phonePush(slug), { on: true });
    },
  });
}

/** Notify me off: the server stops the order's steps to this phone's push address. */
export function useUnsubscribePush(slug: string, token: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (endpoint: string) => storefront.unsubscribePush({ slug, token, endpoint }),
    onSuccess: () => client.setQueryData(qk.orderPush(slug, token), { on: false }),
  });
}

/** Account › Notifications (T145): whether this phone gets the shop's pushes. */
export function usePhonePush(slug: string, enabled = true) {
  const { storefront } = useShopAdapters();
  return useQuery({
    queryKey: qk.phonePush(slug),
    queryFn: () => storefront.getPhonePush({ slug }),
    enabled,
  });
}

/** Turn on (after the phone said yes on the tap): the server keeps this phone for the shop and the member. */
export function useTurnOnPhonePush(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => storefront.turnOnPhonePush({ slug }),
    onSuccess: (result) => client.setQueryData(qk.phonePush(slug), result),
  });
}

/** Turn off on this phone: order updates and news both stop; each receipt's Notify me can turn it on again. */
export function useTurnOffPhonePush(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => storefront.turnOffPhonePush({ slug }),
    onSuccess: (result) => {
      client.setQueryData(qk.phonePush(slug), result);
      void client.invalidateQueries({ queryKey: qk.pushAll(slug) });
      void client.invalidateQueries({ queryKey: ['storefront', slug, 'news-choice'] });
    },
  });
}

export function useMyAccount(slug: string) {
  const { storefront } = useShopAdapters();
  return useQuery({ queryKey: qk.account(slug), queryFn: () => storefront.getMyAccount({ slug }) });
}

export function useJoin(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: {
      name: string;
      phone: string;
      orderToken?: string | undefined;
      avatar?: OwnerAvatar | undefined;
    }) => storefront.joinAsMember({ slug, ...input }),
    onSuccess: (account) => {
      client.setQueryData(qk.account(slug), account);
      void client.invalidateQueries({ queryKey: qk.myOrdersAll(slug) });
    },
  });
}

/** The welcome stamp once this phone's notifications are on (T141); the card updates in place. */
export function useClaimWelcomeStamp(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (news: boolean) => storefront.claimWelcomeStamp({ slug, news }),
    onSuccess: (account, news) => {
      client.setQueryData(qk.account(slug), account);
      client.setQueryData(qk.phonePush(slug), { on: true });
      if (news) client.setQueryData(['storefront', slug, 'news-choice'], { news: true });
    },
  });
}

/** Saves the member's picture on their account (T95); null goes back to their first letter. */
export function useSaveMyAvatar(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (avatar: OwnerAvatar | null) => storefront.saveMyAvatar({ slug, avatar }),
    onSuccess: (account) => client.setQueryData(qk.account(slug), account),
  });
}

export function useSendCode() {
  const { customerAuth } = useShopAdapters();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: { email: string }) => customerAuth.sendCustomerCode(input),
  });
}

export function useVerifyCode() {
  const { customerAuth } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: { email: string; code: string }) => customerAuth.verifyCustomerCode(input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['storefront'] }),
  });
}

// Sign out on this phone: the member session ends; the basket and favourites stay.
export function useSignOutCustomer() {
  const { customerAuth } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => customerAuth.signOutCustomer(),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['storefront'] }),
  });
}

export function useClaimReward(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: () => storefront.claimReward({ slug }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.account(slug) });
      void client.invalidateQueries({ queryKey: qk.storefront(slug) });
    },
  });
}

export function useResolveMapsLink() {
  const { storefront } = useShopAdapters();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: { url: string }) => storefront.resolveMapsLink(input),
  });
}

export function useSaveAddress(slug: string) {
  const { storefront } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (address: CustomerAddress) => storefront.saveAddress({ slug, address }),
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.account(slug) }),
  });
}

export function useSchedule(
  slug: string,
  type: OrderType,
  lines: readonly { itemId: string; qty: number }[],
  /** Off until it is needed (the basket asks only while the shop can't take an order for now, T129). */
  enabled = true,
) {
  const { storefront } = useShopAdapters();
  return useQuery({
    queryKey: qk.schedule(slug, type, lines),
    queryFn: () => storefront.getSchedule({ slug, type, lines }),
    enabled: Boolean(slug && type) && enabled,
  });
}
