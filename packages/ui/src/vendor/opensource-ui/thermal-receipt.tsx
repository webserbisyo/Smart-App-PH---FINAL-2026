// Source: https://opensourceui.in/components/thermal-receipt · copied 2026-10-25 · MIT, Opensource UI by Bidyut Kundu
// Changes: our cn, paper colour and torn edges as tokens/utilities (no inline style), type sizes on our scale,
// sample data and labels removed (all from props; the tax row only shows when given). Nothing auto-updates.
// 2026-11-30 (T131): optional `header` (replaces the centred header), item `details` (indented lines under an
// item) and `notice` (a block between the items and the totals), for the printed kitchen ticket. Existing
// uses are unchanged.
// 2026-12-15 (T170): optional `state` (a framed line under the order and date in the centred header), for
// the customer's slip. Existing uses are unchanged.
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';

import { cn } from 'cn';
import { QrCode } from 'lucide-react';

export type ThermalReceiptItem = Readonly<{
  key: string;
  name: string;
  price: string;
  // Indented lines under the item (size, add-ons, the line's note).
  details?: readonly string[];
}>;

export type ThermalReceiptCardProps = Readonly<
  {
    storeName: string;
    storeAddress?: string;
    orderId: string;
    date: string;
    items: readonly ThermalReceiptItem[];
    subtotalLabel: string;
    subtotal: string;
    taxLabel?: string;
    tax?: string;
    totalLabel: string;
    total: string;
    footer?: string;
    // Replaces the decorative QR icon (for example a real QR code).
    code?: ReactNode;
    // Replaces the centred store / order / date header.
    header?: ReactNode;
    // A block between the items and the totals, after its own divider (for example the order note).
    notice?: ReactNode;
    // A framed line under the order and date in the centred header (for example PAID or CANCELLED).
    state?: ReactNode;
  } & ComponentPropsWithoutRef<'div'>
>;

// Thermal Receipt — paper slip with torn top and bottom edges.
export const ThermalReceiptCard = forwardRef<HTMLDivElement, ThermalReceiptCardProps>(
  (
    {
      className,
      storeName,
      storeAddress,
      orderId,
      date,
      items,
      subtotalLabel,
      subtotal,
      taxLabel,
      tax,
      totalLabel,
      total,
      footer,
      code,
      header,
      notice,
      state,
      ...props
    },
    ref,
  ) => (
    <div
      ref={ref}
      data-slot="thermal-receipt-card"
      className={cn('w-full font-mono', className)}
      {...props}
    >
      <div className="relative bg-paper px-4 py-5 text-paper-foreground shadow-md">
        <div className="pointer-events-none absolute -top-2 right-0 left-0 h-2 receipt-edge-top" />

        {header ?? (
          <div data-slot="thermal-receipt-card-header" className="text-center">
            <p className="text-sm font-bold tracking-widest">{storeName}</p>
            {storeAddress ? (
              <p className="mt-1 text-xs leading-snug text-muted-foreground">{storeAddress}</p>
            ) : null}
            <p className="mt-2 text-xs text-muted-foreground">
              {orderId} · {date}
            </p>
            {state ? (
              <p className="mt-3 border-2 border-border-strong px-2 py-1 text-xs font-bold uppercase">
                {state}
              </p>
            ) : null}
          </div>
        )}

        <div
          data-slot="thermal-receipt-card-divider"
          className="my-3 border-t border-dashed border-border-strong"
        />

        <div data-slot="thermal-receipt-card-items" className="space-y-1.5">
          {items.map((item) => (
            <div key={item.key} className="text-xs">
              <div className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{item.name}</span>
                <span className="shrink-0 tabular-nums">{item.price}</span>
              </div>
              {item.details?.map((detail, idx) => (
                <p key={idx} className="pl-4 leading-snug text-muted-foreground">
                  {detail}
                </p>
              ))}
            </div>
          ))}
        </div>

        {notice ? (
          <>
            <div className="my-3 border-t border-dashed border-border-strong" />
            {notice}
          </>
        ) : null}

        <div className="my-3 border-t border-dashed border-border-strong" />

        <div className="space-y-0.5 text-xs">
          <div className="flex justify-between text-muted-foreground">
            <span>{subtotalLabel}</span>
            <span className="tabular-nums">{subtotal}</span>
          </div>
          {taxLabel && tax ? (
            <div className="flex justify-between text-muted-foreground">
              <span>{taxLabel}</span>
              <span className="tabular-nums">{tax}</span>
            </div>
          ) : null}
          <div className="flex justify-between pt-1 text-sm font-bold">
            <span>{totalLabel}</span>
            <span className="tabular-nums">{total}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center gap-2">
          {code ?? <QrCode size={36} className="text-paper-foreground" aria-hidden />}
          {footer ? (
            <p className="text-center text-xs leading-snug text-muted-foreground">{footer}</p>
          ) : null}
        </div>

        <div className="pointer-events-none absolute right-0 -bottom-2 left-0 h-2 receipt-edge-bottom" />
      </div>
    </div>
  ),
);

ThermalReceiptCard.displayName = 'ThermalReceiptCard';
