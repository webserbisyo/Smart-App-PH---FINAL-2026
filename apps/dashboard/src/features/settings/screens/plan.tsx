import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  GiftIcon,
  HardDriveIcon,
  HourglassIcon,
  MessageCircleIcon,
  WalletIcon,
  XCircleIcon,
} from 'lucide-react';
import {
  PLAN_MONTH_CHOICES,
  PLAN_PAY_METHODS,
  billingWords,
  errorWords,
  formatManila,
  formatPeso,
  formatStorage,
  payQrWords,
  planAmount,
  planCoversUntil,
  planLastRejected,
  settingsWords,
  supportWords,
  words,
  type Plan,
  type PlanMonths,
  type PlanPayMethod,
  type PlanPaymentStatus,
  type PlanStatus,
} from '@smartapp/core';
import { PLANS_PATH, planWords } from '@smartapp/core/plan-words.js';
import {
  errorCodeOf,
  useMarkPlanChatSeen,
  usePlan,
  useSendPlanNote,
  useSendPlanPhoto,
  useStorage,
  useSubmitPlanPayment,
} from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { Drawer, DrawerContent, DrawerTitle } from '@smartapp/ui/components/drawer';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Separator } from '@smartapp/ui/components/separator';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { PayMethodIcon } from '@smartapp/ui/compositions/pay-method-icon';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { saveQr } from '@smartapp/ui/lib/save-qr';
import { cn } from 'cn';
import { billingPreview } from '@/app/billing-preview';
import {
  BillingChat,
  BillingComposer,
  rememberBillingPhoto,
  type OutboxLine,
  type SendPhotoInput,
} from '@/app/billing-thread';
import { env } from '@/app/env';
import { ImageUploadRow, type UploadedImage } from '@/app/image-upload-row';
import { Notice, type NoticeTone } from '@/app/notice';
import { orderPhotoSrc } from '@/app/orders/order-photo';
import { PageError } from '@/app/page-state';
import { useSupport } from '@/app/support';
import { SupportLockedNotice } from '@/app/support-locked';
import { useOnlineStatus } from '@/app/use-online-status';
import { SettingsCard, SettingsPage, SettingsSkeleton } from '../settings-ui.js';
import { dayLabel } from '../status.js';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';

const W = settingsWords.plan;
// A receipt screenshot is kept readable (T65).
const PROOF_SIDE = 1600;

const STATE_LOOK: Record<PlanStatus, { icon: React.ReactNode; className: string }> = {
  trial: { icon: <GiftIcon />, className: 'bg-info-soft text-info-text' },
  active: { icon: <CircleCheckIcon />, className: 'bg-success-soft text-success-text' },
  due: { icon: <ClockIcon />, className: 'bg-warning-soft text-warning-text' },
  overdue: { icon: <CircleAlertIcon />, className: 'bg-destructive/10 text-destructive-text' },
  paused: { icon: <CirclePauseIcon />, className: 'bg-destructive/10 text-destructive-text' },
};

const CHECKING_LOOK = {
  icon: <HourglassIcon />,
  className: 'bg-warning-soft text-warning-text',
};

const PAYMENT_LOOK: Record<PlanPaymentStatus, { icon: React.ReactNode; className: string }> = {
  pending: { icon: <HourglassIcon />, className: 'bg-warning-soft text-warning-text' },
  approved: { icon: <CircleCheckIcon />, className: 'bg-success-soft text-success-text' },
  rejected: { icon: <XCircleIcon />, className: 'bg-destructive/10 text-destructive-text' },
  voided: { icon: <XCircleIcon />, className: 'bg-muted text-muted-foreground' },
};

export function PlanSettingsScreen() {
  const plan = usePlan();
  if (plan.isPending) return <SettingsSkeleton />;
  if (plan.isError || !plan.data)
    return (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(plan.error))}
        retryLabel={settingsWords.tryAgain}
        onRetry={() => void plan.refetch()}
      />
    );
  return <PlanView plan={plan.data} />;
}

/** The notice at the top: what the owner should know about paying, in one line. */
function planNotice(plan: Plan): { tone: NoticeTone; icon: React.ReactNode; text: string } | null {
  if (plan.pending)
    return {
      tone: 'info',
      icon: <HourglassIcon className="size-4" />,
      text: `${W.pendingLine(formatPeso(plan.pending.amount), plan.pending.reference)} ${
        plan.status === 'paused' ? W.pendingShopPaused : W.pendingShopOpen
      }`,
    };
  // T162 (audit M4): the newest payment was not approved; say why here, not only in Messages.
  const rejected = planLastRejected(plan);
  if (rejected?.rejectReason)
    return {
      tone: 'error',
      icon: <XCircleIcon className="size-4" />,
      text: W.rejectedNotice(
        formatPeso(rejected.amount),
        billingWords.reasons[rejected.rejectReason],
      ),
    };
  switch (plan.status) {
    case 'trial':
      return plan.trialEndsAt
        ? {
            tone: 'brand',
            icon: <GiftIcon className="size-4" />,
            text: W.trialNotice(formatManila(plan.trialEndsAt, 'date')),
          }
        : null;
    case 'due':
      return plan.paidUntil
        ? {
            tone: 'warning',
            icon: <ClockIcon className="size-4" />,
            text: W.dueNotice(dayLabel(plan.paidUntil)),
          }
        : null;
    case 'overdue':
      return {
        tone: 'error',
        icon: <CircleAlertIcon className="size-4" />,
        text: W.overdueNotice(plan.graceUntil ? dayLabel(plan.graceUntil) : ''),
      };
    case 'paused':
      return { tone: 'error', icon: <CirclePauseIcon className="size-4" />, text: W.pausedNotice };
    case 'active':
      return null;
  }
}

/** The dates that matter for this state, as label and value pairs. */
function planDates(plan: Plan): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (plan.status === 'trial' && plan.trialEndsAt)
    out.push({ label: W.trialUntil, value: formatManila(plan.trialEndsAt, 'date') });
  if (plan.status === 'active' && plan.paidUntil)
    out.push({ label: W.paidUntil, value: dayLabel(plan.paidUntil) });
  if (plan.status === 'due' && plan.paidUntil)
    out.push({ label: W.dueOn, value: dayLabel(plan.paidUntil) });
  if (plan.status === 'overdue' || plan.status === 'paused') {
    if (plan.paidUntil) out.push({ label: W.paidUntil, value: dayLabel(plan.paidUntil) });
    if (plan.status === 'overdue' && plan.graceUntil)
      out.push({ label: W.graceUntil, value: dayLabel(plan.graceUntil) });
  }
  return out;
}

function PlanView({ plan }: { plan: Plan }) {
  const storage = useStorage();
  const online = useOnlineStatus();
  const [payOpen, setPayOpen] = React.useState(false);
  const helping = useSupport() !== null;
  // T162 (audit S1): while we check a payment the chip says Checking, not Unpaid or Paused.
  const look = plan.pending ? CHECKING_LOOK : STATE_LOOK[plan.status];
  const notice = planNotice(plan);
  const urgent = plan.status !== 'active';
  const tier = W.tier[plan.name];
  const included = W.included[plan.name];

  return (
    <SettingsPage id="plan">
      {notice ? (
        <Notice tone={notice.tone} icon={notice.icon}>
          {notice.text}
        </Notice>
      ) : null}

      <SettingsCard
        title={W.yourPlan}
        action={
          <Badge className={cn('gap-1 [&_svg]:size-3.5', look.className)}>
            {look.icon}
            {plan.pending ? W.checking : W.state[plan.status]}
          </Badge>
        }
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-2xl font-bold tracking-tight text-foreground">
              {W.tier[plan.name]}
            </span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {W.perMonth(formatPeso(plan.priceMonthly))}
            </span>
          </div>
          {plan.pending ? null : (
            <Button
              className="h-11 font-semibold md:h-9"
              variant={urgent ? 'default' : 'outline'}
              disabled={!online || helping}
              onClick={() => setPayOpen(true)}
            >
              <WalletIcon />
              {urgent ? W.pay : W.payAhead}
            </Button>
          )}
        </div>
        <SupportLockedNotice />
        <dl className="grid gap-3 sm:grid-cols-2">
          {planDates(plan).map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-3 py-2">
              <dt className="text-xs text-muted-foreground">{row.label}</dt>
              <dd className="text-sm font-semibold text-foreground tabular-nums">{row.value}</dd>
            </div>
          ))}
          <div className="flex flex-col gap-0.5 rounded-lg bg-muted/60 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{W.storage}</dt>
            <dd className="text-sm font-semibold text-foreground tabular-nums">
              <Link
                to="/settings/storage"
                className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
              >
                <HardDriveIcon className="size-3.5 text-muted-foreground" aria-hidden />
                {W.storageValue(
                  storage.data ? formatStorage(storage.data.usedBytes) : '…',
                  formatStorage(plan.storageLimitBytes),
                )}
              </Link>
            </dd>
          </div>
        </dl>
      </SettingsCard>

      <SettingsCard title={billingWords.title}>
        <p className="text-sm text-muted-foreground">{billingWords.ownerHint}</p>
        <PlanMessages plan={plan} helping={helping} />
      </SettingsCard>

      {included.length > 0 ? (
        <SettingsCard title={W.includedCard(tier)}>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {included.map((line) => (
              <li key={line} className="flex items-start gap-2 text-sm text-foreground">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text">
                  <CheckIcon className="size-3.5" aria-hidden />
                </span>
                {line}
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            className="h-11 self-start"
            nativeButton={false}
            render={
              <a
                href={`${env.VITE_STOREFRONT_URL}${PLANS_PATH}`}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            {planWords.seeEverything}
            <ExternalLinkIcon />
          </Button>
        </SettingsCard>
      ) : null}

      <SettingsCard title={W.historyCard}>
        {plan.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{W.noHistory}</p>
        ) : (
          <ul className="flex flex-col">
            {plan.history.map((p, index) => {
              const status = PAYMENT_LOOK[p.status];
              return (
                <li key={p.id} className="flex flex-col">
                  {index > 0 ? <Separator className="my-3" /> : null}
                  <div className="flex items-start gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {W.historyRow(tier, p.months)}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatManila(p.submittedAt, 'date')} · {words.shop.paymentMethod[p.method]}
                        {p.reference ? ` · ${p.reference}` : ''}
                      </span>
                      {p.status === 'approved' ? (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {W.covers(dayLabel(p.coversUntil))}
                        </span>
                      ) : null}
                      {p.receiptNo ? (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {W.receipt(p.receiptNo)}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {formatPeso(p.amount)}
                      </span>
                      <Badge className={cn('gap-1 [&_svg]:size-3', status.className)}>
                        {status.icon}
                        {W.paymentStatus[p.status]}
                      </Badge>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SettingsCard>

      <ResponsiveDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        title={W.payTitle(formatPeso(plan.priceMonthly), tier)}
        scroll
      >
        {payOpen ? <PayForm plan={plan} onClose={() => setPayOpen(false)} /> : null}
      </ResponsiveDialog>
    </SettingsPage>
  );
}

/**
 * The Billing chat on the Plan page (T107): in the card with its own scroll on a tablet or computer; on a
 * phone the card shows the newest line and opens the chat full screen, because a scroll box inside a
 * scrolling page traps the thumb and the keyboard covers the box.
 */
function PlanMessages({ plan, helping }: { plan: Plan; helping: boolean }) {
  const phone = useFormFactor() === 'phone';
  const [open, setOpen] = React.useState(false);
  const [outbox, setOutbox] = React.useState<OutboxLine[]>([]);
  const sendNote = useSendPlanNote();
  const sendPhoto = useSendPlanPhoto();
  const markSeen = useMarkPlanChatSeen();
  const refetch = usePlan().refetch;
  const seenAsked = React.useRef(false);
  const unread = plan.thread.filter(
    (m) => m.from !== 'owner' && m.from !== 'system' && m.seenAt === null,
  ).length;
  const newest = plan.thread[plan.thread.length - 1];

  // Ask again shortly after a send, so "Sent" turns into "Seen".
  const waiting = plan.thread.some((m) => m.from === 'owner' && m.seenAt === null);
  React.useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void refetch(), 9_000);
    return () => clearTimeout(timer);
  }, [waiting, plan.thread, refetch]);

  // One line on its way: shown at once, gone when the server has it, kept with Try again if it fails.
  const track = (
    line: Omit<OutboxLine, 'state' | 'retry' | 'id' | 'at'>,
    run: () => Promise<unknown>,
  ) => {
    const lineId = `out-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const attempt = async (): Promise<void> => {
      setOutbox((list) => list.map((o) => (o.id === lineId ? { ...o, state: 'sending' } : o)));
      try {
        await run();
        setOutbox((list) => list.filter((o) => o.id !== lineId));
      } catch (err) {
        setOutbox((list) => list.map((o) => (o.id === lineId ? { ...o, state: 'failed' } : o)));
        throw err;
      }
    };
    setOutbox((list) => [
      ...list,
      {
        ...line,
        id: lineId,
        at: new Date().toISOString(),
        state: 'sending',
        retry: () => void attempt().catch(() => undefined),
      },
    ]);
    return attempt();
  };

  const composer = (
    <BillingComposer
      lockedLine={helping ? supportWords.locked : undefined}
      onSend={(text) => track({ kind: 'note', text }, () => sendNote.mutateAsync({ text }))}
      onSendPhoto={({ photoPath, reference, preview }: SendPhotoInput) => {
        rememberBillingPhoto(photoPath, preview);
        return track({ kind: 'photo', preview, reference }, () =>
          sendPhoto.mutateAsync({ photoPath, reference }),
        );
      }}
    />
  );
  const onSeen = () => {
    if (seenAsked.current || helping) return;
    seenAsked.current = true;
    markSeen.mutate(undefined, { onSettled: () => (seenAsked.current = false) });
  };
  const chat = (className: string) => (
    <BillingChat
      thread={plan.thread}
      payments={plan.history}
      viewer="owner"
      ownerName={billingWords.you}
      outbox={outbox}
      composer={composer}
      onSeen={onSeen}
      className={className}
    />
  );

  if (!phone) return chat('h-160 max-h-vh-80');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-16 w-full items-center gap-3 rounded-xl border bg-muted/40 p-3 text-left hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <img
          src="/brand/smartappph-mark-gradient.webp"
          alt=""
          className="size-10 shrink-0 rounded-full bg-card object-contain p-1.5"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground">{billingWords.smartApp}</span>
            {newest ? (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {formatManila(newest.at, 'date')}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'line-clamp-2 text-sm',
              unread > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}
          >
            {billingPreview(newest, plan.history)}
          </span>
        </span>
        {unread > 0 ? (
          <Badge className="shrink-0 bg-primary text-primary-foreground tabular-nums">
            {billingWords.newCount(unread)}
          </Badge>
        ) : null}
      </button>
      <Button type="button" className="h-11 w-full font-semibold" onClick={() => setOpen(true)}>
        <MessageCircleIcon />
        {billingWords.openChat}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent
          className="pt-safe pb-safe"
          style={cssVars({ '--drawer-height': '100dvh', '--drawer-content-max-height': '100dvh' })}
        >
          <RootMark mark="sheet" />
          <div className="flex shrink-0 items-center gap-3 border-b px-2 py-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={billingWords.closeChat}
              onClick={() => setOpen(false)}
            >
              <ChevronDownIcon />
            </Button>
            <img
              src="/brand/smartappph-mark-gradient.webp"
              alt=""
              className="size-8 rounded-full bg-card object-contain p-1"
            />
            <DrawerTitle className="text-base font-semibold">{billingWords.smartApp}</DrawerTitle>
          </div>
          {open ? chat('min-h-0 flex-1 px-3 pb-3') : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}

/** Pay for Pro: how many months, GCash or Maya, the number to send to, the reference and the screenshot. */
function PayForm({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const submit = useSubmitPlanPayment();
  const action = useAsyncAction();
  const online = useOnlineStatus();
  const [months, setMonths] = React.useState<PlanMonths>(1);
  const [method, setMethod] = React.useState<PlanPayMethod>('gcash');
  const [reference, setReference] = React.useState('');
  const [proof, setProof] = React.useState<UploadedImage | null>(null);
  const [tried, setTried] = React.useState(false);

  // Pay 6 months, get 1 free (T92), when the founder has it on.
  const priceOf = (n: number) => planAmount(n, plan.priceMonthly, plan.sixMonthBonus);
  const amount = formatPeso(priceOf(months));
  const methodName = words.shop.paymentMethod[method];
  const number = method === 'gcash' ? plan.payTo.gcash : plan.payTo.maya;
  // T156: the founder's QR for this wallet, when one is set in Super Admin › Setup.
  const qrSrc = orderPhotoSrc(method === 'gcash' ? plan.payTo.gcashQr : plan.payTo.mayaQr, 640);
  // Needed again since T134 (audit S12): the founder checks it, and the same number is refused twice.
  const typed = reference.trim();
  const refProblem = typed.length >= 6 ? undefined : W.referenceBad;
  const proofProblem = proof ? undefined : W.proofRequired;
  const covers = planCoversUntil(plan.paidUntil, months, new Date(), plan.trialEndsAt);

  const onSubmit = async () => {
    setTried(true);
    if (refProblem || proofProblem || !proof) return;
    try {
      await action.run(() =>
        submit.mutateAsync({ months, method, reference: reference.trim(), proofPath: proof.ref }),
      );
      notify({ title: W.submitted, tone: 'success' });
      onClose();
    } catch (err) {
      const code = errorCodeOf(err);
      // T162 (audit S2): a second Send while one still waits is not "already checked".
      notify({
        title: code === 'payment_not_pending' ? W.alreadyWaiting : errorWords(code),
        tone: 'error',
      });
    }
  };

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      <Field>
        <FieldLabel id="pay-months-label">{W.months}</FieldLabel>
        <ToggleGroup
          aria-labelledby="pay-months-label"
          value={[String(months)]}
          onValueChange={(value) => {
            const next = PLAN_MONTH_CHOICES.find((n) => String(n) === value[0]);
            if (next) setMonths(next);
          }}
          className="grid w-full grid-cols-3"
        >
          {PLAN_MONTH_CHOICES.map((n) => (
            <ToggleGroupItem key={n} value={String(n)} className="h-auto flex-col gap-0 py-2">
              <span className="text-sm font-semibold">{W.monthsOption(n)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatPeso(priceOf(n))}
              </span>
              {n === 6 && plan.sixMonthBonus ? (
                <span className="text-xs font-semibold text-success-text">
                  {billingWords.freeMonth}
                </span>
              ) : null}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>

      <Field>
        <FieldLabel id="pay-method-label">{W.method}</FieldLabel>
        <ToggleGroup
          aria-labelledby="pay-method-label"
          value={[method]}
          onValueChange={(value) => {
            const next = PLAN_PAY_METHODS.find((m) => m === value[0]);
            if (next) setMethod(next);
          }}
          className="grid w-full grid-cols-2"
        >
          {PLAN_PAY_METHODS.map((m) => (
            <ToggleGroupItem key={m} value={m} className="h-11 gap-2 md:h-9">
              {/* T156: the wallet's own mark, on white as the brands ask. */}
              <span className="flex h-6 w-11 items-center justify-center rounded-md bg-brand-chip ring-1 ring-brand-chip-edge">
                <PayMethodIcon method={m} className={m === 'maya' ? 'h-2.5 w-8' : 'size-4'} />
              </span>
              {words.shop.paymentMethod[m]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>

      <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <span className="text-sm text-muted-foreground">{W.sendTo(amount, methodName)}</span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            {number ? (
              <span className="text-xl font-bold tracking-wide text-foreground tabular-nums">
                {number}
              </span>
            ) : (
              <span className="text-sm font-medium text-foreground">{W.numberNotSet}</span>
            )}
            <span className="text-xs text-muted-foreground">{plan.payTo.accountName}</span>
          </div>
          {number ? (
            <CopyButton
              value={number.replace(/\s/g, '')}
              label={W.copyNumber}
              className="h-11 md:h-9"
            />
          ) : null}
        </div>
        {qrSrc ? <PlanPayQr key={qrSrc} src={qrSrc} methodName={methodName} /> : null}
      </div>

      <Field data-invalid={tried && refProblem ? true : undefined}>
        <FieldLabel htmlFor="pay-reference">{W.reference}</FieldLabel>
        <Input
          id="pay-reference"
          className="h-11 md:h-9"
          autoComplete="off"
          maxLength={40}
          value={reference}
          aria-invalid={tried && refProblem ? true : undefined}
          onChange={(e) => setReference(e.target.value)}
        />
        {tried && refProblem ? (
          <FieldError>{refProblem}</FieldError>
        ) : (
          <FieldDescription>{W.referenceHelp}</FieldDescription>
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <ImageUploadRow
          id="pay-proof"
          kind="plan_proof"
          maxSide={PROOF_SIDE}
          label={W.proof}
          src={proof?.preview ?? null}
          onUploaded={setProof}
          onRemove={() => setProof(null)}
        />
        {tried && proofProblem ? (
          <p role="alert" className="text-xs font-medium text-destructive-text">
            {proofProblem}
          </p>
        ) : null}
      </div>

      <p className="flex items-center gap-2 text-sm font-medium text-foreground">
        <CircleCheckIcon className="size-4 text-success-text" aria-hidden />
        {W.coversUntil(dayLabel(covers))}
      </p>

      <ResponsiveDialogFooter>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={onClose}>
            {W.cancel}
          </Button>
          <AsyncButton
            type="submit"
            status={action.status}
            busyLabel={W.submitting}
            doneLabel={W.submit}
            disabled={!online}
            className="h-11 font-semibold md:h-9"
          >
            {W.submit}
          </AsyncButton>
        </div>
      </ResponsiveDialogFooter>
    </form>
  );
}

/**
 * The founder's GCash or Maya QR on the owner's Pay form (T156): dark on white with its border, and
 * Save QR, so an owner on a phone saves it and picks Upload QR in the wallet app.
 */
function PlanPayQr({ src, methodName }: { src: string; methodName: string }) {
  const [failed, setFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  if (failed) return null;
  return (
    <div className="flex flex-col items-center gap-2 border-t border-primary/15 pt-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="rounded-xl bg-paper p-2 ring-1 ring-foreground/8">
        <img
          src={src}
          alt={payQrWords.alt(methodName)}
          className="size-40 object-contain"
          onError={() => setFailed(true)}
        />
      </div>
      <div className="flex flex-col items-center gap-2 text-center sm:items-start sm:text-left">
        <span className="text-xs text-muted-foreground">{W.qrSteps(methodName)}</span>
        <Button
          type="button"
          variant="outline"
          className="h-11 gap-1.5 md:h-9"
          disabled={saving}
          onClick={() => {
            setSaving(true);
            saveQr(src, payQrWords.fileName(`Smart App PH ${methodName}`))
              .then((result) => {
                if (result === 'saved') notify({ title: payQrWords.saved, tone: 'success' });
              })
              .catch(() => notify({ title: payQrWords.saveFailed, tone: 'error' }))
              .finally(() => setSaving(false));
          }}
        >
          <DownloadIcon aria-hidden="true" />
          {payQrWords.save}
        </Button>
      </div>
    </div>
  );
}
