'use client';

import { useState } from 'react';
import { words, type OrderReceipt, type Storefront } from '@smartapp/core';
// Its own module (T154), so only the receipt carries the summary words.
import { orderSummaryText, receiptContactWords, telHref } from '@smartapp/core/rules/order-summary';
import { Button } from '@smartapp/ui/components/button';
import { MessengerIcon } from '@smartapp/ui/compositions/messenger-icon';
import { notify } from '@smartapp/ui/compositions/notify';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { cn } from '@smartapp/ui/lib/utils';
import { Copy, MessageCircle, PhoneIcon } from 'lucide-react';
import { buildMessengerUrl } from '../receipt-rules';

export interface MessengerHandoffProps {
  readonly order: OrderReceipt;
  readonly storefront: Storefront;
  readonly receiptUrl: string;
}

/**
 * Questions about the order (T154): Messenger and Call side by side, whichever the shop has set. Messenger
 * is a real link (so phones never block it) that also copies the full order, and the m.me link carries
 * the same text where the Messenger app fills it in. On a computer the Call button shows the number,
 * with a Copy button beside it, since a laptop can't call.
 */
export function MessengerHandoff({ order, storefront, receiptUrl }: MessengerHandoffProps) {
  const [copyFailed, setCopyFailed] = useState(false);
  const { name, contact } = storefront.info;
  const messengerUsername = contact.messengerUsername;
  const phone = contact.phone;

  if (!messengerUsername && !phone) return null;

  const W = receiptContactWords;
  const orderText = orderSummaryText({ shopName: name, order, receiptUrl });
  const messengerUrl = messengerUsername ? buildMessengerUrl(messengerUsername, orderText) : null;

  // Runs on the tap itself, before the link opens: the copy starts while the page still has the tap.
  function copyForMessenger() {
    void copyText(orderText).then((ok) => {
      if (ok) {
        setCopyFailed(false);
        notify({ title: W.copied, tone: 'success' });
      } else {
        setCopyFailed(true);
      }
    });
  }

  async function copyNumber(number: string) {
    if (await copyText(number)) notify({ title: W.numberCopied, tone: 'success' });
    else notify({ title: words.checkout.copyFailed, tone: 'error' });
  }

  return (
    <section
      id="receipt-messenger-handoff"
      aria-labelledby="receipt-messenger-title"
      className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-xs ring-1 ring-foreground/8 sm:p-6 print:hidden"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-shop-10-soft text-shop-10-soft-foreground">
          <MessageCircle aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="receipt-messenger-title" className="text-base font-semibold">
            {W.title}
          </h2>
          <p className="text-sm text-muted-foreground">{messengerUrl ? W.text : W.textCall}</p>
        </div>
      </div>

      <div className={cn('grid gap-3', messengerUrl && phone ? 'sm:grid-cols-2' : 'grid-cols-1')}>
        {messengerUrl ? (
          <Button
            id="receipt-messenger-button"
            nativeButton={false}
            render={<a href={messengerUrl} target="_blank" rel="noopener noreferrer" />}
            onClick={copyForMessenger}
            className="h-12 w-full gap-2 rounded-full text-base font-semibold"
          >
            <MessengerIcon className="size-5" />
            {W.button}
          </Button>
        ) : null}
        {phone ? (
          <div className="flex gap-2">
            <Button
              id="receipt-call-button"
              variant={messengerUrl ? 'outline' : 'default'}
              nativeButton={false}
              render={<a href={telHref(phone)} />}
              aria-label={W.callShop(name, phone)}
              className={cn(
                'h-12 min-w-0 flex-1 gap-2 rounded-full text-base font-semibold',
                messengerUrl && 'bg-card',
              )}
            >
              <PhoneIcon aria-hidden="true" className="size-5" />
              <span className="lg:hidden">{W.call}</span>
              <span className="hidden truncate tabular-nums lg:inline">{phone}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={W.copyNumber}
              onClick={() => void copyNumber(phone)}
              className="hidden size-12 shrink-0 rounded-full bg-card lg:inline-flex"
            >
              <Copy aria-hidden="true" className="size-5" />
            </Button>
          </div>
        ) : null}
      </div>

      {/* When copying fails, the text shows in a box to copy by hand. */}
      {copyFailed ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-muted-foreground">{W.pasteThis}</span>
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                // On failure the box stays for copying by hand.
                if (await copyText(orderText)) {
                  setCopyFailed(false);
                  notify({ title: W.copied, tone: 'success' });
                }
              }}
              className="h-11 shrink-0 gap-1.5 rounded-full px-4"
            >
              <Copy aria-hidden="true" className="size-4" />
              {W.copy}
            </Button>
          </div>
          <textarea
            readOnly
            value={orderText}
            rows={8}
            aria-label={W.pasteThis}
            className="w-full resize-none rounded-xl border bg-background p-2.5 font-mono text-base text-foreground select-all"
            onFocus={(e) => e.target.select()}
          />
        </div>
      ) : null}
    </section>
  );
}
