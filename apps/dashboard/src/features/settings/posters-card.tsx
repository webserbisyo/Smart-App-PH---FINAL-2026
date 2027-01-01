import { PrinterIcon, QrCodeIcon } from 'lucide-react';
import { imageSources, settingsWords, shareWords, welcomeStampOffered } from '@smartapp/core';
import { useStampCard, useStorefront } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { ShopLogo } from '@smartapp/ui/compositions/shop-logo';
import { cn } from 'cn';
import { appIconUrl } from '@/app/app-qr';
import { env } from '@/app/env';
import { useMenuQrLogo } from '@/app/menu-qr-logo';
import { posterSheet, useQrPoster } from '@/app/qr-poster';
import { storefrontAppUrl, storefrontUrl } from '@/app/shop-link';
import { CheckLinkLine } from '@/app/shop-link-line';
import { ShopLookTheme } from '@/app/shop-look';
import { CardHead } from './settings-row.js';

const W = settingsWords.shop;
const SIZES = ['a4', 'a6'] as const;

/** The shop's two posters to print (T118, T161), each drawn small the way it comes out of the printer. */
export function PostersCard({ slug, name }: { slug: string; name: string }) {
  const sf = useStorefront(slug).data?.storefront;
  const logo = imageSources(sf?.info.logo, env.VITE_STOREFRONT_URL);
  const look = sf ? { look: sf.look, logo } : undefined;
  // The app poster promises the welcome stamp only while the stamp card gives one.
  const stampCard = useStampCard();
  const stamp = stampCard.data ? welcomeStampOffered(stampCard.data) : false;
  // The order poster's QR carries the logo too while Share my shop's switch is on (T252).
  const menuLogo = useMenuQrLogo();
  const order = useQrPoster(
    name,
    storefrontUrl(slug),
    undefined,
    menuLogo ? appIconUrl(slug) : undefined,
    look,
  );
  const app = useQrPoster(
    name,
    storefrontAppUrl(slug),
    { app: true, stamp },
    appIconUrl(slug),
    look,
  );
  const posters = [
    { title: W.orderPoster, line: W.orderPosterLine, scan: W.posterScan, app: false, use: order },
    {
      title: shareWords.appPosterTitle,
      line: W.appPosterLine,
      scan: shareWords.appPosterScan,
      app: true,
      use: app,
    },
  ];
  return (
    <Card className="gap-4 p-4">
      <CardHead title={W.posterCard} />
      {posters.map((poster) => (
        <div key={poster.title} className="flex items-center gap-3.5">
          <ShopLookTheme look={sf?.look}>
            <span
              aria-hidden="true"
              className={cn(
                'flex h-30 w-21 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg p-1.5 text-center',
                posterSheet(poster.app),
              )}
            >
              <ShopLogo name={name} src={logo} size="sm" className="size-6" />
              <span className="text-xs leading-none font-bold">{poster.scan}</span>
              <span className="flex rounded-md bg-paper p-1 text-paper-foreground">
                <QrCodeIcon className="size-9" />
              </span>
            </span>
          </ShopLookTheme>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h3 className="text-sm font-bold text-foreground">{poster.title}</h3>
              <p className="text-sm text-muted-foreground">{poster.line}</p>
            </div>
            <div className="flex gap-2">
              {SIZES.map((size) => (
                <Button
                  key={size}
                  type="button"
                  variant="outline"
                  className="h-11 gap-1.5 rounded-xl px-3 font-semibold"
                  aria-label={W.printPoster(poster.title, W.posterSize[size])}
                  disabled={poster.use.printing}
                  onClick={() => poster.use.print(size)}
                >
                  <PrinterIcon aria-hidden="true" />
                  {W.posterSize[size]}
                </Button>
              ))}
            </div>
          </div>
          {poster.use.node}
        </div>
      ))}
      <CheckLinkLine className="border-t border-border pt-3" />
    </Card>
  );
}
