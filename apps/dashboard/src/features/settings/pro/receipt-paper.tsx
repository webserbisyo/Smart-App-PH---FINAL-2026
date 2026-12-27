import { formatPeso } from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { cn } from 'cn';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { ShopMark } from '@/app/shell/shop-status';
import { useShop } from '@/app/shop';

export interface ReceiptLook {
  logo: boolean;
  address: boolean;
  cashier: boolean;
  stamps: boolean;
  qr: 'app' | 'review' | 'facebook' | 'none';
  message: string;
  wide: boolean;
}

export const QR_WORDS: Readonly<Record<Exclude<ReceiptLook['qr'], 'none'>, string>> = {
  app: 'Scan to order next time',
  review: 'Scan to rate us on Google',
  facebook: 'Scan to follow us',
};

export interface ReceiptLine {
  name: string;
  qty: number;
  each: number;
}

/** The receipt as it comes out of the printer: black on white whatever the dashboard's look is. */
export function ReceiptPaper({
  look,
  lines,
  address,
  link,
  cashier,
  className,
}: {
  look: ReceiptLook;
  lines: readonly ReceiptLine[];
  address: string;
  link: string;
  cashier: string;
  className?: string | undefined;
}) {
  const shop = useShop();
  const total = lines.reduce((n, l) => n + l.qty * l.each, 0);
  // The note a customer would hand over: the next ₱500.
  const cash = Math.ceil(total / 50_000) * 50_000;
  const rule = 'border-t border-dashed border-paper-foreground/40';
  return (
    <div
      className={cn(
        'mx-auto flex flex-col gap-3 bg-paper px-5 py-6 text-sm text-paper-foreground shadow-lg transition-all duration-slow',
        look.wide ? 'w-80' : 'w-64',
        className,
      )}
    >
      <div className="flex flex-col items-center gap-2 text-center">
        {look.logo ? <ShopMark shop={shop} size="lg" /> : null}
        <p className="text-lg leading-tight font-extrabold">{shop.name}</p>
        {look.address ? <p className="text-xs">{address}</p> : null}
      </div>
      <div className={cn(rule, 'flex justify-between pt-3 text-xs')}>
        <span>Order {orderNoLabel(42)} · Walk-in</span>
        <span>1:05 PM</span>
      </div>
      {look.cashier ? <p className="-mt-2 text-xs">Served by {cashier}</p> : null}
      <ul className={cn(rule, 'flex flex-col gap-1.5 pt-3')}>
        {lines.map((l) => (
          <li key={l.name} className="flex justify-between gap-3">
            <span>
              {l.qty}× {l.name}
            </span>
            <span className="tabular-nums">{formatPeso(l.qty * l.each)}</span>
          </li>
        ))}
      </ul>
      <div className={cn(rule, 'flex items-baseline justify-between pt-3 text-xl font-extrabold')}>
        <span>Total</span>
        <span className="tabular-nums">{formatPeso(total)}</span>
      </div>
      <p className="-mt-2 flex justify-between text-xs">
        <span>Cash {formatPeso(cash)}</span>
        <span>Change {formatPeso(cash - total)}</span>
      </p>
      {look.stamps ? (
        <div className={cn(rule, 'flex flex-col items-center gap-1.5 pt-3')}>
          <p className="text-xs font-bold">Stamp card: 6 of 8</p>
          <p aria-hidden="true" className="flex gap-1">
            {Array.from({ length: 8 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'size-4 rounded-full border-2 border-paper-foreground',
                  i < 6 && 'bg-paper-foreground',
                )}
              />
            ))}
          </p>
        </div>
      ) : null}
      {look.qr === 'none' ? null : (
        <div className={cn(rule, 'flex flex-col items-center gap-2 pt-4')}>
          <QRCode value={link} size={112} level="M">
            <QRCodeSvg role="img" aria-label={QR_WORDS[look.qr]} />
          </QRCode>
          <p className="text-xs font-bold">{QR_WORDS[look.qr]}</p>
        </div>
      )}
      {look.message ? (
        <p className="text-center font-semibold text-balance">{look.message}</p>
      ) : null}
    </div>
  );
}
