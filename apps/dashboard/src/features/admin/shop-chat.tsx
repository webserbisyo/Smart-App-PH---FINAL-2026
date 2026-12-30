import * as React from 'react';
import { MessageCircleIcon } from 'lucide-react';
import { adminDeskWords, type AdminShopDetail } from '@smartapp/core';
import { useMarkBillingSeen, useSendBillingNote } from '@smartapp/data';
import { cn } from 'cn';
import { BillingChat, BillingComposer } from '@/app/billing-thread';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty } from '@/app/page-state';
import { ReviewBar, UndoBar } from './shop-money.js';

const D = adminDeskWords;

/**
 * One shop's chat with Smart App PH (T253), the same in Messages and in the shop's panel. It opens at the
 * newest line, older ones are a scroll up, and a payment that waits is checked right above the box. The
 * owner's lines count as read here, never from opening the shop's other tabs.
 */
export function ShopChat({
  shop,
  after,
  className,
}: {
  shop: AdminShopDetail;
  // Under the box: the next payment or message waiting.
  after?: React.ReactNode;
  className?: string | undefined;
}) {
  const note = useSendBillingNote();
  const { mutate: markSeen } = useMarkBillingSeen();
  const now = useNow().getTime();
  const pending = shop.pending;
  const undo = shop.undo && new Date(shop.undo.until).getTime() > now ? shop.undo : null;
  const onSeen = React.useCallback(() => markSeen({ shopId: shop.id }), [markSeen, shop.id]);

  const composer = (
    <div className="flex flex-col gap-3">
      {undo ? (
        <UndoBar key={undo.paymentId} shop={shop} paymentId={undo.paymentId} until={undo.until} />
      ) : pending ? (
        // Keyed so each payment gets its own retry key (T134, audit S6).
        <ReviewBar key={pending.id} shop={shop} payment={pending} />
      ) : null}
      <BillingComposer
        quick={pending ? undefined : D.quickReplies}
        onSend={async (text) => {
          await note.mutateAsync({ shopId: shop.id, text });
        }}
      />
      {after}
    </div>
  );

  if (shop.thread.length === 0)
    return (
      <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
        <PageEmpty
          icon={<MessageCircleIcon className="size-8 text-muted-foreground" />}
          title={D.messages.empty}
          description={D.panel.noChat}
          className="flex-1"
        />
        <div className="shrink-0 border-t pt-3">{composer}</div>
      </div>
    );
  return (
    <BillingChat
      thread={shop.thread}
      payments={shop.payments}
      viewer="admin"
      ownerName={shop.ownerName}
      onSeen={onSeen}
      composer={composer}
      className={cn('flex-1', className)}
    />
  );
}
