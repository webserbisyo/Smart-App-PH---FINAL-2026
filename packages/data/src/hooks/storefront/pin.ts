// Log in with a PIN (T216), apart from queries.ts so only the Log in page loads it.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PinLoginInput, PinSetupInput } from '@smartapp/core';
import { useShopAdapters } from '../../adapters/index';

export function usePinLogin(slug: string) {
  const { customerAuth } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: PinLoginInput) => customerAuth.loginWithPin({ slug, ...input }),
    onSuccess: (result) => {
      if (result.step === 'in') void client.invalidateQueries({ queryKey: ['storefront'] });
    },
  });
}

export function usePinSetup(slug: string) {
  const { customerAuth } = useShopAdapters();
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: (input: PinSetupInput) => customerAuth.setUpPin({ slug, ...input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['storefront'] }),
  });
}
