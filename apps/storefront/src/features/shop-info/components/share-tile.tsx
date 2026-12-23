'use client';

import { Share2Icon } from 'lucide-react';
import { words } from '@smartapp/core';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { CONTACT_TILE_CLASS, ContactTile } from '@smartapp/ui/compositions/contact-tiles';
import { notify } from '@smartapp/ui/compositions/notify';
import { shopHref } from '../../shell/shop-address';
import { useShop } from '../../shell/components/shop-context';

const W = words.storefrontShell.info;

/** Share the shop (T206): the phone's own share sheet, or the link copied where there is none. */
export function ShareTile() {
  const { slug, shop } = useShop();
  const name = shop.storefront.info.name;

  async function share() {
    const url = new URL(shopHref(slug), window.location.origin).href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: name, text: W.shareText(name), url });
        return;
      } catch (error) {
        // Closed by the customer: done. Refused by the browser: copy the link instead.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const copied = await copyText(url);
    notify({
      title: copied ? W.linkCopied : words.checkout.copyFailed,
      tone: copied ? 'success' : 'error',
    });
  }

  return (
    <button type="button" className={CONTACT_TILE_CLASS} onClick={() => void share()}>
      <ContactTile icon={<Share2Icon />} label={W.share} />
    </button>
  );
}
