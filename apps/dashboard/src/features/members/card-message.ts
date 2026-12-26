import { useCallback } from 'react';
import { addMemberWords } from '@smartapp/core';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/use-nav-items';

/** The login link of a new card and the message that hands it over. The PIN is only in the message. */
export function useCardMessage() {
  const shop = useShop();
  return useCallback(
    (card: { name: string; memberCode: string; pin: string }) => {
      const link = `${storefrontUrl(shop.slug)}/login?card=${encodeURIComponent(card.memberCode)}`;
      const message = addMemberWords.message({
        name: card.name,
        shop: shop.name,
        link,
        code: card.memberCode,
        pin: card.pin,
      });
      return { link, message };
    },
    [shop.slug, shop.name],
  );
}
