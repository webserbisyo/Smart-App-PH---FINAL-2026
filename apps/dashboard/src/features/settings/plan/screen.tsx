import * as React from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from '@tanstack/react-router';
import {
  CheckIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  ImagesIcon,
  MessageCircleIcon,
  WifiOffIcon,
  XCircleIcon,
} from 'lucide-react';
import {
  billingWords,
  errorWords,
  formatPeso,
  formatStorage,
  planLastRejected,
  settingsWords,
  type Plan,
  type PlanMonths,
  PLAN_CATALOG,
} from '@smartapp/core';
import { PLANS_PATH, planWords } from '@smartapp/core/plan-words.js';
import { errorCodeOf, useNow, usePlan, useStorage } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { env } from '@/app/env';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { PRO_ON } from '@/app/pro/use-pro';
import { PageHead } from '@/app/shell/page-bar';
import { useSupport } from '@/app/support';
import { SupportLockedNotice } from '@/app/support-locked';
import { useMediaQuery } from '@/app/use-media-query';
import { useOnlineStatus } from '@/app/use-online-status';
import { SaveSlot } from '../save-slot.js';
import { SettingsSkeleton } from '../settings-ui.js';
import { PayAheadCard, PayDialog, PayPanel } from './pay.js';
import { PaymentsList } from './payments-list.js';
import { PlanCard } from './plan-card.js';
import { PlanChat } from './plan-chat.js';

const W = settingsWords.plan;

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
  return <PlanView plan={PRO_ON ? asPro(plan.data) : plan.data} />;
}

// PROTOTYPE: the sample shop pays for Starter, so on Pro its plan and newest payment show Pro's price.
function asPro(plan: Plan): Plan {
  const newest = plan.history.find((p) => p.status === 'approved');
  return {
    ...plan,
    name: 'pro',
    priceMonthly: PLAN_CATALOG.pro.priceMonthly,
    history: plan.history.map((p) =>
      p === newest ? { ...p, amount: PLAN_CATALOG.pro.priceMonthly } : p,
    ),
  };
}

/**
 * Settings › Plan (T203): how long the plan still lasts, paying ahead and every payment, with our chat beside
 * them. A plan that needs paying shows the three steps of a payment there instead, ready to fill in.
 */
function PlanView({ plan }: { plan: Plan }) {
  const [opened] = React.useState(() => new Date().toISOString());
  const now = useNow() ?? opened;
  const online = useOnlineStatus();
  const formFactor = useFormFactor();
  const phone = formFactor === 'phone';
  const laptop = formFactor === 'desktop';
  // On a wide laptop the chat or the payment stands beside the plan, each side with its own scroll.
  const wide = useMediaQuery('(min-width: 1280px)');
  const beside = laptop && wide;
  const slot = React.use(SaveSlot);
  const helping = useSupport() !== null;
  // Messages opens the page at our chat.
  const fromMessages = useLocation({ select: (location) => location.hash === 'chat' });

  const rejected = planLastRejected(plan);
  const urgent = rejected !== null || (plan.status !== 'active' && plan.status !== 'trial');
  const canPay = !plan.pending && !helping;
  const [months, setMonths] = React.useState<PlanMonths>(plan.sixMonthBonus ? 6 : 1);
  const [chosen, setChosen] = React.useState<'pay' | 'chat' | null>(fromMessages ? 'chat' : null);
  const [payOpen, setPayOpen] = React.useState(false);
  const paying = canPay && (chosen ?? (urgent ? 'pay' : 'chat')) === 'pay';
  const choice = { plan, now, months, onMonths: setMonths };

  const chat = (
    <PlanChat
      plan={plan}
      helping={helping}
      look={phone ? 'row' : beside ? 'docked' : 'card'}
      startOpen={phone && fromMessages}
    />
  );
  const payCard =
    canPay && !(beside && paying) ? (
      <PayAheadCard
        {...choice}
        disabled={!online}
        onPay={() => (beside ? setChosen('pay') : setPayOpen(true))}
      />
    ) : null;

  const main = (
    <>
      {!online ? (
        <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
          {settingsWords.offline}
        </Notice>
      ) : null}
      {/* T162 (audit M4): the newest payment was not approved; say why here, not only in Messages. */}
      {rejected?.rejectReason ? (
        <Notice tone="error" icon={<XCircleIcon className="size-4" />}>
          {W.rejectedNotice(
            formatPeso(rejected.amount),
            billingWords.reasons[rejected.rejectReason],
          )}
        </Notice>
      ) : null}
      <PlanCard plan={plan} now={now} />
      <SupportLockedNotice />
      {phone && !urgent ? chat : null}
      {payCard}
      {phone && urgent ? chat : null}
      <PaymentsList
        // The one we are checking is already on the plan's card.
        payments={plan.history.filter((p) => p.status !== 'pending')}
        checking={Boolean(plan.pending)}
        phone={phone}
      />
      {phone || beside ? null : chat}
      <Included plan={plan} />
    </>
  );

  if (beside)
    return (
      <div className="flex min-h-0 flex-1 gap-5 px-6 pb-5">
        {slot && paying
          ? createPortal(
              <Button
                type="button"
                variant="outline"
                className="h-11 font-semibold"
                onClick={() => setChosen('chat')}
              >
                <MessageCircleIcon />
                {W.messageUs}
              </Button>,
              slot,
            )
          : null}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ScrollHint className="p-px">
            <div className="flex flex-col gap-4">{main}</div>
          </ScrollHint>
        </main>
        <aside className="flex w-5/12 max-w-lg shrink-0 flex-col p-px 2xl:max-w-xl">
          {paying ? (
            <PayPanel
              {...choice}
              onClose={() => setChosen('chat')}
              onSent={() => setChosen('chat')}
            />
          ) : (
            chat
          )}
        </aside>
      </div>
    );

  return (
    <div className="flex min-h-full flex-col pb-32 md:pb-24">
      {laptop ? null : <PageHead title={settingsWords.sectionTitles.plan} />}
      <main className="flex w-full max-w-3xl flex-1 flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        {main}
      </main>
      <PayDialog {...choice} open={payOpen} onOpenChange={setPayOpen} />
    </div>
  );
}

/** What the plan includes, out of the way until asked for, with our full page and the space it gives. */
function Included({ plan }: { plan: Plan }) {
  const storage = useStorage();
  const included = W.included[plan.name];
  if (included.length === 0) return null;
  return (
    <Collapsible className="flex shrink-0 flex-col items-center gap-2 md:items-start">
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="link"
            className="group h-11 gap-1.5 px-0 text-sm font-bold"
          />
        }
      >
        {W.seeIncluded(W.tier[plan.name])}
        <ChevronDownIcon className="transition-transform duration-fast group-data-panel-open:rotate-180 motion-reduce:transition-none" />
      </CollapsibleTrigger>
      <CollapsibleContent className="w-full">
        <div className="flex flex-col gap-4 pb-2">
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {included.map((line) => (
              <li key={line} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text">
                  <CheckIcon className="size-3.5" aria-hidden />
                </span>
                {line}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="h-11"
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
            {storage.data ? (
              <Button
                variant="outline"
                className="h-11 tabular-nums"
                nativeButton={false}
                render={<Link to="/settings/storage" />}
              >
                <ImagesIcon />
                {settingsWords.status.storage(
                  formatStorage(storage.data.usedBytes),
                  formatStorage(plan.storageLimitBytes),
                )}
              </Button>
            ) : null}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
