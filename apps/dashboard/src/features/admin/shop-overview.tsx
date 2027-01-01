import * as React from 'react';
import {
  CalendarPlusIcon,
  ChevronDownIcon,
  ClockIcon,
  HardDriveIcon,
  LinkIcon,
  LogInIcon,
  ShoppingBagIcon,
  SparklesIcon,
  UndoDotIcon,
  UsersIcon,
  WalletIcon,
  XCircleIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminPlanWords,
  adminWords,
  formatManila,
  formatPeso,
  formatPhPhone,
  formatStorage,
  settingsWords,
  shopLinkWords,
  signupWords,
  type AdminShopDetail,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { Progress } from '@smartapp/ui/components/progress';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { InfoList, type InfoRow } from '@smartapp/ui/compositions/info-list';
import { cn } from 'cn';
import { useNow } from '@/app/orders/use-now';
import { shopLinkText, storefrontUrl } from '@/app/shop-link';
import { ShopRoad, type RoadStep } from '@/app/shop-road';
import { stepsOf } from './go-live.js';
import { agoText, DaysLeft, paidForText, planEndOf, sourceText, yearDay } from './look.js';
import type { PanelTab } from './search.js';
import type { Ask } from './shop-dialogs.js';
import { CodeButton, NextStep, RemindButton } from './shop-next-step.js';
import { OfflineSalesSwitch, TestShopSwitch, TestTools } from './shop-switches.js';

const A = adminWords;
const P = A.panel;
const D = adminDeskWords.panel;
const T = adminPlanWords;
const TIER = settingsWords.plan.tier;
const CARD = 'flex flex-col gap-3 rounded-2xl border bg-card p-3.5';
const BUTTON = 'h-11 gap-1.5 md:h-9';

/**
 * A shop at a glance (T253): what it needs from you, its plan with the full date, how it is doing, who to
 * call, then the rarely used things folded at the end. Nothing from the old Overview was taken out.
 */
export function ShopOverview({
  shop,
  onAsk,
  onTab,
}: {
  shop: AdminShopDetail;
  onAsk: (ask: Ask) => void;
  onTab: (tab: PanelTab) => void;
}) {
  const paying = shop.payments.some((p) => p.status === 'approved');
  return (
    <div className="flex flex-col gap-3">
      <NextStep shop={shop} onAsk={onAsk} onTab={onTab} />
      {shop.stage === 'closed' || paying ? null : (
        <div className={cn(CARD, 'px-2')}>
          <ShopRoad done={roadOf(shop)} />
        </div>
      )}
      <PlanCard shop={shop} onAsk={onAsk} onTab={onTab} />
      <NowCard shop={shop} />
      <ContactCard shop={shop} />
      <MoreCard shop={shop} onAsk={onAsk} />
    </div>
  );
}

function roadOf(shop: AdminShopDetail): Record<RoadStep, boolean> {
  const live = shop.stage === 'live';
  return {
    signed_up: true,
    set_up: stepsOf(shop).every((s) => s.done) || live,
    asked: shop.stage === 'asked' || live,
    live,
    paying: shop.payments.some((p) => p.status === 'approved'),
  };
}

/** The plan in plain dates: until when, how many days are left, and what the last payment was for. */
function PlanCard({
  shop,
  onAsk,
  onTab,
}: {
  shop: AdminShopDetail;
  onAsk: (ask: Ask) => void;
  onTab: (tab: PanelTab) => void;
}) {
  const now = useNow(60_000).getTime();
  const end = planEndOf(shop, now);
  const last = shop.lastPayment;
  const live = shop.stage === 'live';
  // How much of what they paid for is still ahead.
  const span = end && !end.trial && last ? last.months * 30 : 14;
  const up = shop.planTier === 'starter';
  return (
    <section aria-label={D.plan} className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-bold">{D.plan}</h3>
        <span className="text-sm text-muted-foreground">
          {/* With a planned move the price is the next plan's, so it stands on that line (T225). */}
          {shop.planNext
            ? TIER[shop.planTier]
            : P.planValue(TIER[shop.planTier], formatPeso(shop.priceMonthly))}
        </span>
      </div>
      {end ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-xs text-muted-foreground">
                {end.trial ? D.trialUntil : D.paidUntil}
              </span>
              <span className="text-xl leading-tight font-extrabold tabular-nums">
                {yearDay(end.day)}
              </span>
            </div>
            <DaysLeft end={end} className="pb-0.5 text-sm" />
          </div>
          <Progress
            value={Math.max(0, Math.min(100, Math.round((end.left / span) * 100)))}
            aria-label={adminDeskWords.left(end.left)}
            className={cn(
              'h-1.5',
              end.tone === 'soon' && '[&_[data-slot=progress-indicator]]:bg-warning',
              end.tone === 'late' && '[&_[data-slot=progress-indicator]]:bg-destructive',
            )}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{P.notLive}</p>
      )}
      <dl className="flex flex-col gap-1.5 text-sm">
        <Line
          label={D.lastPayment}
          value={
            last ? (
              <button
                type="button"
                onClick={() => onTab('payments')}
                className="text-right font-medium text-primary tabular-nums underline-offset-4 hover:underline"
              >
                {formatPeso(last.amount)} · {paidForText(last)}
                <span className="block text-xs font-normal text-muted-foreground">
                  {formatManila(last.at, 'full')}
                </span>
              </button>
            ) : (
              adminDeskWords.shops.noPayment
            )
          }
        />
        {shop.planNext ? (
          <Line
            label={T.next}
            value={`${P.planValue(TIER[shop.planNext.tier], formatPeso(shop.priceMonthly))} · ${yearDay(shop.planNext.from)}`}
          />
        ) : null}
      </dl>
      {live ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className={BUTTON} onClick={() => onAsk('record')}>
            <WalletIcon aria-hidden="true" />
            {P.recordPayment}
          </Button>
          <Button variant="outline" className={BUTTON} onClick={() => onAsk('extra')}>
            <CalendarPlusIcon aria-hidden="true" />
            {P.extraDays}
          </Button>
          <RemindButton shop={shop} />
          {/* Moving a shop with no payment (T225): a waiting payment comes first. */}
          {shop.planTier === 'business' ? null : (
            <>
              {up || shop.planNext ? (
                <Button
                  variant="outline"
                  className={BUTTON}
                  disabled={shop.pending !== null}
                  onClick={() => onAsk('pro')}
                >
                  <SparklesIcon aria-hidden="true" />
                  {up ? D.toPro : T.keepPro}
                </Button>
              ) : null}
              {up ? null : (
                <Button
                  variant="outline"
                  className={BUTTON}
                  disabled={shop.pending !== null}
                  onClick={() => onAsk('starter')}
                >
                  <UndoDotIcon aria-hidden="true" />
                  {T.toStarter}
                </Button>
              )}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

/** How the shop is doing, as four small numbers instead of four rows. */
function NowCard({ shop }: { shop: AdminShopDetail }) {
  const now = useNow(60_000).getTime();
  const used = Math.round((shop.storageUsedBytes / shop.storageLimitBytes) * 100);
  const facts: { id: string; icon: LucideIcon; label: string; value: string; hint?: string }[] = [
    { id: 'orders', icon: ShoppingBagIcon, label: P.orders, value: String(shop.orders7d) },
    { id: 'members', icon: UsersIcon, label: P.members, value: String(shop.members) },
    {
      id: 'active',
      icon: ClockIcon,
      label: P.lastActive,
      value: agoText(shop.lastActiveAt, now),
    },
    {
      id: 'storage',
      icon: HardDriveIcon,
      label: P.storage,
      value: `${used}%`,
      hint: P.storageValue(
        formatStorage(shop.storageUsedBytes),
        formatStorage(shop.storageLimitBytes),
      ),
    },
  ];
  return (
    <section aria-label={D.thisWeek} className="grid grid-cols-2 gap-2">
      {facts.map((f) => (
        <div key={f.id} className="flex items-center gap-2.5 rounded-2xl border bg-card p-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
          >
            <f.icon className="size-4.5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs text-muted-foreground">{f.label}</span>
            <span className="truncate font-bold tabular-nums">{f.value}</span>
            {f.hint ? (
              <span className="truncate text-xs text-muted-foreground tabular-nums">{f.hint}</span>
            ) : null}
          </div>
        </div>
      ))}
    </section>
  );
}

function ContactCard({ shop }: { shop: AdminShopDetail }) {
  const mobile = shop.ownerPhone ? formatPhPhone(shop.ownerPhone) : null;
  const rows: InfoRow[] = [
    { id: 'owner', label: P.owner, value: shop.ownerName },
    ...(mobile
      ? [
          {
            id: 'mobile',
            label: P.mobile,
            value: (
              <span className="flex items-center gap-1 tabular-nums">
                {mobile}
                <CopyButton value={mobile.replace(/\s/g, '')} iconOnly className="-my-1 size-9" />
              </span>
            ),
          },
        ]
      : []),
    {
      id: 'email',
      label: P.email,
      // T162 (audit S4): the address sits under its label, so a long one never runs over it on a phone.
      description: shop.ownerEmail,
      value: <CopyButton value={shop.ownerEmail} iconOnly className="-my-1 size-9" />,
    },
    {
      id: 'link',
      label: shopLinkWords.admin.link,
      description: shopLinkText(shop.slug),
      value: <CopyButton value={storefrontUrl(shop.slug)} iconOnly className="-my-1 size-9" />,
    },
    { id: 'kind', label: P.kind, value: signupWords.shop.kinds[shop.kind] },
    { id: 'city', label: P.city, value: shop.city || P.cityNone },
    ...(shop.facebookPage ? [{ id: 'fb', label: P.facebook, description: shop.facebookPage }] : []),
    { id: 'source', label: P.source, value: sourceText(shop.source) },
    { id: 'signed', label: P.signedUp, value: formatManila(shop.createdAt, 'full') },
  ];
  return (
    <section aria-label={D.contact} className="flex flex-col gap-2">
      <h3 className="pt-1 font-bold">{D.contact}</h3>
      <InfoList rows={rows} className="rounded-2xl" />
    </section>
  );
}

/** What the founder rarely needs: folded, so the daily things are never next to Close shop. */
function MoreCard({ shop, onAsk }: { shop: AdminShopDetail; onAsk: (ask: Ask) => void }) {
  const [open, setOpen] = React.useState(false);
  const closed = shop.stage === 'closed';
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-2xl border bg-card">
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className="h-12 w-full justify-between rounded-2xl px-3.5 font-bold"
          />
        }
      >
        {D.more}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            'size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-3 px-3.5 pb-3.5">
          {closed ? null : (
            <div className="grid grid-cols-2 gap-2">
              <CodeButton shop={shop} />
              <Button variant="outline" className={BUTTON} onClick={() => onAsk('owner')}>
                <LogInIcon aria-hidden="true" />
                {P.openAsOwner}
              </Button>
              {shop.hasDemoData ? null : (
                <Button variant="outline" className={BUTTON} onClick={() => onAsk('link')}>
                  <LinkIcon aria-hidden="true" />
                  {shopLinkWords.change}
                </Button>
              )}
            </div>
          )}
          {!shop.hasDemoData ? <TestShopSwitch shop={shop} /> : null}
          <OfflineSalesSwitch shop={shop} />
          {shop.testTools ? <TestTools shop={shop} /> : null}
          {closed || shop.closesOn ? null : (
            <div className="flex flex-col gap-2 rounded-xl border border-destructive/30 p-3">
              <p className="text-sm text-muted-foreground">{D.dangerLine}</p>
              <Button
                variant="outline"
                className={cn(BUTTON, 'self-start text-destructive-text')}
                onClick={() => onAsk('close')}
              >
                <XCircleIcon aria-hidden="true" />
                {P.closeShop}
              </Button>
            </div>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
