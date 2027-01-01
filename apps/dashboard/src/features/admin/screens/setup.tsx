import * as React from 'react';
import { Link, useNavigate, useSearch, type LinkProps } from '@tanstack/react-router';
import {
  BadgePercentIcon,
  MailIcon,
  SaveIcon,
  StoreIcon,
  Undo2Icon,
  WalletIcon,
  WifiOffIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  DEMO_SHOPS,
  PLAN_PAY_METHODS,
  errorWords,
  formatPeso,
  planAmount,
  PlatformSetupSchema,
  settingsWords,
  type PlanPayMethod,
  type PlatformSetup,
} from '@smartapp/core';
import {
  errorCodeOf,
  usePlatformSetup,
  useSavePlatformSetup,
  useUploadSetupQr,
} from '@smartapp/data';
import {
  ActionBar,
  ActionBarGroup,
  ActionBarItem,
  ActionBarSelection,
} from '@smartapp/ui/components/action-bar';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Item } from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import { useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { BrandMark } from '@smartapp/ui/compositions/brand-mark';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { env } from '@/app/env';
import { ImageUploadRow } from '@/app/image-upload-row';
import { Notice } from '@/app/notice';
import { orderPhotoSrc } from '@/app/orders/order-photo';
import { PageError } from '@/app/page-state';
import { PesoInput } from '@/app/peso-input';
import { PageHead } from '@/app/shell/page-bar';
import { useOnlineStatus } from '@/app/use-online-status';
import { SETUP_SECTIONS } from '../search.js';

const A = adminWords;
const W = A.setup;
const D = adminDeskWords.setup;

type SetupSection = (typeof SETUP_SECTIONS)[number];
const SECTION_ICON: Record<SetupSection, LucideIcon> = {
  plan: BadgePercentIcon,
  pay: WalletIcon,
  emails: MailIcon,
  samples: StoreIcon,
};
// The QR is kept sharp so it scans (T65); smaller than QR_MIN and phone cameras struggle.
const QR_SIDE = 1000;
const QR_MIN = 300;
type QrKey = 'gcashQr' | 'mayaQr';

/**
 * Setup (decision T92): the price, the free trial, the 6-month bonus, where owners send money and the
 * Messenger link on the sign-up page. Shops keep the price they signed up at.
 */
export function AdminSetupScreen() {
  const setup = usePlatformSetup();
  const online = useOnlineStatus();
  const isPhone = useFormFactor() === 'phone';
  const section = useSearch({ from: '/admin/setup' }).section ?? 'plan';

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead
        title={W.title}
        tabs={
          isPhone
            ? SETUP_SECTIONS.map((id) => ({
                id,
                label: D.sections[id],
                active: id === section,
                link: <SectionLink id={id} />,
              }))
            : undefined
        }
        tabsLabel={D.label}
      />
      <div className="flex gap-6 px-4 pt-3 md:px-6 md:pt-6">
        {/* Beside the page from a tablet up: what each section is for, in one glance. */}
        {isPhone ? null : (
          <nav aria-label={D.label} className="w-60 shrink-0 xl:w-72">
            <ul className="sticky top-4 flex flex-col gap-1">
              {SETUP_SECTIONS.map((id) => {
                const Icon = SECTION_ICON[id];
                const active = id === section;
                return (
                  <li key={id}>
                    <Item
                      render={<SectionLink id={id} />}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex-nowrap gap-3 rounded-xl border-0 px-3 py-2.5',
                        active && 'bg-primary-soft [a]:hover:bg-primary-soft',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-lg',
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="size-4.5" />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-semibold">{D.sections[id]}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {D.hints[id]}
                        </span>
                      </span>
                    </Item>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
        <div className="flex max-w-3xl min-w-0 flex-1 flex-col gap-3 md:gap-4">
          {!online ? (
            <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
              {A.loadError}
            </Notice>
          ) : null}
          {setup.isPending ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-hidden="true">
              <Skeleton className="h-64 rounded-xl" />
            </div>
          ) : setup.isError && !setup.data ? (
            <PageError
              title={A.loadError}
              message={errorWords(errorCodeOf(setup.error))}
              retryLabel={A.tryAgain}
              onRetry={() => void setup.refetch()}
            />
          ) : (
            <SetupForm key={JSON.stringify(setup.data)} initial={setup.data} section={section} />
          )}
        </div>
      </div>
    </div>
  );
}

function SectionLink({ id, ...props }: { id: SetupSection } & Omit<LinkProps, 'to' | 'search'>) {
  return (
    <Link {...props} to="/admin/setup" search={id === 'plan' ? {} : { section: id }} replace />
  );
}

function SetupForm({ initial, section }: { initial: PlatformSetup; section: SetupSection }) {
  const navigate = useNavigate();
  const [form, setForm] = React.useState(initial);
  const [tried, setTried] = React.useState(false);
  const save = useSavePlatformSetup();
  const action = useAsyncAction();
  const parsed = PlatformSetupSchema.safeParse(form);
  const issue = (path: string) =>
    tried && !parsed.success && parsed.error.issues.some((i) => i.path[0] === path);
  const payIssue = (key: string) =>
    tried &&
    !parsed.success &&
    parsed.error.issues.some((i) => i.path[0] === 'payTo' && i.path[1] === key);
  const changed = JSON.stringify(form) !== JSON.stringify(initial);

  const set = <K extends keyof PlatformSetup>(key: K, value: PlatformSetup[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const setPay = (key: 'accountName' | 'gcash' | 'maya', value: string) =>
    setForm((prev) => ({ ...prev, payTo: { ...prev.payTo, [key]: value } }));
  const setQr = (key: QrKey, value: string | null) =>
    setForm((prev) => ({ ...prev, payTo: { ...prev.payTo, [key]: value } }));
  // New QR photos show from this computer until the page reloads.
  const [previews, setPreviews] = React.useState<Record<string, string>>({});
  const qrSrc = (ref: string | null) => (ref ? (previews[ref] ?? orderPhotoSrc(ref, 400)) : null);

  const submit = () => {
    setTried(true);
    if (!parsed.success) {
      // The first thing to fix may be on the other section: open it, so the red field is on screen.
      const field = parsed.error.issues[0]?.path[0];
      const wrong: SetupSection = field === 'payTo' || field === 'messengerUrl' ? 'pay' : 'plan';
      if (wrong !== section)
        void navigate({
          to: '/admin/setup',
          search: wrong === 'plan' ? {} : { section: wrong },
          replace: true,
        });
      return;
    }
    void action
      .run(() => save.mutateAsync(parsed.data))
      .then(() => notify({ title: W.saved, tone: 'success' }))
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };

  return (
    <form
      className="flex flex-col gap-3 md:gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {section === 'plan' ? (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>{W.priceCard}</CardTitle>
            <CardDescription>{W.line}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field data-invalid={issue('priceMonthly') || undefined}>
                <FieldLabel htmlFor="setup-price">{W.price}</FieldLabel>
                <PesoInput
                  id="setup-price"
                  value={form.priceMonthly}
                  onChange={(v) => set('priceMonthly', v)}
                  className="max-w-48"
                />
                <FieldDescription>{W.priceHelp}</FieldDescription>
              </Field>
              <Field data-invalid={issue('trialDays') || undefined}>
                <FieldLabel htmlFor="setup-trial">{W.trialDays}</FieldLabel>
                <Input
                  id="setup-trial"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  value={String(form.trialDays)}
                  onChange={(e) => set('trialDays', Math.round(Number(e.target.value) || 0))}
                  className="h-11 max-w-32 text-base md:h-9 md:text-sm"
                />
                <FieldDescription>{W.trialHelp}</FieldDescription>
              </Field>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="setup-bonus">{W.bonus}</FieldLabel>
                  <FieldDescription>
                    {W.bonusHelp(formatPeso(planAmount(6, form.priceMonthly, true)))}
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id="setup-bonus"
                  checked={form.sixMonthBonus}
                  onCheckedChange={(v) => set('sixMonthBonus', v)}
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
      ) : null}

      {section === 'pay' ? (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>{W.payCard}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-5">
            <FieldGroup className="lg:col-span-3">
              <Field data-invalid={payIssue('accountName') || undefined}>
                <FieldLabel htmlFor="setup-name">{W.accountName}</FieldLabel>
                <Input
                  id="setup-name"
                  value={form.payTo.accountName}
                  maxLength={80}
                  onChange={(e) => setPay('accountName', e.target.value)}
                  className="h-11 text-base md:h-9 md:text-sm"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={payIssue('gcash') || undefined}>
                  <FieldLabel htmlFor="setup-gcash">
                    <BrandMark name="gcash" className="size-4" />
                    {W.gcash}
                  </FieldLabel>
                  <Input
                    id="setup-gcash"
                    inputMode="tel"
                    value={form.payTo.gcash}
                    placeholder={W.numberPlaceholder}
                    maxLength={40}
                    onChange={(e) => setPay('gcash', e.target.value)}
                    className="h-11 text-base md:h-9 md:text-sm"
                  />
                </Field>
                <Field data-invalid={payIssue('maya') || undefined}>
                  <FieldLabel htmlFor="setup-maya">
                    <BrandMark name="maya" className="h-2.5 w-8" />
                    {W.maya}
                  </FieldLabel>
                  <Input
                    id="setup-maya"
                    inputMode="tel"
                    value={form.payTo.maya}
                    placeholder={W.numberPlaceholder}
                    maxLength={40}
                    onChange={(e) => setPay('maya', e.target.value)}
                    className="h-11 text-base md:h-9 md:text-sm"
                  />
                </Field>
              </div>
              {/* One QR row under the other: side by side they are too narrow for their buttons. */}
              <div className="flex flex-col gap-4">
                {PLAN_PAY_METHODS.map((m) => (
                  <SetupQrRow
                    key={m}
                    method={m}
                    src={qrSrc(m === 'gcash' ? form.payTo.gcashQr : form.payTo.mayaQr)}
                    invalid={payIssue(`${m}Qr`)}
                    onUploaded={(ref, preview) => {
                      setPreviews((p) => ({ ...p, [ref]: preview }));
                      setQr(`${m}Qr`, ref);
                    }}
                    onRemove={() => setQr(`${m}Qr`, null)}
                  />
                ))}
              </div>
              <Field data-invalid={issue('messengerUrl') || undefined}>
                <FieldLabel htmlFor="setup-messenger">{W.messenger}</FieldLabel>
                <Input
                  id="setup-messenger"
                  type="url"
                  inputMode="url"
                  value={form.messengerUrl}
                  maxLength={200}
                  onChange={(e) => set('messengerUrl', e.target.value.trim())}
                  className="h-11 text-base md:h-9 md:text-sm"
                />
                {issue('messengerUrl') ? (
                  <FieldError>{W.messengerBad}</FieldError>
                ) : (
                  <FieldDescription>{W.messengerHelp}</FieldDescription>
                )}
              </Field>
            </FieldGroup>
            <OwnerPreview payTo={form.payTo} qrSrc={qrSrc} />
          </CardContent>
        </Card>
      ) : null}

      {section === 'emails' ? (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle>{W.remindersCard}</CardTitle>
            <CardDescription>{W.remindersHint}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2">
              {W.reminders.map((line) => (
                <li key={line} className="flex items-start gap-2 text-sm">
                  <MailIcon
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {line}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {section === 'samples' ? <SampleLinks trialDays={initial.trialDays} /> : null}

      {/* Setup A (T132): the DiceUI Action Bar while something changed: Save or Undo. */}
      <ActionBar
        open={changed || action.status !== 'idle'}
        onOpenChange={(open) => {
          if (!open) setForm(initial);
        }}
        side="bottom"
        sideOffset={88}
        className="w-11/12 max-w-md gap-2 border-border/80 bg-card px-3 py-2 text-card-foreground shadow-xl md:w-auto"
      >
        <ActionBarSelection className="border-0 bg-transparent px-1 text-sm font-semibold whitespace-nowrap">
          {W.unsaved}
        </ActionBarSelection>
        <ActionBarGroup className="ml-auto flex items-center gap-1.5">
          <ActionBarItem
            variant="ghost"
            size="sm"
            className="h-11 gap-1.5 md:h-9"
            disabled={action.status === 'loading'}
            onClick={() => {
              setForm(initial);
              setTried(false);
            }}
          >
            <Undo2Icon aria-hidden="true" />
            {W.undo}
          </ActionBarItem>
          <ActionBarItem
            size="sm"
            className="h-11 gap-1.5 md:h-9"
            disabled={!changed || action.status === 'loading'}
            onClick={submit}
          >
            <SaveIcon aria-hidden="true" />
            {action.status === 'loading' ? W.saving : W.save}
          </ActionBarItem>
        </ActionBarGroup>
      </ActionBar>
    </form>
  );
}

/** Setup A (T132): on a computer, the owner's "Where to pay" as they will see it, empty numbers included. */
function OwnerPreview({
  payTo,
  qrSrc,
}: {
  payTo: PlatformSetup['payTo'];
  qrSrc: (ref: string | null) => string | null;
}) {
  const P = settingsWords.plan;
  const rows: { id: PlanPayMethod; label: string; number: string; qr: string | null }[] = [
    { id: 'gcash', label: W.gcash, number: payTo.gcash.trim(), qr: qrSrc(payTo.gcashQr) },
    { id: 'maya', label: W.maya, number: payTo.maya.trim(), qr: qrSrc(payTo.mayaQr) },
  ];
  return (
    <aside className="hidden flex-col gap-2 rounded-xl border bg-muted/40 p-3 lg:col-span-2 lg:flex">
      <p className="text-sm font-semibold">{W.previewTitle}</p>
      <p className="text-xs text-muted-foreground">{W.previewHint}</p>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <BrandMark name={r.id} className={r.id === 'maya' ? 'h-2 w-7' : 'size-3.5'} />
              {r.label}
            </span>
            {r.number ? (
              <span className="font-semibold tabular-nums">{r.number}</span>
            ) : (
              <span className="text-sm font-medium">{P.numberNotSet}</span>
            )}
            <span className="text-xs text-muted-foreground">{payTo.accountName}</span>
          </div>
          {r.qr ? (
            <span className="shrink-0 rounded-md bg-paper p-1 ring-1 ring-foreground/8">
              <img src={r.qr} alt="" className="size-14 object-contain" />
            </span>
          ) : (
            <span className="shrink-0 text-xs text-muted-foreground">{W.qrNotSet}</span>
          )}
        </div>
      ))}
    </aside>
  );
}

/** One of the founder's wallet QRs (T156): the shared photo row, sent to Setup's own storage place. */
function SetupQrRow({
  method,
  src,
  invalid,
  onUploaded,
  onRemove,
}: {
  method: PlanPayMethod;
  src: string | null;
  invalid: boolean;
  onUploaded: (ref: string, preview: string) => void;
  onRemove: () => void;
}) {
  const upload = useUploadSetupQr(method);
  return (
    <div className="flex flex-col gap-1">
      <ImageUploadRow
        id={`setup-${method}-qr`}
        kind="qr"
        maxSide={QR_SIDE}
        label={method === 'gcash' ? W.gcashQr : W.mayaQr}
        help={W.qrHelp}
        src={src}
        crop={{
          aspect: 1,
          side: QR_SIDE,
          pad: 0.06,
          minSide: QR_MIN,
          help: settingsWords.upload.qrCropHelp,
        }}
        frame={{ shape: 'square', minSide: QR_MIN }}
        qrCheck
        uploader={(blob) => upload.mutateAsync({ blob })}
        onUploaded={(done) => onUploaded(done.ref, done.preview)}
        onRemove={onRemove}
      />
      {invalid ? <FieldError>{errorWords('invalid_input')}</FieldError> : null}
    </div>
  );
}

/** The sample shops' links (T118 task 9.2), ready to paste into a Messenger reply. */
function SampleLinks({ trialDays }: { trialDays: number }) {
  const base = (env.VITE_SAMPLES_URL ?? env.VITE_STOREFRONT_URL).replace(/\/+$/, '');
  const all = `${base}/samples`;
  const links = DEMO_SHOPS.map((shop) => ({ ...shop, url: `${base}/${shop.slug}` }));
  const reply = W.reply(all, links.map((l) => `${l.name}: ${l.url}`).join('\n'), trialDays);
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>{W.samplesCard}</CardTitle>
        <CardDescription>{W.samplesHint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col gap-1">
          {[{ slug: 'samples', name: W.samplesAll, url: all }, ...links].map((l) => (
            <li key={l.slug} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium text-foreground">{l.name}</span>
                <span className="block truncate text-muted-foreground">{l.url}</span>
              </span>
              <CopyButton value={l.url} iconOnly className="size-11 shrink-0 md:size-9" />
            </li>
          ))}
        </ul>
        <CopyButton value={reply} label={W.copyReply} className="h-11 self-start md:h-9" />
      </CardContent>
    </Card>
  );
}
