import * as React from 'react';
import { CameraIcon, HourglassIcon, ReceiptTextIcon, SendIcon, WalletIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  PLAN_MONTH_CHOICES,
  planAmount,
  proWords,
  settingsWords,
  type Plan,
  type PlanMonths,
  type PlanMove,
  type PlanPayMethod,
} from '@smartapp/core';
import { errorCodeOf, usePlan, useSubmitPlanPayment } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { StepTrack } from '@/app/step-track';
import { useOnlineStatus } from '@/app/use-online-status';
import { dayLabel } from '../status.js';
import { PayMethodPick, ProofFields, SendTo, useProof } from '../pay-parts.js';

const W = proWords;
const B = proWords.bill;

const STEPS = [
  { icon: ReceiptTextIcon, label: B.steps.bill },
  { icon: WalletIcon, label: B.steps.send },
  { icon: CameraIcon, label: B.steps.show },
] as const;

/** Moving up in three short steps: the bill, sending it, the proof. Starter keeps working while we check. */
export function MoveToPro({
  plan,
  open,
  onOpenChange,
}: {
  plan: Plan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={W.move} scroll>
      {open && plan.move ? (
        // A new bill (the amount changed) starts the steps again.
        <MoveSteps
          key={plan.move.asOf}
          plan={plan}
          now={plan.move}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </ResponsiveDialog>
  );
}

function MoveSteps({ plan, now, onClose }: { plan: Plan; now: PlanMove; onClose: () => void }) {
  // The bill they saw is the bill they pay, even if a day passes while the money is on its way.
  const [bill] = React.useState(now);
  const refresh = usePlan().refetch;
  const submit = useSubmitPlanPayment();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [step, setStep] = React.useState(0);
  const [months, setMonths] = React.useState<PlanMonths>(bill.choices[0]?.months ?? 1);
  const [method, setMethod] = React.useState<PlanPayMethod>('gcash');
  const proof = useProof();
  const choice = bill.choices.find((c) => c.months === months);
  if (!choice) return null;
  const amount = formatPeso(choice.amount);

  const send = async () => {
    const shown = proof.check();
    if (!shown) return;
    try {
      await action.run(() => submit.mutateAsync({ months, method, ...shown, moveAsOf: bill.asOf }));
      notify({ title: B.done, tone: 'success' });
      onClose();
    } catch (err) {
      const code = errorCodeOf(err);
      if (code === 'plan_changed') {
        void refresh();
        notify({ title: B.changed, tone: 'error' });
        setStep(0);
        return;
      }
      notify({
        title:
          code === 'payment_not_pending' ? settingsWords.plan.alreadyWaiting : errorWords(code),
        tone: 'error',
      });
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (step < STEPS.length - 1) setStep(step + 1);
        else void send();
      }}
    >
      <StepTrack steps={STEPS} at={step} />
      {step === 0 ? (
        <>
          <MonthPick bill={bill} months={months} onMonths={setMonths} />
          <Bill plan={plan} bill={bill} months={months} />
          <ul className="flex flex-col gap-3 text-sm">
            <Note icon={<HourglassIcon />} title={B.worksTitle}>
              {B.worksLine}
            </Note>
            <Note icon={<ReceiptTextIcon />} title={B.staysTitle}>
              {B.staysLine}
            </Note>
          </ul>
          <ResponsiveDialogFooter>
            <Button type="submit" className="h-12 w-full gap-2 text-base font-bold tabular-nums">
              <WalletIcon aria-hidden="true" />
              {B.pay(amount)}
            </Button>
            <p className="pt-2 text-center text-xs text-muted-foreground tabular-nums">
              {B.after(formatPeso(bill.priceMonthly))}
            </p>
          </ResponsiveDialogFooter>
        </>
      ) : (
        <>
          {step === 1 ? (
            <>
              <PayMethodPick method={method} onMethod={setMethod} />
              <SendTo plan={plan} method={method} amount={amount} />
            </>
          ) : (
            <ProofFields id="pro" proof={proof} />
          )}
          <ResponsiveDialogFooter>
            <div className="grid grid-cols-5 gap-2">
              <Button
                type="button"
                variant="outline"
                className="col-span-2 h-12 text-base font-bold"
                onClick={() => setStep(step - 1)}
              >
                {B.back}
              </Button>
              {step === 1 ? (
                <Button type="submit" className="col-span-3 h-12 text-base font-bold">
                  {B.sent}
                </Button>
              ) : (
                <AsyncButton
                  type="submit"
                  status={action.status}
                  busyLabel={settingsWords.plan.submitting}
                  doneLabel={settingsWords.plan.submit}
                  disabled={!online}
                  className="col-span-3 h-12 gap-2 text-base font-bold"
                >
                  <SendIcon aria-hidden="true" />
                  {settingsWords.plan.submit}
                </AsyncButton>
              )}
            </div>
          </ResponsiveDialogFooter>
        </>
      )}
    </form>
  );
}

/** 1, 3 or 6 months; one the unused Starter days already cover is not offered. */
function MonthPick({
  bill,
  months,
  onMonths,
}: {
  bill: PlanMove;
  months: PlanMonths;
  onMonths: (months: PlanMonths) => void;
}) {
  if (bill.choices.length < 2) return null;
  return (
    <ToggleGroup
      aria-label={B.howLong}
      value={[String(months)]}
      onValueChange={(value) => {
        const next = PLAN_MONTH_CHOICES.find((n) => String(n) === value[0]);
        if (next) onMonths(next);
      }}
      spacing={2}
      className="flex w-full"
    >
      {bill.choices.map((c) => (
        <ToggleGroupItem
          key={c.months}
          value={String(c.months)}
          className={cn(CHOICE_CHIP, 'h-12 min-w-0 flex-1 font-bold')}
        >
          {settingsWords.plan.monthsOption(c.months)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Pro's price, less the Starter days already paid and not used, and the day it pays up to. */
function Bill({ plan, bill, months }: { plan: Plan; bill: PlanMove; months: PlanMonths }) {
  const choice = bill.choices.find((c) => c.months === months);
  if (!choice) return null;
  const price = planAmount(months, bill.priceMonthly, plan.sixMonthBonus);
  const bonus = price < bill.priceMonthly * months;
  return (
    <dl className="flex flex-col gap-3 rounded-2xl bg-muted/60 p-4 text-sm tabular-nums">
      <BillRow label={B.pro(months)} line={bonus ? B.freeMonth : null} value={formatPeso(price)} />
      {bill.credit > 0 ? (
        <BillRow
          good
          label={B.unused}
          line={B.left(bill.days)}
          value={`−${formatPeso(bill.credit)}`}
        />
      ) : null}
      {bill.freeDays > 0 ? (
        <BillRow good label={B.freeDays} line={B.freeDaysLine} value={B.plus(bill.freeDays)} />
      ) : null}
      <div className="flex items-end justify-between gap-3 border-t pt-3">
        <dt>
          <span className="block text-base font-bold">{B.today}</span>
          <span className="text-xs text-muted-foreground">
            {B.until(dayLabel(choice.coversUntil))}
          </span>
        </dt>
        <dd className="text-3xl leading-none font-extrabold">{formatPeso(choice.amount)}</dd>
      </div>
    </dl>
  );
}

function BillRow({
  label,
  line,
  value,
  good = false,
}: {
  label: string;
  line: string | null;
  value: string;
  good?: boolean;
}) {
  return (
    <div className={cn('flex justify-between gap-3', good && 'text-success-text')}>
      <dt>
        {label}
        {line ? <span className="block text-xs">{line}</span> : null}
      </dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

function Note({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary *:size-4.5"
      >
        {icon}
      </span>
      <span className="flex flex-col">
        <span className="font-bold">{title}</span>
        <span className="text-muted-foreground">{children}</span>
      </span>
    </li>
  );
}
