import * as React from 'react';
import { CameraIcon, HourglassIcon, ReceiptTextIcon, SendIcon, WalletIcon } from 'lucide-react';
import {
  billingWords,
  formatPeso,
  PLAN_PAY_METHODS,
  planTimeLeft,
  settingsWords,
  words,
  type Plan,
  type PlanPayMethod,
} from '@smartapp/core';
import { useNow } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { CHOICE_CHIP } from '@/app/choice-chips';
import { ImageUploadRow, type UploadedImage } from '@/app/image-upload-row';
import { usePro } from '@/app/pro/store';
import { Track } from '@/app/pro/track';
import { SendTo } from '../send-to.js';

const W = settingsWords.plan;
export const PRO_PRICE = 99_900;
const STARTER_PRICE = 39_900;
const MONTH_DAYS = 30;

export interface MoveBill {
  days: number;
  // Starter days not used yet, in centavos.
  back: number;
  today: number;
}

/** Pro's first month, less the Starter days already paid and not used. */
export function useMoveBill(plan: Plan): MoveBill {
  const [opened] = React.useState(() => new Date().toISOString());
  const now = useNow() ?? opened;
  const paid = plan.status === 'active' || plan.status === 'due';
  const days = paid ? (planTimeLeft(plan, now)?.days ?? 0) : 0;
  // Whole pesos, so the amount is easy to type in GCash.
  const back = Math.min(PRO_PRICE, Math.floor((days * STARTER_PRICE) / MONTH_DAYS / 100) * 100);
  return { days, back, today: PRO_PRICE - back };
}

const STEPS = [
  { icon: ReceiptTextIcon, label: 'What you pay' },
  { icon: WalletIcon, label: 'Send it' },
  { icon: CameraIcon, label: 'Show us' },
] as const;

/** Moving up in three short steps: the bill, sending it, the photo. Starter keeps working while we check. */
export function MoveToPro({
  plan,
  open,
  onOpenChange,
}: {
  plan: Plan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const bill = useMoveBill(plan);
  const setMoving = usePro((s) => s.setMoving);
  const [step, setStep] = React.useState(0);
  const [method, setMethod] = React.useState<PlanPayMethod>('gcash');
  const [proof, setProof] = React.useState<UploadedImage | null>(null);
  const close = () => {
    onOpenChange(false);
    window.setTimeout(() => {
      setStep(0);
      setProof(null);
    }, 300);
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Move to Pro"
      scroll
    >
      <div className="flex flex-col gap-5">
        <Track steps={STEPS} at={step} />
        {step === 0 ? (
          <>
            <dl className="flex flex-col gap-3 rounded-2xl bg-muted/60 p-4 text-sm tabular-nums">
              <div className="flex justify-between gap-3">
                <dt>Pro, 1 month</dt>
                <dd className="font-bold">{formatPeso(PRO_PRICE)}</dd>
              </div>
              {bill.back > 0 ? (
                <div className="flex justify-between gap-3 text-success-text">
                  <dt>
                    Starter days you did not use
                    <span className="block text-xs">
                      {bill.days} {bill.days === 1 ? 'day' : 'days'} left
                    </span>
                  </dt>
                  <dd className="font-bold">−{formatPeso(bill.back)}</dd>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between gap-3 border-t pt-3">
                <dt className="text-base font-bold">Today</dt>
                <dd className="text-3xl font-extrabold">{formatPeso(bill.today)}</dd>
              </div>
            </dl>
            <ul className="flex flex-col gap-3 text-sm">
              <Note icon={<HourglassIcon />} title="Starter keeps working while we check">
                Pro opens by itself, usually the same day.
              </Note>
              <Note icon={<ReceiptTextIcon />} title="Nothing moves and nothing is lost">
                Your menu, orders and members stay where they are.
              </Note>
            </ul>
            <ResponsiveDialogFooter>
              <Button
                className="h-12 w-full gap-2 text-base font-bold tabular-nums"
                onClick={() => setStep(1)}
              >
                <WalletIcon aria-hidden="true" />
                Pay {formatPeso(bill.today)}
              </Button>
              <p className="pt-2 text-center text-xs text-muted-foreground">
                Then {formatPeso(PRO_PRICE)} a month. Go back to Starter anytime.
              </p>
            </ResponsiveDialogFooter>
          </>
        ) : step === 1 ? (
          <>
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
            <SendTo plan={plan} method={method} amount={formatPeso(bill.today)} />
            <ResponsiveDialogFooter>
              <div className="grid grid-cols-5 gap-2">
                <Button
                  variant="outline"
                  className="col-span-2 h-12 text-base font-bold"
                  onClick={() => setStep(0)}
                >
                  Back
                </Button>
                <Button className="col-span-3 h-12 text-base font-bold" onClick={() => setStep(2)}>
                  I sent it
                </Button>
              </div>
            </ResponsiveDialogFooter>
          </>
        ) : (
          <>
            <ImageUploadRow
              id="pro-proof"
              kind="plan_proof"
              maxSide={1600}
              label={billingWords.photo}
              pickLabel={W.addProof}
              src={proof?.preview ?? null}
              onUploaded={setProof}
              onRemove={() => setProof(null)}
              cover
            />
            <p className="text-sm text-muted-foreground">
              A photo of the receipt is enough. In this preview you can send without one.
            </p>
            <ResponsiveDialogFooter>
              <div className="grid grid-cols-5 gap-2">
                <Button
                  variant="outline"
                  className="col-span-2 h-12 text-base font-bold"
                  onClick={() => setStep(1)}
                >
                  Back
                </Button>
                <Button
                  className="col-span-3 h-12 gap-2 text-base font-bold"
                  onClick={() => {
                    setMoving('up');
                    notify({ title: 'Sent. We check it soon', tone: 'success' });
                    close();
                  }}
                >
                  <SendIcon aria-hidden="true" />
                  Send
                </Button>
              </div>
            </ResponsiveDialogFooter>
          </>
        )}
      </div>
    </ResponsiveDialog>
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
