import * as React from 'react';
import {
  BellIcon,
  CalendarPlusIcon,
  CircleCheckIcon,
  CircleAlertIcon,
  CirclePauseIcon,
  ClockIcon,
  CornerUpLeftIcon,
  GiftIcon,
  KeyRoundIcon,
  RocketIcon,
  RotateCcwIcon,
  Trash2Icon,
  WalletIcon,
  WrenchIcon,
  XCircleIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  billingWords,
  formatManila,
  formatPeso,
  words,
  type AdminShopDetail,
} from '@smartapp/core';
import {
  newRequestKey,
  useReopenShop,
  useSendOwnerCode,
  useSendPlanReminder,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { useNow } from '@/app/orders/use-now';
import { useOnlineStatus } from '@/app/use-online-status';
import { failed } from './failed.js';
import { SetupChecks, stepsOf } from './go-live.js';
import { planEndOf, yearDay } from './look.js';
import type { Ask } from './shop-dialogs.js';
import type { PanelTab } from './search.js';

const A = adminWords;
const P = A.panel;
const N = adminDeskWords.panel.next;
const BUTTON = 'h-11 gap-1.5 md:h-9';

type Tone = 'todo' | 'warn' | 'late' | 'good' | 'quiet';
const TONES: Record<Tone, { box: string; icon: string }> = {
  todo: { box: 'border-primary/30 bg-primary-soft', icon: 'bg-primary text-primary-foreground' },
  warn: { box: 'border-warning/40 bg-warning-soft', icon: 'bg-warning text-warning-foreground' },
  late: {
    box: 'border-destructive/30 bg-destructive/10',
    icon: 'bg-destructive text-destructive-foreground',
  },
  good: { box: 'border-border bg-card', icon: 'bg-success-soft text-success-text' },
  quiet: { box: 'border-border bg-card', icon: 'bg-muted text-muted-foreground' },
};

/**
 * What this shop needs from the founder, first in its panel (T253): one sentence, one line why, and the
 * button that does it. Everything else about the shop comes under it.
 */
export function NextStep({
  shop,
  onAsk,
  onTab,
}: {
  shop: AdminShopDetail;
  onAsk: (ask: Ask) => void;
  onTab: (tab: PanelTab) => void;
}) {
  const now = useNow(60_000).getTime();
  const online = useOnlineStatus();
  const end = planEndOf(shop, now);
  const undone = stepsOf(shop).filter((s) => !s.done).length;

  const record = (
    <Button key="record" className={BUTTON} onClick={() => onAsk('record')}>
      <WalletIcon aria-hidden="true" />
      {P.recordPayment}
    </Button>
  );
  const extra = (
    <Button key="extra" variant="outline" className={BUTTON} onClick={() => onAsk('extra')}>
      <CalendarPlusIcon aria-hidden="true" />
      {P.extraDays}
    </Button>
  );
  const approve = (strong: boolean) => (
    <Button
      key="approve"
      variant={strong ? 'default' : 'outline'}
      className={BUTTON}
      disabled={!online}
      onClick={() => onAsk('approve')}
    >
      <RocketIcon aria-hidden="true" />
      {undone === 0 ? P.approve : P.approveEarly}
    </Button>
  );

  let view: {
    tone: Tone;
    icon: React.ReactNode;
    title: string;
    line: string;
    buttons: React.ReactNode[];
    checks?: boolean;
  };
  if (shop.pending) {
    view = {
      tone: 'todo',
      icon: <WalletIcon />,
      title: N.payment(formatPeso(shop.pending.amount)),
      line: N.paymentLine(shop.pending.months, words.shop.paymentMethod[shop.pending.method]),
      buttons: [
        <Button key="check" className={BUTTON} onClick={() => onTab('billing')}>
          <WalletIcon aria-hidden="true" />
          {N.paymentDo}
        </Button>,
      ],
    };
  } else if (shop.stage === 'closed') {
    view = {
      tone: 'quiet',
      icon: <XCircleIcon />,
      title: N.closed,
      line: N.closedLine,
      buttons: [
        <ReopenButton key="reopen" shop={shop} />,
        ...(shop.hasDemoData
          ? []
          : [
              <Button
                key="delete"
                variant="outline"
                className={cn(BUTTON, 'text-destructive-text')}
                onClick={() => onAsk('delete')}
              >
                <Trash2Icon aria-hidden="true" />
                {P.deleteForever}
              </Button>,
            ]),
      ],
    };
  } else if (shop.stage === 'asked') {
    view = {
      tone: 'todo',
      icon: <RocketIcon />,
      title: N.asked,
      line: undone === 0 ? N.askedLine : N.askedEarly(undone),
      checks: true,
      buttons: [
        approve(true),
        <Button key="not" variant="outline" className={BUTTON} onClick={() => onAsk('not_yet')}>
          <CornerUpLeftIcon aria-hidden="true" />
          {P.notYet}
        </Button>,
      ],
    };
  } else if (shop.stage === 'setting_up') {
    view = {
      tone: undone === 0 ? 'todo' : 'quiet',
      icon: <WrenchIcon />,
      title: undone === 0 ? N.ready : N.settingUp,
      line: undone === 0 ? N.readyLine : N.settingUpLine(undone),
      checks: undone > 0,
      buttons: [approve(undone === 0), <CodeButton key="code" shop={shop} />],
    };
  } else if (shop.closesOn) {
    view = {
      tone: 'warn',
      icon: <XCircleIcon />,
      title: N.closing(yearDay(shop.closesOn)),
      line: N.closingLine,
      buttons: [<ReopenButton key="reopen" shop={shop} />],
    };
  } else if (shop.planStatus === 'paused') {
    view = {
      tone: 'late',
      icon: <CirclePauseIcon />,
      title: N.paused,
      line: N.pausedLine,
      buttons: [record, extra],
    };
  } else if (shop.planStatus === 'overdue') {
    view = {
      tone: 'late',
      icon: <CircleAlertIcon />,
      title: N.overdue(Math.max(1, -(end?.left ?? -1))),
      line: N.overdueLine(shop.graceUntil ? yearDay(shop.graceUntil) : ''),
      buttons: [<RemindButton key="remind" shop={shop} />, record],
    };
  } else if (end && (shop.planStatus === 'due' || (end.trial && end.left <= 3))) {
    view = {
      tone: 'warn',
      icon: end.trial ? <GiftIcon /> : <ClockIcon />,
      title: end.trial ? N.trial(end.left) : N.due(end.left),
      line: end.trial ? N.trialLine(yearDay(end.day)) : N.dueLine(yearDay(end.day)),
      buttons: [<RemindButton key="remind" shop={shop} strong />, record],
    };
  } else {
    view = {
      tone: 'good',
      icon: end?.trial ? <GiftIcon /> : <CircleCheckIcon />,
      title: end?.trial ? N.trial(end.left) : N.good,
      line: end
        ? end.trial
          ? N.trialLine(yearDay(end.day))
          : N.goodLine(yearDay(end.day))
        : P.notLive,
      buttons: [],
    };
  }

  const look = TONES[view.tone];
  return (
    <section
      aria-label={N.title}
      className={cn('flex flex-col gap-3 rounded-2xl border p-3.5', look.box)}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
            look.icon,
          )}
        >
          {view.icon}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="leading-snug font-bold">{view.title}</h3>
          <p className="text-sm text-muted-foreground">{view.line}</p>
        </div>
      </div>
      {view.checks ? <SetupChecks shop={shop} /> : null}
      {view.buttons.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">{view.buttons}</div>
      ) : null}
      {shop.remindedAt && shop.stage === 'live' && view.tone !== 'good' ? (
        <p className="text-xs text-muted-foreground">
          {P.remindedOn(formatManila(shop.remindedAt, 'long'))}
        </p>
      ) : null}
    </section>
  );
}

export function RemindButton({ shop, strong = false }: { shop: { id: string }; strong?: boolean }) {
  const online = useOnlineStatus();
  const remind = useSendPlanReminder();
  const action = useAsyncAction();
  return (
    <AsyncButton
      variant={strong ? 'default' : 'outline'}
      status={action.status}
      busyLabel={billingWords.sending}
      doneLabel={billingWords.sent}
      disabled={!online}
      className={BUTTON}
      onClick={() =>
        void action
          .run(async () => {
            await remind.mutateAsync({ shopId: shop.id });
            notify({ title: P.reminded, tone: 'success' });
          })
          .catch(failed)
      }
    >
      <BellIcon aria-hidden="true" />
      {P.remind}
    </AsyncButton>
  );
}

export function CodeButton({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const code = useSendOwnerCode();
  const action = useAsyncAction();
  return (
    <AsyncButton
      variant="outline"
      status={action.status}
      busyLabel={billingWords.sending}
      doneLabel={P.codeSent}
      disabled={!online}
      className={BUTTON}
      onClick={() =>
        void action
          .run(async () => {
            await code.mutateAsync({ shopId: shop.id });
            notify({ title: P.codeSentLine(shop.ownerEmail), tone: 'success' });
          })
          .catch(failed)
      }
    >
      <KeyRoundIcon aria-hidden="true" />
      {adminDeskWords.panel.sendCode}
    </AsyncButton>
  );
}

/** Opens a closed shop again, or calls off a planned close (T134, audit S4). */
function ReopenButton({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const reopen = useReopenShop();
  const [requestKey, setRequestKey] = React.useState(newRequestKey);
  const closed = shop.stage === 'closed';
  return (
    <Button
      variant="outline"
      className={BUTTON}
      disabled={!online || reopen.isPending}
      onClick={() =>
        void reopen
          .mutateAsync({ shopId: shop.id, requestKey })
          .then(() => {
            setRequestKey(newRequestKey());
            notify({ title: closed ? P.reopened : P.closingCancelled, tone: 'success' });
          })
          .catch(failed)
      }
    >
      <RotateCcwIcon aria-hidden="true" />
      {closed ? P.reopen : P.cancelClosing}
    </Button>
  );
}
