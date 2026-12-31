import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { z } from 'zod';
import { AdminShopFilterEnum } from '@smartapp/core';
// The Payments page: receipts to check, every payment, and plans that end next (T253).
export const PAYMENT_TABS = ['to_check', 'all', 'coming'] as const;
export type PaymentTab = (typeof PAYMENT_TABS)[number];

export const PANEL_TABS = ['overview', 'billing', 'payments', 'activity'] as const;
export type PanelTab = (typeof PANEL_TABS)[number];
const PanelTabEnum = z.enum(PANEL_TABS);

// Shops (T88): the chip, the search and the open shop all live in the address, so a link opens the same view.
export const AdminShopsSearchSchema = z.object({
  filter: AdminShopFilterEnum.optional().catch(undefined),
  q: z.string().max(60).optional().catch(undefined),
  shop: z.string().min(1).max(64).optional().catch(undefined),
  tab: PanelTabEnum.optional().catch(undefined),
  // "Show test shops" (S4): off by default, so test shops stay out of the rows and chip counts.
  test: z.boolean().optional().catch(undefined),
});
export type AdminShopsSearch = z.infer<typeof AdminShopsSearchSchema>;

// Messages (T253): the shops to answer, or every chat.
export const AdminMessagesSearchSchema = z.object({
  show: z.enum(['all']).optional().catch(undefined),
});

// Tracking (T253): results of the ads, or what Meta was sent.
export const TRACKING_TABS = ['results', 'meta'] as const;
export const AdminTrackingSearchSchema = z.object({
  tab: z.enum(TRACKING_TABS).optional().catch(undefined),
});

// Setup (T253): its four sections, so a link opens the right one.
export const SETUP_SECTIONS = ['plan', 'pay', 'emails', 'samples'] as const;
export const AdminSetupSearchSchema = z.object({
  section: z.enum(SETUP_SECTIONS).optional().catch(undefined),
});

// Payments (T88): the view and the shop whose Billing chat is open.
export const AdminPaymentsSearchSchema = z.object({
  view: z.enum(PAYMENT_TABS).optional().catch(undefined),
  year: z.number().int().min(2020).max(2100).optional().catch(undefined),
  shop: z.string().min(1).max(64).optional().catch(undefined),
  tab: PanelTabEnum.optional().catch(undefined),
});
export type AdminPaymentsSearch = z.infer<typeof AdminPaymentsSearchSchema>;

export function useAdminShopsSearch(): AdminShopsSearch {
  const search = useSearch({ strict: false });
  return AdminShopsSearchSchema.parse({
    filter: search.filter,
    q: search.q,
    shop: search.shop,
    tab: search.tab,
    test: search.test,
  });
}

export function useAdminPaymentsSearch(): AdminPaymentsSearch {
  const search = useSearch({ strict: false });
  return AdminPaymentsSearchSchema.parse({
    view: search.view,
    year: search.year,
    shop: search.shop,
    tab: search.tab,
  });
}

/** Changes some params and keeps the rest; `replace` for typing and chips so Back stays useful. */
export function useSetAdminShopsSearch() {
  const navigate = useNavigate();
  return useCallback(
    (patch: Partial<AdminShopsSearch>, options: { replace?: boolean } = {}) => {
      void navigate({
        to: '/admin/shops',
        search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
        replace: options.replace ?? false,
      });
    },
    [navigate],
  );
}

export function useSetAdminPaymentsSearch() {
  const navigate = useNavigate();
  return useCallback(
    (patch: Partial<AdminPaymentsSearch>, options: { replace?: boolean } = {}) => {
      void navigate({
        to: '/admin/payments',
        search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
        replace: options.replace ?? false,
      });
    },
    [navigate],
  );
}
