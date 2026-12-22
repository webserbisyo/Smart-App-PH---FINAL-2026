'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { words, type OrderReceipt, type Storefront } from '@smartapp/core';
import { useOnline } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { notify } from '@smartapp/ui/compositions/notify';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { Spinner } from '@smartapp/ui/components/spinner';
import { Copy, Download, MoreVertical, Share2 } from 'lucide-react';
import { useFocusOnArrival } from '../../shell/use-when-idle';
import { formatOrderNumber } from '../receipt-rules';
// Its own module (T154), so only the receipt carries the summary words.
import {
  orderSummaryText,
  receiptContactWords,
  slipStateWords,
} from '@smartapp/core/rules/order-summary';

const MENU_ITEM = 'min-h-11 gap-2.5 px-3 text-base';

export interface ReceiptMoreMenuProps {
  readonly slug: string;
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
  readonly triggerId: string;
  readonly triggerClassName: string;
  // The button was tapped before the menu had loaded: open at once, and keep keyboard focus on it.
  readonly openNow: boolean;
  readonly focused: boolean;
}

/**
 * More on the receipt (copy details, save the picture, share), loaded once the page is idle. No Print for
 * customers (T155): the saved picture is the slip with its QR, and phone printing was not reliable.
 */
export function ReceiptMoreMenu({
  slug,
  order,
  storefront,
  receiptUrl,
  triggerId,
  triggerClassName,
  openNow,
  focused,
}: ReceiptMoreMenuProps) {
  const isOnline = useOnline();
  const [open, setOpen] = useState(openNow);
  const [savingImage, setSavingImage] = useState(false);
  // The picture is fetched as soon as the menu opens (T170), so a tap on Save image shares it at once:
  // the server takes about a second to draw it, and Safari refuses a share that comes too long after the
  // tap. One copy per order state, so a payment or status change fetches a fresh one.
  const picture = useRef<{ key: string; blob: Promise<Blob | null> } | null>(null);
  // An edit by the shop (items, time) and a part payment change the slip too (T199).
  const pictureKey = JSON.stringify([
    order.token,
    order.status,
    order.paymentStatus,
    order.paidAmount,
    order.totals.total,
    order.scheduledAt,
    order.lines.map((line) => [line.name, line.qty]),
  ]);
  const loadPicture = useCallback((): Promise<Blob | null> => {
    if (picture.current?.key === pictureKey) return picture.current.blob;
    const blob = fetch(`/${slug}/o/${order.token}/image`, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.blob();
        return response.ok && data.type.startsWith('image/') ? data : null;
      })
      .catch(() => null);
    picture.current = { key: pictureKey, blob };
    return blob;
  }, [pictureKey, slug, order.token]);

  useEffect(() => {
    if (open && isOnline) void loadPicture();
  }, [open, isOnline, loadPicture]);
  const trigger = useFocusOnArrival<HTMLButtonElement>(focused);
  const W = words.receipt.actions;
  const orderNo = formatOrderNumber(order.orderNo);

  async function handleCopyDetails() {
    // The full order (T154): shop, number, date, how, name, items, totals, payment, code and link.
    const text = orderSummaryText({ shopName: storefront.info.name, order, receiptUrl });
    // The menu closes on tap, so the toast is the feedback, both ways (decision T44).
    if (await copyText(text)) notify({ title: receiptContactWords.detailsCopied, tone: 'success' });
    else notify({ title: words.checkout.copyFailed, tone: 'error' });
  }

  // The image is fetched and checked first: an error answer is text, and handing it over as a file left
  // customers on a "receipt.png.txt" page with no way back in the installed app (decision R44). Phones
  // get the share sheet (Save Image puts it in Photos); computers download it. Nothing navigates.
  async function handleSaveImage() {
    if (savingImage) return;
    setSavingImage(true);
    const name = `receipt-${order.orderNo}.png`;
    try {
      const blob = await loadPicture();
      // The menu stays open with a spinner until the picture is here, then closes for the share sheet.
      setOpen(false);
      if (!blob) {
        picture.current = null;
        throw new Error('Not an image');
      }
      const file = new File([blob], name, { type: blob.type });
      const phone = window.matchMedia('(pointer: coarse)').matches;
      if (
        phone &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: W.shareTitle(storefront.info.name, orderNo),
          });
          return;
        } catch (error) {
          // Closed by the customer: done. Refused (the tap was too long ago): download instead.
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
    } catch {
      notify({ title: W.imageFailed, tone: 'error' });
    } finally {
      setSavingImage(false);
    }
  }

  async function handleShare() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: W.shareTitle(storefront.info.name, orderNo),
          text: W.shareText(orderNo),
          url: receiptUrl,
        });
        return;
      } catch {
        // Closed or not allowed: copy the link instead.
      }
    }
    if (await copyText(receiptUrl)) notify({ title: W.linkCopied, tone: 'success' });
    else notify({ title: words.checkout.copyFailed, tone: 'error' });
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        id={triggerId}
        render={
          <Button
            ref={trigger}
            variant="outline"
            size="icon"
            aria-label={W.more}
            className={triggerClassName}
          />
        }
      >
        <MoreVertical aria-hidden="true" className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onClick={handleCopyDetails} className={MENU_ITEM}>
          <Copy aria-hidden="true" />
          {W.copyDetails}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => void handleSaveImage()}
          disabled={!isOnline}
          closeOnClick={false}
          aria-busy={savingImage}
          className={MENU_ITEM}
        >
          {savingImage ? <Spinner aria-hidden="true" /> : <Download aria-hidden="true" />}
          <span className="flex-1">{savingImage ? slipStateWords.making : W.saveImage}</span>
          {!isOnline ? (
            <span className="text-xs text-muted-foreground">{W.needsInternet}</span>
          ) : null}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleShare} className={MENU_ITEM}>
          <Share2 aria-hidden="true" />
          {W.share}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
