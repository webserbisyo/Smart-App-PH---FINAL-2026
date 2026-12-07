import { formatPeso, ordersWords, type BoardOrder, type OwnerOrder } from '@smartapp/core';
import { orderSummaryText } from '@smartapp/core/rules/order-summary';
import { Button } from '@smartapp/ui/components/button';
import { MessengerIcon } from '@smartapp/ui/compositions/messenger-icon';
import { notify } from '@smartapp/ui/compositions/notify';
import { copyText } from '@smartapp/ui/lib/copy-text';
import { cn } from 'cn';
import { orderNoLabel } from './order-ticket-label.js';
import { storefrontUrl } from '../shop-link.js';
import { useShop } from '../shop.js';

// The shop's Page inbox in Meta Business Suite: where a Facebook Page's Messenger chats are answered.
// Meta gives no link to one customer's chat without the Messenger webhook (MVP B), so the order is
// copied to paste, and its receipt link opens the same order in Orders search (T151).
export const PAGE_INBOX_URL = 'https://business.facebook.com/latest/inbox/all';

const W = ordersWords.messenger;

/** Messenger beside Call and Text in the order panel: opens the inbox with this order copied. */
export function MessengerOrderButton({
  order,
  detail,
  className,
}: {
  order: BoardOrder;
  // The full order, once loaded: then the whole summary is copied (T154), else the one-line order.
  detail?: OwnerOrder | undefined;
  className?: string | undefined;
}) {
  const shop = useShop();

  // The link opens the inbox by itself; the copy starts on the same tap.
  function onOpen() {
    const orderNo = orderNoLabel(order.orderNo);
    const text = detail
      ? orderSummaryText({
          shopName: shop.name,
          order: detail,
          receiptUrl: `${storefrontUrl(detail.slug)}/o/${detail.token}`,
        })
      : W.orderLine(orderNo, formatPeso(order.total), order.customerName);
    void copyText(text).then((ok) =>
      notify(
        ok ? { title: W.copied(orderNo), tone: 'success' } : { title: W.opened, tone: 'info' },
      ),
    );
  }

  return (
    <Button
      variant="outline"
      nativeButton={false}
      render={<a href={PAGE_INBOX_URL} target="_blank" rel="noopener noreferrer" />}
      onClick={onOpen}
      className={cn('h-11 gap-1.5 font-semibold md:h-9', className)}
    >
      <MessengerIcon />
      {ordersWords.detail.messenger}
    </Button>
  );
}
