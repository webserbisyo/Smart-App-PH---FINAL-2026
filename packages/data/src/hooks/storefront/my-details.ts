// Account › Edit details (T217), apart from queries.ts so only that page loads it.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MemberAccount, MyDetailsInput, MyEmailInput, MyPinInput } from '@smartapp/core';
import { useShopAdapters } from '../../adapters/index';
import { qk } from './qk';

/** What a new mobile or PIN asks for: their PIN, an email code, or nothing right after an email login. */
export function useMyLogin(slug: string, enabled: boolean) {
  const { customerAuth } = useShopAdapters();
  return useQuery({
    queryKey: qk.myLogin(slug),
    queryFn: () => customerAuth.getMyLogin({ slug }),
    enabled,
    staleTime: 0,
  });
}

function useSave<Input, Result>(slug: string, save: (input: Input) => Promise<Result>) {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: save,
    onSuccess: () => client.invalidateQueries({ queryKey: qk.account(slug) }),
  });
}

export function useSaveMyDetails(slug: string) {
  const { customerAuth } = useShopAdapters();
  return useSave<MyDetailsInput, MemberAccount>(slug, (input) =>
    customerAuth.saveMyDetails({ slug, ...input }),
  );
}

export function useSaveMyEmail(slug: string) {
  const { customerAuth } = useShopAdapters();
  return useSave<MyEmailInput, MemberAccount>(slug, (input) =>
    customerAuth.saveMyEmail({ slug, ...input }),
  );
}

export function useSaveMyPin(slug: string) {
  const { customerAuth } = useShopAdapters();
  return useSave<MyPinInput, { ok: true }>(slug, (input) =>
    customerAuth.saveMyPin({ slug, ...input }),
  );
}

export function useRemoveAddress(slug: string) {
  const { storefront } = useShopAdapters();
  return useSave(slug, (id: string) => storefront.removeAddress({ slug, id }));
}
