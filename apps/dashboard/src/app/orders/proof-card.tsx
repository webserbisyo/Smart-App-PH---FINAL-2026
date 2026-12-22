import * as React from 'react';
import { ImageOffIcon, ShieldAlertIcon } from 'lucide-react';
import {
  amountDueNow,
  formatPeso,
  hasReference,
  ordersWords,
  words,
  type BoardOrder,
  type Proof,
} from '@smartapp/core';
import { useProofUrl } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { orderNoLabel } from './order-ticket-label.js';

const C = ordersWords.chat;

/** A payment photo at full size, over the page. */
export function ProofZoom({
  src,
  orderNo,
  onClose,
}: {
  src: string | null;
  orderNo: number;
  onClose: () => void;
}) {
  return (
    <ResponsiveDialog
      open={src !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={C.photo}
    >
      {src ? (
        <img
          src={src}
          alt={C.photoAlt(orderNoLabel(orderNo))}
          className="mx-auto max-h-vh-70 w-auto rounded-xl border object-contain"
        />
      ) : null}
    </ResponsiveDialog>
  );
}

/** A payment photo as a small tile that opens at full size. */
export function ProofThumb({
  slug,
  proof,
  orderNo,
}: {
  slug: string;
  proof: Proof;
  orderNo: number;
}) {
  const url = useProofUrl(slug, proof.path);
  const [broken, setBroken] = React.useState(false);
  const [zoom, setZoom] = React.useState<string | null>(null);
  const src = url.data && !broken ? url.data : null;
  const box = 'h-36 w-26 shrink-0 overflow-hidden rounded-lg border bg-background';
  if (!src) {
    return url.isPending ? (
      <Skeleton className={box} />
    ) : (
      <span className={`flex items-center justify-center ${box}`}>
        <ImageOffIcon
          role="img"
          aria-label={C.photoMissing}
          className="size-5 text-muted-foreground"
        />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-label={C.zoom}
        onClick={() => setZoom(src)}
        className={`cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${box}`}
      >
        <img
          src={src}
          alt={C.photoAlt(orderNoLabel(orderNo))}
          onError={() => setBroken(true)}
          className="size-full object-cover object-top"
        />
      </button>
      <ProofZoom src={zoom} orderNo={orderNo} onClose={() => setZoom(null)} />
    </>
  );
}

/**
 * The payment photo on the order itself (T193): the photo, the amount to find and its reference, so the
 * owner checks and approves without opening the chat. The buttons stay in the bar below.
 */
export function ProofCard({
  slug,
  order,
  proof,
}: {
  slug: string;
  order: BoardOrder;
  proof: Proof | undefined;
}) {
  // What the photo should show: the downpayment on an order booked ahead (T195), else the total.
  const asked = amountDueNow(order);
  const rest = order.total - order.paidAmount - asked;
  return (
    <div data-slot="proof-card" className="flex gap-3.5 rounded-xl bg-muted p-3">
      {proof ? (
        <ProofThumb slug={slug} proof={proof} orderNo={order.orderNo} />
      ) : (
        <Skeleton className="h-36 w-26 shrink-0 rounded-lg" />
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <Badge variant="warning-light" size="lg" radius="full" className="gap-1 font-semibold">
          <ShieldAlertIcon aria-hidden="true" />
          {ordersWords.panel.toCheck}
        </Badge>
        <p className="text-xl font-extrabold tabular-nums">{formatPeso(asked)}</p>
        {rest > 0 ? (
          <p className="text-sm text-muted-foreground tabular-nums">
            {ordersWords.panel.downpaymentOf(formatPeso(order.total))}
            <span className="block">{ordersWords.panel.restLater(formatPeso(rest))}</span>
          </p>
        ) : null}
        {proof ? (
          hasReference(proof.referenceNo) ? (
            <p className="flex max-w-full items-center gap-1 text-sm">
              <span className="min-w-0 truncate font-mono font-semibold">
                {C.reference(proof.referenceNo)}
              </span>
              <CopyButton
                value={proof.referenceNo}
                iconOnly
                variant="ghost"
                className="-my-2 size-9 shrink-0"
              />
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{C.noReference}</p>
          )
        ) : null}
        <p className="text-sm text-muted-foreground">
          {ordersWords.panel.findFirst(words.shop.paymentMethod[order.paymentMethod])}
        </p>
      </div>
    </div>
  );
}
