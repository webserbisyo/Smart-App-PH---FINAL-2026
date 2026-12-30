'use client';

import { useCheckoutDraft, useMyAccount } from '@smartapp/data';

/** Remembers the prize a member tapped Use on, so checkout opens with it picked (T240). */
export function usePrizePick(slug: string): (prizeId: string) => void {
  const { draft, save } = useCheckoutDraft(slug);
  const memberCode = useMyAccount(slug).data?.memberCode ?? null;
  return (prizeId) =>
    save({
      ...(draft ?? {
        name: '',
        phone: '',
        email: '',
        rememberMe: true,
        paymentMethod: null,
        note: '',
        scheduledAt: null,
        memberCode,
      }),
      useReward: true,
      prizeId,
    });
}
