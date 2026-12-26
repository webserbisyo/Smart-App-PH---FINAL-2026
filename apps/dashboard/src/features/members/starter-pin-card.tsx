import { useMemo } from 'react';
import { addMemberWords, formatManila, type StarterPin } from '@smartapp/core';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/use-nav-items';

const W = addMemberWords;

/**
 * A starter PIN to hand over (T216): it shows only here, once. The QR and the link fill in the member code;
 * the PIN is never in them, so a forwarded link alone opens nothing.
 */
export function StarterPinCard({ made }: { made: StarterPin }) {
  const shop = useShop();
  const code = made.member.memberCode ?? '';
  const link = `${storefrontUrl(shop.slug)}/login?card=${encodeURIComponent(code)}`;
  const message = useMemo(
    () => W.message({ name: made.member.name, shop: shop.name, link, code, pin: made.pin }),
    [made, shop.name, link, code],
  );
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-xl bg-member-soft px-3 py-2.5 text-member-text">
          <dt className="text-sm font-medium">{W.pinTitle}</dt>
          <dd className="font-mono text-3xl font-bold tracking-widest" data-testid="starter-pin">
            {made.pin}
          </dd>
        </div>
        <div className="min-w-0 rounded-xl bg-muted px-3 py-2.5">
          <dt className="text-sm text-muted-foreground">{W.code}</dt>
          <dd className="truncate font-mono text-xl leading-9 font-bold">{code}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">{W.pinHint(formatManila(made.until, 'date'))}</p>
      <CopyButton value={message} label={W.copy} className="h-12 text-base font-bold" />
      {/* The QR stays black on white so any phone camera reads it. */}
      <QRCode value={link} size={512} className="flex flex-col items-center gap-2">
        <div className="rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
          <QRCodeSvg
            role="img"
            aria-label={W.scan}
            className="size-40! overflow-hidden rounded-sm *:size-full"
          />
        </div>
        <p className="text-center text-sm text-muted-foreground">{W.scan}</p>
      </QRCode>
    </div>
  );
}
