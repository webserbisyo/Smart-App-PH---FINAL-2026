import * as React from 'react';
import {
  ArrowRightIcon,
  BanIcon,
  CheckIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminPlanWords,
  adminWords,
  billingWords,
  formatManila,
  formatPeso,
  metaDaysLeft,
  PLAN_REJECT_REASONS,
  type AdminShopDetail,
  type PlanPayment,
  type PlanRejectReason,
} from '@smartapp/core';
import { newRequestKey, useReviewPlanPayment, useUndoPlanApproval } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodBadge } from '@smartapp/ui/compositions/pay-method-icon';
import { cn } from 'cn';
import { PageEmpty } from '@/app/page-state';
import { useNow } from '@/app/orders/use-now';
import { PesoInput } from '@/app/peso-input';
import { useOnlineStatus } from '@/app/use-online-status';
import { VoidPaymentDialog } from './dialogs.js';
import { failed } from './failed.js';
import { paidForText, PaymentBadge, yearDay } from './look.js';

const A = adminWords;
const P = A.panel;
const B = billingWords;
const T = adminPlanWords;
const D = adminDeskWords;

/**
 * The 10 minutes after an approval (T118 Q4): its Purchase, its email and the new paid-until can still be
 * taken back, before Meta or the owner hears anything.
 */
export function UndoBar({
  shop,
  paymentId,
  until,
}: {
  shop: AdminShopDetail;
  paymentId: string;
  until: string;
}) {
  const online = useOnlineStatus();
  const undo = useUndoPlanApproval();
  const action = useAsyncAction();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <p className="flex-1 text-sm text-foreground">{P.undoLine(formatManila(until, 'time'))}</p>
      <AsyncButton
        variant="outline"
        status={action.status}
        busyLabel={P.undoing}
        doneLabel={P.undo}
        disabled={!online}

        onClick={() =>
          void action
            .run(async () => {
              await undo.mutateAsync({ shopId: shop.id, paymentId });
              notify({ title: P.undone, tone: 'success' });
            })
            .catch(failed)
        }
      >
        <RotateCcwIcon aria-hidden="true" />
        {P.undo}
      </AsyncButton>
    </div>
  );
}

/** The next payment waiting, one tap away once this one is checked (Payments A, T132). */
export function CheckNext({ next }: { next: { shopName: string; onOpen: () => void } }) {
  return (
    <Button className="h-12 w-full gap-2 text-base font-semibold md:h-11" onClick={next.onOpen}>
      {A.payments.checkNext(next.shopName)}
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  );
}

/**
 * Every payment of the shop, newest first (T134, audit S5 and S16; T253). Each one says how long it paid for
 * and the exact days with their year. An approved payment can be voided once its 10-minute Undo has passed.
 */
export function PaymentList({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const now = useNow().getTime();
  const [voiding, setVoiding] = React.useState<PlanPayment | null>(null);
  const undoing =
    shop.undo && new Date(shop.undo.until).getTime() > now ? shop.undo.paymentId : null;
  if (shop.payments.length === 0)
    return (
      <PageEmpty
        icon={<ReceiptTextIcon className="size-8 text-muted-foreground" />}
        title={P.noPayments}
        className="py-10"
      />
    );
  return (
    <>
      <ul className="flex flex-col gap-2" aria-label={P.paymentsTitle}>
        {shop.payments.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
            <div className="flex items-start gap-3">
              <PayMethodBadge method={p.method} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold tabular-nums">{formatPeso(p.amount)}</span>
                <span className="text-sm text-muted-foreground">{paidForText(p)}</span>
              </div>
              <PaymentBadge status={p.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm tabular-nums">
              {p.status === 'approved' ? (
                <Fact
                  label={D.payments.columns.covers}
                  value={
                    p.coversFrom
                      ? D.panel.covers(yearDay(p.coversFrom), yearDay(p.coversUntil))
                      : D.payments.coversTo(yearDay(p.coversUntil))
                  }
                  wide
                />
              ) : null}
              <Fact label={D.payments.columns.sent} value={formatManila(p.submittedAt, 'long')} />
              <Fact label={A.payments.columns.reference} value={p.reference ?? D.payments.noRef} />
              {p.receiptNo ? <Fact label={D.panel.receipt} value={p.receiptNo} /> : null}
              {p.credit > 0 ? <Fact label={P.plan} value={T.credit(formatPeso(p.credit))} /> : null}
            </dl>
            {p.voidReason ? (
              <p className="text-xs text-muted-foreground">{B.voided(p.voidReason)}</p>
            ) : null}
            {p.status === 'approved' && p.id !== undoing ? (
              <Button
                variant="ghost"
                size="sm"
                className="-mb-1 h-11 self-end text-destructive-text md:h-8"
                disabled={!online}
                onClick={() => setVoiding(p)}
              >
                <BanIcon aria-hidden="true" />
                {P.voidPayment}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <VoidPaymentDialog
        shop={shop}
        payment={voiding}
        onOpenChange={(o) => {
          if (!o) setVoiding(null);
        }}
      />
    </>
  );
}

function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-col', wide && 'col-span-2')}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}

/**
 * Checking a plan payment (T88), pinned under the Billing chat: the reminder to check the money in GCash or
 * Maya first, Approve the amount, or Not approved with a picked reason. A different amount needs a reason.
 */
export function ReviewBar({ shop, payment }: { shop: AdminShopDetail; payment: PlanPayment }) {
  const online = useOnlineStatus();
  const review = useReviewPlanPayment();
  const approve = useAsyncAction();
  const [requestKey] = React.useState(newRequestKey);
  const [mode, setMode] = React.useState<'ask' | 'reject' | 'amount'>('ask');
  const [amount, setAmount] = React.useState<number>(payment.amount);
  const [why, setWhy] = React.useState('');
  const [tried, setTried] = React.useState(false);
  const shown = formatPeso(mode === 'amount' ? amount : payment.amount);
  const metaDays = metaDaysLeft(payment.submittedAt, useNow());

  const doApprove = () =>
    void approve
      .run(async () => {
        const different = mode === 'amount' && amount !== payment.amount;
        if (different && why.trim().length < 2) {
          setTried(true);
          throw new Error('reason');
        }
        await review.mutateAsync({
          requestKey,
          shopId: shop.id,
          paymentId: payment.id,
          verdict: 'approve',
          amount: different ? amount : null,
          amountReason: different ? why.trim() : null,
        });
        notify({ title: B.approvedToast(shop.name), tone: 'success' });
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === 'reason') return;
        failed(err);
      });

  const doReject = (reason: PlanRejectReason) =>
    void review
      .mutateAsync({
        requestKey,
        shopId: shop.id,
        paymentId: payment.id,
        verdict: 'reject',
        reason,
      })
      .then(() => {
        notify({ title: B.rejectedToast, tone: 'success' });
        setMode('ask');
      })
      .catch(failed);

  if (mode === 'reject') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">{B.pickReason}</p>
        <div className="grid grid-cols-2 gap-2">
          {PLAN_REJECT_REASONS.map((r) => (
            <Button
              key={r}
              variant="outline"
              className="h-auto min-h-11 text-wrap whitespace-normal md:min-h-9"
              disabled={!online || review.isPending}
              onClick={() => doReject(r)}
            >
              {B.reasonButtons[r]}
            </Button>
          ))}
        </div>
        <Button variant="ghost" onClick={() => setMode('ask')}>
          {B.back}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft px-2.5 py-2 text-xs text-warning-soft-foreground">
        <ShieldCheckIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {B.checkApp}
      </p>
      <p className="text-xs text-muted-foreground">
        {payment.tier !== 'starter' && shop.planTier === 'starter' ? `${T.approveMoves} ` : ''}
        {P.metaDays(metaDays)}
      </p>
      {mode === 'amount' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="review-amount">{B.amountLabel}</FieldLabel>
            <PesoInput id="review-amount" value={amount} onChange={setAmount} />
          </Field>
          <Field data-invalid={tried && why.trim().length < 2 ? true : undefined}>
            <FieldLabel htmlFor="review-why">{B.amountReason}</FieldLabel>
            <Input
              id="review-why"
              className="h-11 text-base md:h-9 md:text-sm"
              maxLength={120}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
            {tried && why.trim().length < 2 ? <FieldError>{B.amountReasonBad}</FieldError> : null}
          </Field>
        </div>
      ) : null}
      <div className="flex gap-2">
        <AsyncButton
          status={approve.status}
          busyLabel={B.approving}
          doneLabel={B.approve(shown)}
          disabled={!online || review.isPending}
          onClick={doApprove}
          className="h-12 flex-1 text-base font-semibold md:h-11"
        >
          <CheckIcon aria-hidden="true" />
          {B.approve(shown)}
        </AsyncButton>
        <Button
          variant="outline"
          className="h-12 md:h-11"
          disabled={!online || review.isPending}
          onClick={() => setMode('reject')}
        >
          {B.notApproved}
        </Button>
      </div>
      {mode === 'ask' ? (
        <Button
          variant="link"
          className="h-9 self-start px-0 text-xs"
          onClick={() => setMode('amount')}
        >
          {B.otherAmount}
        </Button>
      ) : null}
    </div>
  );
}
