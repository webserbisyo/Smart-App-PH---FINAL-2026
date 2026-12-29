import * as React from 'react';
import { FlaskConicalIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import {
  BANK_ACCOUNTS_MAX,
  PAYMENT_METHODS,
  PH_BANKS,
  paymentLabel,
  settingsWords,
  takesTransfers,
  words,
  type OwnerSettings,
  type PaymentAccount,
  type PaymentMethod,
  type PaymentSettings,
} from '@smartapp/core';
import { useSavePayments } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { NativeSelect, NativeSelectOption } from '@smartapp/ui/components/native-select';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import { Switch } from '@smartapp/ui/components/switch';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { ImageUploadRow } from '@/app/image-upload-row';
import { Notice } from '@/app/notice';
import { orderPhotoSrc } from '@/app/orders/order-photo';
import { PesoInput } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import { useSupport } from '@/app/support';
import { SupportLockedNotice } from '@/app/support-locked';
import { EditButton, RowsCard, SettingsRow } from '../settings-row.js';
import { DownpaymentCard, downpaymentReady } from '../downpayment-card.js';
import { PaymentsPreview } from '../payments-preview.js';
import { complete, editable, missing, TRANSFERS, wayLine } from '../ways.js';
import { SaveBar, SettingsPage, WithSettings, useDraft, useSectionSave } from '../settings-ui.js';

const W = settingsWords.payments;
// GCash and Maya show their own marks on a white chip (T156); the rest keep Lucide icons.
const BRANDED: readonly PaymentMethod[] = ['gcash', 'maya'];
// The QR is kept sharp so it scans (T65).
const QR_SIDE = 1000;
// Smaller than this and a phone camera struggles to read the code.
const QR_MIN = 300;
const U = settingsWords.upload;
const SAMPLE_TOTAL = 34500;
// An order booked for later: what a downpayment is for (T195). Its card and the preview show the same one.
const SAMPLE_BOOKED = 134900;

function blankAccount(method: PaymentMethod): PaymentAccount {
  return {
    // Orders remember the account by this id (T84).
    id: `pay-${crypto.randomUUID()}`,
    method,
    bank: null,
    accountName: null,
    accountNumber: null,
    qr: null,
    sample: false,
  };
}

export function PaymentsSettingsScreen() {
  return <WithSettings>{(settings) => <PaymentsForm settings={settings} />}</WithSettings>;
}

/**
 * Settings › Payments: the ways that are on, each with what customers see of it (T204); the ones that are off
 * wait under them; then the downpayment.
 */
function PaymentsForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  const phone = useFormFactor() === 'phone';
  const { draft, setDraft, dirty, reset } = useDraft<PaymentSettings>(settings.payments);
  const savePayments = useSavePayments();
  // Payment accounts are locked in help mode (T132 Q3): the API refuses them too.
  const helping = useSupport() !== null;
  const section = useSectionSave(settingsWords.sectionTitles.payments);
  // New QR photos show from this phone until the page reloads.
  const [previews, setPreviews] = React.useState<Record<string, string>>({});
  // The way whose details are open (T194); one that still needs something is always open.
  const [editing, setEditing] = React.useState<PaymentMethod | null>(null);
  // Its switch moves to the other card when it is turned on or off, and the keyboard goes with it.
  const [moved, setMoved] = React.useState<PaymentMethod | null>(null);
  React.useEffect(() => {
    if (moved) document.getElementById(`pay-${moved}`)?.focus();
  }, [moved, draft.payments]);
  // Turning a method off and on again keeps what was typed.
  const parked = React.useRef(new Map<PaymentMethod, PaymentAccount[]>());

  const accounts = draft.payments;
  const methodsOn = new Set(accounts.map((a) => a.method));
  const onlyOne = methodsOn.size === 1;
  const anySample = accounts.some((a) => a.sample);
  const valid =
    accounts.length > 0 && accounts.every(complete) && downpaymentReady(draft.downpayment);
  const canSend = takesTransfers({ payments: accounts });
  const paidAhead = canSend && downpaymentReady(draft.downpayment) ? draft.downpayment : null;

  // Accounts stay grouped by method in the usual order; a method's accounts keep the order they were added.
  const ordered = (list: PaymentAccount[]) =>
    PAYMENT_METHODS.flatMap((m) => list.filter((a) => a.method === m));

  const toggle = (method: PaymentMethod, on: boolean) => {
    // A way just turned on opens its details, unless they were typed before.
    setMoved(method);
    const kept = parked.current.get(method);
    if (on && TRANSFERS.includes(method) && !kept?.every(complete)) setEditing(method);
    setDraft((d) => {
      if (on) {
        const back = parked.current.get(method) ?? [blankAccount(method)];
        return { ...d, payments: ordered([...d.payments, ...back]) };
      }
      const leaving = d.payments.filter((a) => a.method === method);
      if (leaving.length > 0) parked.current.set(method, leaving);
      return { ...d, payments: d.payments.filter((a) => a.method !== method) };
    });
  };

  const update = (id: string, method: PaymentMethod, patch: Partial<PaymentAccount>) => {
    setMoved(null);
    // Typing the last missing detail must not fold the form away under the owner's hands.
    setEditing(method);
    setDraft((d) => ({
      ...d,
      // Editing a sample account makes it the owner's own.
      payments: d.payments.map((a) => (a.id === id ? { ...a, ...patch, sample: false } : a)),
    }));
  };

  const addBank = () => {
    setMoved(null);
    setEditing('bank');
    setDraft((d) => ({ ...d, payments: ordered([...d.payments, blankAccount('bank')]) }));
  };
  const removeAccount = (id: string) => {
    setMoved(null);
    setDraft((d) => ({ ...d, payments: d.payments.filter((a) => a.id !== id) }));
  };
  const qrOf = (account: PaymentAccount): string | null =>
    account.qr ? (previews[account.qr] ?? orderPhotoSrc(account.qr, 400)) : null;
  const iconOf = (method: PaymentMethod) => (
    <PayMethodIcon method={method} className={method === 'maya' ? 'h-2.5 w-7' : undefined} />
  );
  const toneOf = (method: PaymentMethod) => (BRANDED.includes(method) ? 'brand' : 'plain');
  const off = PAYMENT_METHODS.filter((method) => !methodsOn.has(method));

  return (
    <SettingsPage
      id="payments"
      preview={
        <PaymentsPreview
          slug={shop.slug}
          payments={accounts}
          sampleTotal={paidAhead ? SAMPLE_BOOKED : SAMPLE_TOTAL}
          downpayment={paidAhead}
          editing={editing}
          qrSrc={qrOf}
        />
      }
    >
      <SupportLockedNotice />
      {anySample ? (
        <Notice tone="warning" icon={<FlaskConicalIcon className="size-4" />}>
          {W.sample}
        </Notice>
      ) : null}
      <RowsCard title={W.methodsCard} line={W.methodsLine}>
        {PAYMENT_METHODS.filter((method) => methodsOn.has(method)).map((method) => {
          const own = accounts.filter((a) => a.method === method);
          const last = onlyOne;
          const locked = !own.every(complete);
          const open = editable(method) && (editing === method || locked);
          const name = words.shop.paymentMethod[method];
          const withQr = own.find((a) => a.qr);
          const qr = withQr ? qrOf(withQr) : null;
          // A bank's QR is a bonus; the wallets are paid by it.
          const noQr = BRANDED.includes(method) && !withQr && !open;
          const details = `pay-${method}-details`;
          return (
            <SettingsRow
              key={method}
              icon={iconOf(method)}
              tone={toneOf(method)}
              title={name}
              titleFor={`pay-${method}`}
              line={last ? W.lastMethod : wayLine(method, own, draft.codMaxTotal)}
              action={
                <span className="flex shrink-0 items-center gap-1">
                  {qr && !phone ? (
                    <img
                      src={qr}
                      alt={W.qrAlt(name)}
                      className="size-10 rounded-lg bg-brand-chip object-contain p-0.5"
                    />
                  ) : null}
                  {noQr ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 gap-1.5 rounded-xl bg-warning-soft px-3 font-semibold text-warning-text hover:bg-warning-soft/80 hover:text-warning-text"
                      aria-label={W.addQrAria(name)}
                      onClick={() => setEditing(method)}
                    >
                      <PlusIcon aria-hidden="true" />
                      {W.addQr}
                    </Button>
                  ) : null}
                  {editable(method) && !locked && !(phone && noQr) ? (
                    <EditButton
                      name={name}
                      open={open}
                      controls={details}
                      onClick={() => setEditing(open ? null : method)}
                    />
                  ) : null}
                  <Switch
                    id={`pay-${method}`}
                    className="ml-1.5"
                    checked
                    disabled={last}
                    onCheckedChange={(next) => toggle(method, next)}
                  />
                </span>
              }
            >
              {open ? (
                <div id={details} className="flex flex-col gap-3 pb-2 sm:pl-13">
                  {TRANSFERS.includes(method)
                    ? own.map((account) => (
                        <AccountFields
                          key={account.id}
                          account={account}
                          qrSrc={qrOf(account)}
                          // A shop with more than one bank can remove any of them; the switch turns off the last.
                          onRemove={own.length > 1 ? () => removeAccount(account.id) : undefined}
                          onChange={(patch) => update(account.id, method, patch)}
                          onPreview={(ref, preview) =>
                            setPreviews((p) => ({ ...p, [ref]: preview }))
                          }
                        />
                      ))
                    : null}
                  {method === 'bank' ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Button
                        variant="outline"
                        className="h-11 gap-1.5 md:h-9"
                        disabled={own.length >= BANK_ACCOUNTS_MAX}
                        onClick={addBank}
                      >
                        <PlusIcon aria-hidden="true" />
                        {W.addBank}
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        {W.bankLimit(BANK_ACCOUNTS_MAX)}
                      </span>
                    </div>
                  ) : null}
                  {method === 'cod' ? (
                    <Field className="sm:w-64">
                      <FieldLabel htmlFor="cod-max">{W.codMax}</FieldLabel>
                      <PesoInput
                        id="cod-max"
                        value={draft.codMaxTotal ?? 0}
                        onChange={(value) =>
                          setDraft((d) => ({ ...d, codMaxTotal: value > 0 ? value : null }))
                        }
                      />
                      <FieldDescription>{W.codMaxHelp}</FieldDescription>
                    </Field>
                  ) : null}
                </div>
              ) : null}
            </SettingsRow>
          );
        })}
      </RowsCard>

      {off.length > 0 ? (
        <RowsCard>
          {off.map((method) => {
            const name = words.shop.paymentMethod[method];
            return (
              <SettingsRow
                key={method}
                icon={iconOf(method)}
                tone={toneOf(method)}
                title={name}
                line={wayLine(method, [], null)}
                action={
                  <Button
                    id={`pay-${method}`}
                    type="button"
                    variant="ghost"
                    className="h-11 shrink-0 gap-1.5 rounded-xl bg-primary-soft px-3.5 font-semibold text-primary hover:bg-primary-soft/80 hover:text-primary"
                    aria-label={W.turnOnAria(name)}
                    onClick={() => toggle(method, true)}
                  >
                    <PlusIcon aria-hidden="true" />
                    {W.turnOn}
                  </Button>
                }
              />
            );
          })}
        </RowsCard>
      ) : null}

      <DownpaymentCard
        rule={draft.downpayment}
        onChange={(downpayment) => setDraft((d) => ({ ...d, downpayment }))}
        canSend={canSend}
        sampleTotal={SAMPLE_BOOKED}
        hasCash={methodsOn.has('cash') || methodsOn.has('cod')}
      />

      <SaveBar
        dirty={dirty}
        valid={valid && !helping}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
        }}
        onSave={() => void section.save(() => savePayments.mutateAsync(draft))}
      />
    </SettingsPage>
  );
}

/** One transfer account: the bank (banks only), the name and number customers send to, and its QR. */
function AccountFields({
  account,
  qrSrc,
  onChange,
  onRemove,
  onPreview,
}: {
  account: PaymentAccount;
  qrSrc: string | null;
  onChange: (patch: Partial<PaymentAccount>) => void;
  onRemove: (() => void) | undefined;
  onPreview: (ref: string, preview: string) => void;
}) {
  const { method } = account;
  const id = `pay-${account.id}`;
  const need = missing(account);
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-muted/40 p-3">
      {method === 'bank' ? (
        <div className="flex items-end gap-2">
          <Field className="min-w-0 flex-1" data-invalid={need.bank ? true : undefined}>
            <FieldLabel htmlFor={`${id}-bank`}>{W.bank}</FieldLabel>
            <NativeSelect
              id={`${id}-bank`}
              // Phone size: 44 px tall, 16 px text so iOS does not zoom.
              className="w-full [&_select]:h-11 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm"
              value={account.bank ?? ''}
              aria-invalid={need.bank ? true : undefined}
              onChange={(e) =>
                onChange({ bank: PH_BANKS.find((b) => b === e.target.value) ?? null })
              }
            >
              <NativeSelectOption value="" disabled>
                {W.bankPick}
              </NativeSelectOption>
              {PH_BANKS.map((bank) => (
                <NativeSelectOption key={bank} value={bank}>
                  {words.shop.bank[bank]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          {onRemove ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11 shrink-0 text-muted-foreground md:size-9"
              aria-label={W.removeBank(paymentLabel(account))}
              onClick={onRemove}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ) : null}
      {need.bank ? <FieldError>{W.bankRequired}</FieldError> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={need.name ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>{W.accountName}</FieldLabel>
          <Input
            className="h-11 md:h-9"
            id={`${id}-name`}
            value={account.accountName ?? ''}
            maxLength={80}
            aria-invalid={need.name ? true : undefined}
            onChange={(e) => onChange({ accountName: e.target.value || null })}
          />
        </Field>
        <Field data-invalid={need.number ? true : undefined}>
          <FieldLabel htmlFor={`${id}-number`}>{W.accountNumber(method)}</FieldLabel>
          <Input
            className="h-11 md:h-9"
            id={`${id}-number`}
            value={account.accountNumber ?? ''}
            inputMode={method === 'bank' ? 'numeric' : 'tel'}
            maxLength={40}
            aria-invalid={need.number ? true : undefined}
            onChange={(e) => onChange({ accountNumber: e.target.value || null })}
          />
        </Field>
      </div>
      {need.name || need.number ? <FieldError>{W.required}</FieldError> : null}
      <ImageUploadRow
        id={`${id}-qr`}
        kind="qr"
        maxSide={QR_SIDE}
        label={method === 'qr_ph' ? W.qrRequired : W.qr}
        help={W.qrHelp}
        src={qrSrc}
        // T156: square crop with a white border, the shape said up front, and the code read before saving.
        crop={{ aspect: 1, side: QR_SIDE, pad: 0.06, minSide: QR_MIN, help: U.qrCropHelp }}
        frame={{ shape: 'square', minSide: QR_MIN }}
        qrCheck
        onUploaded={(done) => {
          onPreview(done.ref, done.preview);
          onChange({ qr: done.ref });
        }}
        onRemove={() => onChange({ qr: null })}
      />
      {need.qr ? <FieldError>{W.required}</FieldError> : null}
    </div>
  );
}
