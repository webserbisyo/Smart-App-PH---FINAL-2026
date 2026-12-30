import type { OrderPayload } from '@smartapp/core';

// Every storefront query key in one place, so writes invalidate the right ones.
export const qk = {
  storefront: (slug: string) => ['storefront', slug] as const,
  quote: (slug: string, payload: OrderPayload | null) =>
    ['storefront', slug, 'quote', payload] as const,
  // T241: under the account, so it refreshes when somebody logs in or out.
  myVouchers: (slug: string) => ['storefront', slug, 'account', 'vouchers'] as const,
  ordersAll: (slug: string) => ['storefront', slug, 'order'] as const,
  order: (slug: string, token: string) => ['storefront', slug, 'order', token] as const,
  myOrdersAll: (slug: string) => ['storefront', slug, 'my-orders'] as const,
  myOrders: (slug: string, tokens: readonly string[]) =>
    ['storefront', slug, 'my-orders', tokens] as const,
  account: (slug: string) => ['storefront', slug, 'account'] as const,
  // T217: what changing the mobile or PIN asks for. Under `account`, so it refreshes with it.
  myLogin: (slug: string) => ['storefront', slug, 'account', 'login'] as const,
  pushKey: () => ['storefront', 'push-key'] as const,
  // T145: this phone and the shop's pushes, and whether it follows one order (read from the server).
  pushAll: (slug: string) => ['storefront', slug, 'push'] as const,
  phonePush: (slug: string) => ['storefront', slug, 'push', 'phone'] as const,
  orderPush: (slug: string, token: string) => ['storefront', slug, 'push', 'order', token] as const,
  schedule: (slug: string, type: string, lines: readonly { itemId: string; qty: number }[]) =>
    ['storefront', slug, 'schedule', type, lines] as const,
};
