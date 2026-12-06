import { useState } from 'react';
import { DownloadIcon, PrinterIcon } from 'lucide-react';
import { shareWords, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { FieldError } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { QRCode, QRCodeDownload, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { useQrPoster } from '../qr-poster.js';

/** The file name of a saved QR: the link's own name, e.g. kanto-smash-webserbisyo-com-qr.png. */
function qrFileName(url: string): string {
  const name = url
    .replace(/^https?:\/\//, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${name.slice(0, 60) || 'shop'}-qr`;
}

/**
 * Share my shop: Dialog on tablet and desktop, Drawer on phone. The QR comes first (T147), the code alone,
 * black on paper white so any phone reads it, with Save QR (a PNG) and Print QR (only the code on the
 * page); the link and Copy link under it.
 */
export function ShareShopSheet({
  url,
  open,
  onOpenChange,
}: {
  url: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [copyFailed, setCopyFailed] = useState(false);
  const poster = useQrPoster('', url);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setCopyFailed(false);
      }}
      title={words.nav.shareMyShop}
      description={shareWords.description}
    >
      <div className="flex flex-col gap-3">
        <QRCode value={url} size={1024} className="flex flex-col items-center gap-3">
          <div className="rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
            <QRCodeSvg
              role="img"
              aria-label={shareWords.qrLabel}
              className="size-48! overflow-hidden rounded-sm *:size-full"
            />
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            <QRCodeDownload
              filename={qrFileName(url)}
              format="png"
              render={<Button variant="outline" className="h-11 gap-1.5" />}
            >
              <DownloadIcon aria-hidden="true" />
              {shareWords.saveQr}
            </QRCodeDownload>
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5"
              disabled={poster.printing}
              onClick={() => poster.print('qr')}
            >
              <PrinterIcon aria-hidden="true" />
              {shareWords.printQr}
            </Button>
          </div>
        </QRCode>
        <Input
          readOnly
          value={url}
          aria-label={words.nav.shareMyShop}
          className="h-11 text-base"
          onFocus={(event) => event.currentTarget.select()}
        />
        <CopyButton
          className="h-11"
          value={url}
          label={words.share.copy}
          onCopyFailed={() => setCopyFailed(true)}
        />
        {copyFailed ? <FieldError>{words.share.copyFailed}</FieldError> : null}
      </div>
      {poster.node}
    </ResponsiveDialog>
  );
}
