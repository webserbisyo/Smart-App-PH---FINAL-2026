import * as React from 'react';
import { DownloadIcon, SendIcon, WalletIcon, XIcon } from 'lucide-react';
import {
  PLAN_MONTH_CHOICES,
  PLAN_PAY_METHODS,
  billingWords,
  errorWords,
  formatPeso,
  payQrWords,
  planAmount,
  planCoversUntil,
  settingsWords,
  words,
  type Plan,
  type PlanMonths,
  type PlanPayMethod,
} from '@smartapp/core';
import { errorCodeOf, useSubmitPlanPayment } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { saveQr } from '@smartapp/ui/lib/save-qr';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { ImageUploadRow, type UploadedImage } from '@/app/image-upload-row';
import { orderPhotoSrc } from '@/app/orders/order-photo';
import { useOnlineStatus } from '@/app/use-online-status';
import { dayLabel } from '../status.js';

const W = settingsWords.plan;
// A receipt screenshot is kept readable (T65).
const PROOF_SIDE = 1600;

// Pay 6 months, get 1 free (T92), when the founder has it on.
const priceOf = (plan: Plan, months: number) =>
  formatPeso(planAmount(months, plan.priceMonthly, plan.sixMonthBonus));
const coversOf = (plan: Plan, months: number, now: string) =>
  dayLabel(planCoversUntil(plan.paidUntil, months, now, plan.trialEndsAt));

interface MonthsProps {
  plan: Plan;
  now: string;
  months: PlanMonths;
  onMonths: (months: PlanMonths) => void;
}

/** 1, 3 or 6 months, each with its price and the day it pays up to. */
function MonthTiles({ plan, now, months, onMonths }: MonthsProps) {
  return (
    <ToggleGroup
      aria-label={W.howLong}
      value={[String(months)]}
      onValueChange={(value) => {
        const next = PLAN_MONTH_CHOICES.find((n) => String(n) === value[0]);
        if (next) onMonths(next);
      }}
      spacing={2}
      className="grid w-full grid-cols-3 items-stretch"
    >
      {PLAN_MONTH_CHOICES.map((n) => (
        <ToggleGroupItem
          key={n}
          value={String(n)}
          className={cn(
            CHOICE_CHIP,
            'h-auto min-h-26 min-w-0 flex-col items-start justify-start gap-0.5 p-3 text-left whitespace-normal',
          )}
        >
          <span className="font-bold text-foreground">{W.monthsOption(n)}</span>
          <span className="text-lg font-extrabold tabular-nums">{priceOf(plan, n)}</span>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {W.until(coversOf(plan, n, now))}
          </span>
          {n === 6 && plan.sixMonthBonus ? (
            <span className="mt-1 text-xs font-extrabold text-success-text">
              {billingWords.freeMonth}
            </span>
          ) : null}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Pay ahead, on the page (T203): pick how long, then one button with the price on it. */
export function PayAheadCard({
  disabled,
  onPay,
  ...choice
}: MonthsProps & { disabled: boolean; onPay: () => void }) {
  const { plan, now, months } = choice;
  const calm = plan.status === 'active' || plan.status === 'trial';
  return (
    <Card className="shrink-0 py-5">
      <CardHeader className="md:px-5">
        <CardTitle className="text-base font-bold">{calm ? W.aheadTitle : W.payPlan}</CardTitle>
        {calm ? (
          <CardDescription>
            {plan.status === 'trial' ? W.trialPayLine : W.aheadLine}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3.5 md:px-5">
        <MonthTiles {...choice} />
        <div className="flex flex-col gap-x-4 gap-y-2 md:flex-row md:items-center">
          <Button
            className="h-12 px-6 text-base font-bold md:min-w-44"
            disabled={disabled}
            onClick={onPay}
          >
            <WalletIcon />
            {W.payAmount(priceOf(plan, months))}
          </Button>
          <p className="hidden text-sm text-muted-foreground tabular-nums md:block">
            {W.paysUntil(coversOf(plan, months, now))}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function PayStep({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h4 className="flex items-center gap-2.5 text-base font-extrabold">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm text-primary tabular-nums">
          {step}
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}

/** The three steps of a payment (T203) and what they need before sending. */
function usePayment({ plan, now, months, onMonths, onSent }: MonthsProps & { onSent: () => void }) {
  const submit = useSubmitPlanPayment();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [method, setMethod] = React.useState<PlanPayMethod>('gcash');
  const [reference, setReference] = React.useState('');
  const [proof, setProof] = React.useState<UploadedImage | null>(null);
  const [tried, setTried] = React.useState(false);

  // Needed again since T134 (audit S12): the founder checks it, and the same number is refused twice.
  const refProblem = tried && reference.trim().length < 6 ? W.referenceBad : null;
  const proofProblem = tried && !proof ? W.proofRequired : null;

  const send = async () => {
    setTried(true);
    if (reference.trim().length < 6 || !proof) return;
    try {
      await action.run(() =>
        submit.mutateAsync({ months, method, reference: reference.trim(), proofPath: proof.ref }),
      );
      notify({ title: W.submitted, tone: 'success' });
      onSent();
    } catch (err) {
      const code = errorCodeOf(err);
      // T162 (audit S2): a second Send while one still waits is not "already checked".
      notify({
        title: code === 'payment_not_pending' ? W.alreadyWaiting : errorWords(code),
        tone: 'error',
      });
    }
  };

  const steps = (
    <div className="flex flex-col gap-6">
      <PayStep step={1} title={W.howLong}>
        <MonthTiles plan={plan} now={now} months={months} onMonths={onMonths} />
      </PayStep>

      <PayStep step={2} title={W.sendMoney}>
        <ToggleGroup
          aria-label={W.method}
          value={[method]}
          onValueChange={(value) => {
            const next = PLAN_PAY_METHODS.find((m) => m === value[0]);
            if (next) setMethod(next);
          }}
          spacing={2}
          className="grid w-full grid-cols-2"
        >
          {PLAN_PAY_METHODS.map((m) => (
            <ToggleGroupItem key={m} value={m} className={cn(CHOICE_CHIP, 'h-13 gap-2.5')}>
              <PayMethodBadge method={m} className="size-9 rounded-lg" />
              {words.shop.paymentMethod[m]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <SendTo plan={plan} method={method} amount={priceOf(plan, months)} />
      </PayStep>

      <PayStep step={3} title={W.showPaid}>
        <div className="flex flex-col gap-1.5">
          <ImageUploadRow
            id="pay-proof"
            kind="plan_proof"
            maxSide={PROOF_SIDE}
            label={billingWords.photo}
            pickLabel={W.addProof}
            src={proof?.preview ?? null}
            onUploaded={setProof}
            onRemove={() => setProof(null)}
            cover
          />
          {proofProblem ? (
            <p role="alert" className="text-sm font-medium text-destructive-text">
              {proofProblem}
            </p>
          ) : null}
        </div>
        <Field data-invalid={refProblem ? true : undefined}>
          <FieldLabel htmlFor="pay-reference">{W.reference}</FieldLabel>
          <Input
            id="pay-reference"
            className="h-11"
            autoComplete="off"
            maxLength={40}
            placeholder={W.referencePlaceholder}
            value={reference}
            aria-invalid={refProblem ? true : undefined}
            onChange={(e) => setReference(e.target.value)}
          />
          {refProblem ? <FieldError>{refProblem}</FieldError> : null}
        </Field>
      </PayStep>
    </div>
  );

  const button = (
    <AsyncButton
      type="submit"
      status={action.status}
      busyLabel={W.submitting}
      doneLabel={W.submit}
      disabled={!online}
      className="h-12 w-full text-base font-bold"
    >
      <SendIcon />
      {W.submit}
    </AsyncButton>
  );

  return {
    steps,
    button,
    onSubmit: (event: React.FormEvent) => {
      event.preventDefault();
      void send();
    },
  };
}

interface PayProps extends MonthsProps {
  onSent: () => void;
}

/** Paying beside the plan on a laptop: the steps scroll, Send payment stays in view. */
export function PayPanel({ onClose, ...props }: PayProps & { onClose: (() => void) | null }) {
  const pay = usePayment(props);
  return (
    <Card className="min-h-0 flex-1 gap-0 py-0">
      <form noValidate onSubmit={pay.onSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="scrollbar-fine flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-5">
          <div className="flex min-h-9 items-center justify-between gap-3">
            <h3 className="text-lg font-extrabold">{W.payPlan}</h3>
            {onClose ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 size-9 pointer-coarse:size-11"
                aria-label={W.closePay}
                onClick={onClose}
              >
                <XIcon />
              </Button>
            ) : null}
          </div>
          {pay.steps}
        </div>
        <div className="shrink-0 border-t px-5 py-3.5">{pay.button}</div>
      </form>
    </Card>
  );
}

/** The same steps over the page, where there is no room beside. */
export function PayDialog({
  open,
  onOpenChange,
  ...props
}: MonthsProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={W.payPlan} scroll>
      {open ? <PayDialogForm {...props} onSent={() => onOpenChange(false)} /> : null}
    </ResponsiveDialog>
  );
}

function PayDialogForm(props: PayProps) {
  const pay = usePayment(props);
  return (
    <form noValidate onSubmit={pay.onSubmit}>
      {pay.steps}
      <ResponsiveDialogFooter>{pay.button}</ResponsiveDialogFooter>
    </form>
  );
}

/** Where the money goes: our QR (T156), the exact amount and the number to copy. */
function SendTo({ plan, method, amount }: { plan: Plan; method: PlanPayMethod; amount: string }) {
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const name = words.shop.paymentMethod[method];
  const number = method === 'gcash' ? plan.payTo.gcash : plan.payTo.maya;
  const src = orderPhotoSrc(method === 'gcash' ? plan.payTo.gcashQr : plan.payTo.mayaQr, 640);
  const qr = src !== null && src !== failed ? src : null;

  const save = (from: string) => {
    setSaving(true);
    saveQr(from, payQrWords.fileName(`Smart App PH ${name}`))
      .then((result) => {
        if (result === 'saved') notify({ title: payQrWords.saved, tone: 'success' });
      })
      .catch(() => notify({ title: payQrWords.saveFailed, tone: 'error' }))
      .finally(() => setSaving(false));
  };

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-muted p-4">
      {qr ? (
        <span className="shrink-0 rounded-xl bg-paper p-2 ring-1 ring-foreground/8">
          <img
            src={qr}
            alt={payQrWords.alt(name)}
            className="size-24 object-contain sm:size-30"
            onError={() => setFailed(qr)}
          />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">{W.sendExactly}</span>
        <span className="text-2xl font-extrabold tabular-nums">{amount}</span>
        <span className="text-base font-bold tabular-nums">{number ?? W.numberNotSet}</span>
        <span className="text-xs text-muted-foreground">{plan.payTo.accountName}</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {number ? (
            <CopyButton
              value={number.replace(/\s/g, '')}
              label={W.copyNumber}
              className="h-11 md:h-10"
            />
          ) : null}
          {qr ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5 md:h-10"
              disabled={saving}
              onClick={() => save(qr)}
            >
              <DownloadIcon aria-hidden="true" />
              {payQrWords.save}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
