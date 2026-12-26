import * as React from 'react';
import {
  BluetoothIcon,
  CheckIcon,
  ImageIcon,
  MapPinIcon,
  PrinterIcon,
  QrCodeIcon,
  SmartphoneIcon,
  StampIcon,
  UserIcon,
  XIcon,
} from 'lucide-react';
import { useOwnerItems, useOwnerSettings } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Textarea } from '@smartapp/ui/components/textarea';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { notify } from '@smartapp/ui/compositions/notify';
import { ChoiceChips } from '@/app/choice-chips';
import { usePeople } from '@/app/pro/use-pro';
import { useShop } from '@/app/shop';
import { storefrontUrl } from '@/app/shop-link';
import { SettingsCard, SettingsPage, SwitchRow } from '../settings-ui.js';
import { ReceiptPaper, type ReceiptLine, type ReceiptLook } from './receipt-paper.js';

const START: ReceiptLook = {
  logo: true,
  address: true,
  cashier: true,
  stamps: true,
  qr: 'app',
  message: 'Salamat po! See you again.',
  wide: false,
};

const QR = [
  {
    value: 'app',
    icon: <SmartphoneIcon aria-hidden="true" className="size-6" />,
    label: 'Your app',
  },
  { value: 'review', icon: <BrandMark name="google" className="size-6" />, label: 'Google rating' },
  { value: 'facebook', icon: <BrandMark name="facebook" className="size-6" />, label: 'Facebook' },
  { value: 'none', icon: <XIcon aria-hidden="true" className="size-6" />, label: 'No QR' },
] as const;

const LINES = [
  'Salamat po! See you again.',
  'Order ahead next time, no need to line up.',
  'Rate us and get a free drink.',
] as const;

/** Settings › Receipt: every switch changes the paper beside it at once. */
export function ReceiptSettingsScreen() {
  const [look, setLook] = React.useState(START);
  const [printer, setPrinter] = React.useState<'none' | 'looking' | 'ready'>('none');
  const items = (useOwnerItems().data ?? []).filter((i) => i.status === 'active');
  const settings = useOwnerSettings().data;
  const link = storefrontUrl(useShop().slug);
  const cashier = usePeople().find((p) => p.role === 'cashier')?.name ?? 'Mika';
  const set = (patch: Partial<ReceiptLook>) => setLook((b) => ({ ...b, ...patch }));
  const lines: ReceiptLine[] = items
    .slice(0, 3)
    .map((i, n) => ({ name: i.name, qty: n === 1 ? 2 : 1, each: i.basePrice }));
  const paper = (
    <ReceiptPaper
      look={look}
      lines={lines}
      address={settings?.shop.contact.address ?? ''}
      link={link}
      cashier={cashier}
    />
  );
  const find = () => {
    setPrinter('looking');
    window.setTimeout(() => {
      setPrinter('ready');
      notify({ title: 'Printer connected', tone: 'success' });
    }, 1400);
  };

  return (
    <SettingsPage
      id="receipt"
      preview={<div className="rounded-3xl border bg-muted/50 py-6">{paper}</div>}
      previewNote="Changes as you pick on the left."
    >
      <SettingsCard title="What to show">
        <SwitchRow
          id="r-logo"
          icon={<ImageIcon />}
          label="Your logo"
          checked={look.logo}
          onCheckedChange={(logo) => set({ logo })}
        />
        <SwitchRow
          id="r-address"
          icon={<MapPinIcon />}
          label="Address"
          checked={look.address}
          onCheckedChange={(address) => set({ address })}
        />
        <SwitchRow
          id="r-cashier"
          icon={<UserIcon />}
          label="Who served"
          checked={look.cashier}
          onCheckedChange={(cashier_) => set({ cashier: cashier_ })}
        />
        <SwitchRow
          id="r-stamps"
          icon={<StampIcon />}
          label="Their stamp card"
          help="Members see how close they are to the prize"
          checked={look.stamps}
          onCheckedChange={(stamps) => set({ stamps })}
        />
      </SettingsCard>
      <SettingsCard title="QR at the bottom">
        <ToggleGroup
          value={[look.qr]}
          onValueChange={(v) => {
            const next = QR.find((q) => q.value === v[0]);
            if (next) set({ qr: next.value });
          }}
          aria-label="QR at the bottom"
          spacing={2}
          className="grid w-full grid-cols-2 sm:grid-cols-4"
        >
          {QR.map((q) => (
            <ToggleGroupItem
              key={q.value}
              value={q.value}
              className="h-20 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
            >
              {q.icon}
              {q.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </SettingsCard>
      <SettingsCard title="Last line">
        <Textarea
          aria-label="Last line"
          value={look.message}
          maxLength={80}
          rows={2}
          onChange={(e) => set({ message: e.target.value })}
        />
        <div className="flex flex-wrap gap-2">
          {LINES.map((l) => (
            <Button
              key={l}
              variant="outline"
              className="h-auto min-h-11 py-2 text-left whitespace-normal"
              onClick={() => set({ message: l })}
            >
              {l}
            </Button>
          ))}
        </div>
      </SettingsCard>
      <SettingsCard title="Printer">
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-xl bg-accent text-primary"
          >
            <PrinterIcon className="size-6" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="font-bold">
              {printer === 'ready' ? 'Counter printer' : 'No printer on this device'}
            </p>
            <p className="text-sm text-muted-foreground">
              {printer === 'ready'
                ? 'Ready. New receipts print by themselves'
                : 'Turn your Bluetooth printer on, then tap Connect'}
            </p>
          </div>
          {printer === 'ready' ? (
            <Button
              variant="outline"
              className="h-11 gap-2 font-bold"
              onClick={() => notify({ title: 'Test receipt sent', tone: 'success' })}
            >
              <CheckIcon aria-hidden="true" />
              Print a test
            </Button>
          ) : (
            <Button
              className="h-11 gap-2 font-bold"
              disabled={printer === 'looking'}
              onClick={find}
            >
              <BluetoothIcon aria-hidden="true" />
              {printer === 'looking' ? 'Looking…' : 'Connect'}
            </Button>
          )}
        </div>
        <ChoiceChips
          label="Paper size"
          value={look.wide ? '80' : '58'}
          onChange={(v) => set({ wide: v === '80' })}
          className="grid grid-cols-2"
          itemClassName="justify-center"
          choices={[
            { value: '58', label: 'Small, 58 mm' },
            { value: '80', label: 'Wide, 80 mm' },
          ]}
        />
      </SettingsCard>
      <section
        aria-label="How it looks"
        className="flex flex-col gap-4 rounded-2xl border bg-muted/50 p-4 xl:hidden"
      >
        <h2 className="flex items-center gap-2 text-base font-bold">
          <QrCodeIcon aria-hidden="true" className="size-5 text-muted-foreground" />
          How it looks
        </h2>
        {paper}
      </section>
    </SettingsPage>
  );
}
