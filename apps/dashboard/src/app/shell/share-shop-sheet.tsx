import { useState } from 'react';
import { DownloadIcon, PrinterIcon } from 'lucide-react';
import { shareWords, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { FieldError } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Switch } from '@smartapp/ui/components/switch';
import { QRCode, QRCodeDownload, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { notify } from '@smartapp/ui/compositions/notify';
import { savePicture } from '@smartapp/ui/lib/save-qr';
import { appIconUrl, appQrPicture, APP_QR_LEVEL, AppQrIcon } from '../app-qr.js';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { setMenuQrLogo, useMenuQrLogo } from '../menu-qr-logo.js';
import { useQrPoster } from '../qr-poster.js';
import { CheckLinkLine } from '../shop-link-line.js';
import { storefrontAppUrl, storefrontUrl } from '../shop-link.js';
import type { ShareTab } from './share-shop.js';

/** The file name of a saved QR: the link's own name, e.g. kanto-smash-webserbisyo-com-app-qr.png. */
function qrFileName(url: string): string {
  const name = url
    .replace(/^https?:\/\//, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${name.slice(0, 60) || 'shop'}-qr`;
}

/** One link: what it opens, its QR with Save QR and Print QR (the code alone), the link and Copy link. */
function LinkPanel({
  url,
  name,
  help,
  qrLabel,
  icon,
  logoSwitch,
}: {
  url: string;
  name: string;
  help: string;
  qrLabel: string;
  /** The centre icon: always on the App QR (T170), on the shop QR while its switch is on (T252). */
  icon?: string | undefined;
  /** The shop QR's Logo in the middle switch (T252). */
  logoSwitch?: { checked: boolean; onCheckedChange: (on: boolean) => void } | undefined;
}) {
  const [copyFailed, setCopyFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const poster = useQrPoster('', url, undefined, icon);

  async function saveWithIcon(iconSrc: string) {
    setSaving(true);
    try {
      await savePicture(await appQrPicture(url, iconSrc), qrFileName(url), { phoneOnly: true });
    } catch {
      notify({ title: shareWords.saveQrFailed, tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{help}</p>
      <QRCode
        value={url}
        size={1024}
        level={icon ? APP_QR_LEVEL : 'M'}
        className="flex flex-col items-center gap-3"
      >
        <div className="relative rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
          <QRCodeSvg
            role="img"
            aria-label={qrLabel}
            className="size-48! overflow-hidden rounded-sm *:size-full"
          />
          {icon ? <AppQrIcon src={icon} className="size-10" /> : null}
        </div>
        {logoSwitch ? (
          <div className="flex min-h-11 w-full items-center justify-between gap-3">
            <label htmlFor="menu-qr-logo" className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-foreground">{shareWords.logoSwitch}</span>
              <span className="text-sm text-muted-foreground">{shareWords.logoSwitchHint}</span>
            </label>
            <Switch
              id="menu-qr-logo"
              checked={logoSwitch.checked}
              onCheckedChange={logoSwitch.onCheckedChange}
            />
          </div>
        ) : null}
        <div className="grid w-full grid-cols-2 gap-2">
          {icon ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5"
              disabled={saving}
              onClick={() => void saveWithIcon(icon)}
            >
              <DownloadIcon aria-hidden="true" />
              {shareWords.saveQr}
            </Button>
          ) : (
            <QRCodeDownload
              filename={qrFileName(url)}
              format="png"
              render={<Button variant="outline" className="h-11 gap-1.5" />}
            >
              <DownloadIcon aria-hidden="true" />
              {shareWords.saveQr}
            </QRCodeDownload>
          )}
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
        aria-label={name}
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
      {poster.node}
    </div>
  );
}

/**
 * Share my shop: Dialog on tablet and desktop, Drawer on phone. Three links: the Shop link opens the shop to
 * order; the App link opens Get the app, the steps to add the shop to a phone (T161); the Join link opens the
 * stamp card's Join page (T194). Each has its QR first
 * (T147), the code alone, black on paper white so any phone reads it, with Save QR and Print QR, then the
 * link and Copy link.
 */
export function ShareShopSheet({
  slug,
  tab,
  open,
  onOpenChange,
}: {
  slug: string;
  // The link it opens on: Members opens it on the Join link.
  tab: ShareTab;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const menuLogo = useMenuQrLogo();
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.nav.shareMyShop}
      description={shareWords.description}
    >
      <Tabs key={tab} defaultValue={tab} className="gap-4">
        <TabBar aria-label={shareWords.tabs} className="grid w-full grid-cols-3">
          <TabBarItem value="shop">{shareWords.shopTab}</TabBarItem>
          <TabBarItem value="app">{shareWords.appTab}</TabBarItem>
          <TabBarItem value="join">{shareWords.joinTab}</TabBarItem>
        </TabBar>
        <TabsContent value="shop">
          <LinkPanel
            url={storefrontUrl(slug)}
            name={shareWords.shopTab}
            help={shareWords.shopHelp}
            qrLabel={shareWords.qrLabel}
            icon={menuLogo ? appIconUrl(slug) : undefined}
            logoSwitch={{ checked: menuLogo, onCheckedChange: setMenuQrLogo }}
          />
        </TabsContent>
        <TabsContent value="app">
          <LinkPanel
            url={storefrontAppUrl(slug)}
            name={shareWords.appTab}
            help={shareWords.appHelp}
            qrLabel={shareWords.appQrLabel}
            icon={appIconUrl(slug)}
          />
        </TabsContent>
        <TabsContent value="join">
          <LinkPanel
            url={`${storefrontUrl(slug)}/join`}
            name={shareWords.joinTab}
            help={shareWords.joinHelp}
            qrLabel={shareWords.joinQrLabel}
          />
        </TabsContent>
      </Tabs>
      <CheckLinkLine className="border-t border-border pt-3" />
    </ResponsiveDialog>
  );
}
