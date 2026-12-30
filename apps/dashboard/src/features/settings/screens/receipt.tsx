import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  ImageIcon,
  MapPinIcon,
  SmartphoneIcon,
  CoinsIcon,
  StampIcon,
  UserIcon,
  XIcon,
} from 'lucide-react';
import {
  errorWords,
  RECEIPT_LINE_MAX,
  RECEIPT_QRS,
  type ReceiptLook,
  type ReceiptQr,
  type ReceiptSettings,
  receiptWords,
  settingsWords,
  pointsWords,
  goalOf,
  unitOf,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOwnerItems,
  useReceiptSettings,
  useSaveReceipt,
  useStorefront,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Textarea } from '@smartapp/ui/components/textarea';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { useTicketPaper } from '@/app/orders/ticket-paper';
import { PageError } from '@/app/page-state';
import { PrintPaper } from '@/app/print/print-paper';
import { printDirect, rollOf } from '@/app/print/printer';
import { PrinterSetup } from '@/app/print/printer-setup';
import { receiptDoc } from '@/app/print/receipt-doc';
import { useReceiptShop } from '@/app/print/use-receipt';
import { useIsPro } from '@/app/use-is-pro';
import { useShop } from '@/app/shop';
import { sampleReceipt } from '../sample-receipt.js';
import {
  SaveBar,
  SettingsCard,
  SettingsPage,
  SettingsSkeleton,
  SwitchRow,
  useDraft,
  useSectionSave,
} from '../settings-ui.js';

const W = receiptWords;

const QR_ICON: Readonly<Record<ReceiptQr, React.ReactNode>> = {
  app: <SmartphoneIcon aria-hidden="true" className="size-6" />,
  review: <BrandMark name="google" className="size-6" />,
  facebook: <BrandMark name="facebook" className="size-6" />,
  none: <XIcon aria-hidden="true" className="size-6" />,
};

/** Settings › Receipt (T234), on every plan since T256: every switch changes the paper beside it at once. */
export function ReceiptSettingsScreen() {
  const query = useReceiptSettings();
  if (query.isPending) return <SettingsSkeleton />;
  if (query.isError)
    return (
      <PageError
        title={W.loadError}
        message={errorWords(errorCodeOf(query.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={() => void query.refetch()}
      />
    );
  return <ReceiptForm settings={query.data} />;
}

function ReceiptForm({ settings }: { settings: ReceiptSettings }) {
  const shop = useShop();
  const facts = useReceiptShop();
  const paper = rollOf(useTicketPaper());
  const items = useOwnerItems().data;
  const card = useStorefront(shop.slug).data?.storefront.stampCard;
  const goal = card?.status === 'on' ? goalOf(card) : null;
  const unit = card ? unitOf(card) : 'stamp';
  const points = unit === 'point';
  const { draft, setDraft, dirty, reset } = useDraft<ReceiptLook>(settings.look);
  const save = useSaveReceipt();
  const section = useSectionSave(W.title);
  const set = (patch: Partial<ReceiptLook>) => setDraft((d) => ({ ...d, ...patch }));

  // Served by names a staff member: only Pro has staff, so Starter does not see the switch (T256).
  const { pro } = useIsPro();
  const sample = React.useMemo(() => sampleReceipt(items ?? [], goal, unit), [items, goal, unit]);
  const doc = React.useMemo(
    () =>
      receiptDoc({
        ...facts,
        ...sample,
        settings: { ...settings, look: { ...draft, served: pro && draft.served } },
      }),
    [facts, sample, settings, draft, pro],
  );
  const link: Readonly<Record<ReceiptQr, string | null>> = {
    app: facts.shopUrl,
    review: settings.reviewUrl,
    facebook: settings.facebookUrl,
    none: '',
  };
  const missing = (['review', 'facebook'] as const).filter((qr) => link[qr] === null);
  const sheet = <PrintPaper doc={doc} paper={paper} />;

  return (
    <SettingsPage
      id="receipt"
      preview={<div className="rounded-3xl border bg-muted/50 px-3 py-6">{sheet}</div>}
      previewNote={W.preview.note}
    >
      <SettingsCard title={W.show.title}>
        <SwitchRow
          id="r-logo"
          icon={<ImageIcon />}
          label={W.show.logo}
          help={facts.logo ? undefined : W.show.noLogo}
          checked={draft.logo && facts.logo !== null}
          disabled={facts.logo === null}
          onCheckedChange={(logo) => set({ logo })}
        />
        <SwitchRow
          id="r-address"
          icon={<MapPinIcon />}
          label={W.show.address}
          help={settings.address ? undefined : W.show.noAddress}
          checked={draft.address && settings.address !== null}
          disabled={settings.address === null}
          onCheckedChange={(address) => set({ address })}
        />
        {pro ? (
          <SwitchRow
            id="r-served"
            icon={<UserIcon />}
            label={W.show.served}
            checked={draft.served}
            onCheckedChange={(served) => set({ served })}
          />
        ) : null}
        <SwitchRow
          id="r-stamps"
          icon={points ? <CoinsIcon /> : <StampIcon />}
          label={points ? pointsWords.receipt.show : W.show.stamps}
          help={
            goal !== null ? W.show.stampsHelp : points ? pointsWords.receipt.off : W.show.stampsOff
          }
          checked={draft.stamps}
          onCheckedChange={(stamps) => set({ stamps })}
        />
      </SettingsCard>

      <SettingsCard title={W.qr.title}>
        <ToggleGroup
          value={[draft.qr]}
          onValueChange={(next) => {
            const qr = RECEIPT_QRS.find((q) => q === next[0]);
            if (qr) set({ qr });
          }}
          aria-label={W.qr.title}
          spacing={2}
          className="grid w-full grid-cols-2 sm:grid-cols-4"
        >
          {RECEIPT_QRS.map((qr) => (
            <ToggleGroupItem
              key={qr}
              value={qr}
              disabled={link[qr] === null && draft.qr !== qr}
              className="h-20 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
            >
              {QR_ICON[qr]}
              {W.qr.choices[qr]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {missing.length > 0 ? (
          <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="text-sm text-muted-foreground">
              {W.qr.missing[missing.length > 1 ? 'both' : (missing[0] ?? 'both')]}
            </p>
            <Button
              variant="link"
              className="h-11 gap-1 px-0 md:h-9"
              render={<Link to="/settings/shop" />}
              nativeButton={false}
            >
              {W.qr.addLink}
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </SettingsCard>

      <SettingsCard title={W.lastLine.title}>
        <div className="flex flex-col gap-1.5">
          <Textarea
            aria-label={W.lastLine.title}
            aria-describedby="r-left"
            placeholder={W.lastLine.placeholder}
            value={draft.lastLine}
            maxLength={RECEIPT_LINE_MAX}
            rows={2}
            // One line on the paper: Enter would only be lost.
            onChange={(e) => set({ lastLine: e.target.value.replace(/\n/g, ' ') })}
          />
          <p id="r-left" className="text-right text-xs text-muted-foreground tabular-nums">
            {W.lastLine.left(RECEIPT_LINE_MAX - draft.lastLine.length)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {W.lastLine.ideas.map((idea) => (
            <Button
              key={idea}
              type="button"
              variant="outline"
              className="h-auto min-h-11 py-2 text-left whitespace-normal"
              onClick={() => set({ lastLine: idea })}
            >
              {idea}
            </Button>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title={W.printer.title}>
        <PrinterSetup onTest={() => void printDirect('test', () => Promise.resolve(doc))} />
      </SettingsCard>

      <section
        aria-label={W.preview.title}
        className="flex flex-col gap-4 rounded-2xl border bg-muted/50 p-4 xl:hidden"
      >
        <h2 className="text-base font-bold">{W.preview.title}</h2>
        {sheet}
      </section>

      <SaveBar
        dirty={dirty}
        valid
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
        }}
        onSave={() => void section.save(() => save.mutateAsync(draft))}
      />
    </SettingsPage>
  );
}
