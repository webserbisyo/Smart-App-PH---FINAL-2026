import * as React from 'react';
import {
  ArrowRightIcon,
  BanIcon,
  BellIcon,
  CalendarPlusIcon,
  CheckIcon,
  CircleDashedIcon,
  CornerUpLeftIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LifeBuoyIcon,
  RocketIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  UndoDotIcon,
  FlaskConicalIcon,
  Trash2Icon,
  WalletIcon,
  XCircleIcon,
  XIcon,
} from 'lucide-react';
import {
  adminPlanWords,
  adminWords,
  offlineWords,
  billingWords,
  errorWords,
  formatManila,
  formatPeso,
  formatPhPhone,
  formatStorage,
  goLiveWords,
  metaDaysLeft,
  PLAN_REJECT_REASONS,
  TEST_PLAN_ACTIONS,
  SupportChangeAreaEnum,
  planReminderOf,
  settingsWords,
  signupWords,
  supportWords,
  type AdminShopDetail,
  type AdminShopRow,
  type PlanPayment,
  type PlanRejectReason,
  type ShopActivity,
} from '@smartapp/core';
import {
  errorCodeOf,
  newRequestKey,
  useAdminShop,
  useApproveGoLive,
  useReopenShop,
  useReviewPlanPayment,
  useSendBillingNote,
  useSendOwnerCode,
  useSendPlanReminder,
  useSetOfflineSales,
  useSetTestShop,
  useTestPlan,
  useUndoPlanApproval,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
} from '@smartapp/ui/components/reui/timeline';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import { Tabs, TabsContent, TabBar, TabBarItem } from '@smartapp/ui/compositions/tab-bar';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { InfoList, type InfoRow } from '@smartapp/ui/compositions/info-list';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveSheet } from '@smartapp/ui/compositions/responsive-sheet';
import { cn } from 'cn';
import { dayText } from '@/app/billing-preview';
import { BillingComposer, BillingThread } from '@/app/billing-thread';
import { ShopRoad, type RoadStep } from '@/app/shop-road';
import { env } from '@/app/env';
import { useNow } from '@/app/orders/use-now';
import { PesoInput } from '@/app/peso-input';
import { useOnlineStatus } from '@/app/use-online-status';
import {
  CloseShopDialog,
  DeleteShopDialog,
  ExtraDaysDialog,
  NotYetDialog,
  OpenAsOwnerDialog,
  RecordPaymentDialog,
  SetPlanDialog,
  VoidPaymentDialog,
} from './dialogs.js';
import {
  agoText,
  FlagBadge,
  paidForText,
  PaymentBadge,
  ShopStateBadge,
  sourceText,
  TestBadge,
} from './look.js';
import { PANEL_TABS, type PanelTab } from './search.js';

const A = adminWords;
const P = A.panel;
const B = billingWords;
const T = adminPlanWords;
const TIER = settingsWords.plan.tier;

const failed = (err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });

/**
 * One shop (decision T88): a side sheet from 768 px, a bottom drawer on phones, `?shop=` in the address.
 * Overview with every action, the Billing chat where payments are checked, and the Activity log.
 */
export function ShopPanel({
  shopId,
  seed,
  tab,
  onTab,
  onClose,
  next = null,
}: {
  shopId: string | undefined;
  seed: AdminShopRow | undefined;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  // Payments A (T132): once this shop's payment is checked, open the next one waiting.
  next?: { shopName: string; onOpen: () => void } | null;
}) {
  const [lastId, setLastId] = React.useState(shopId);
  if (shopId && shopId !== lastId) setLastId(shopId);
  const id = shopId ?? lastId ?? null;
  const query = useAdminShop(id);
  const detail = query.data && query.data.id === id ? query.data : undefined;
  const head: AdminShopRow | undefined = detail ?? (seed && seed.id === id ? seed : undefined);
  const pending = detail?.pending ?? null;
  const now = useNow().getTime();
  const undo = detail?.undo && new Date(detail.undo.until).getTime() > now ? detail.undo : null;
  // Lifted here so the sticky footer (U6) and the Overview's buttons open the same dialogs.
  const [ask, setAsk] = React.useState<Ask>(null);

  return (
    <ResponsiveSheet
      open={shopId !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={head?.name ?? P.close}
      header={<PanelHeader row={head} onClose={onClose} />}
      footer={
        detail && undo ? (
          <div className="flex flex-col gap-2">
            <UndoBar
              key={undo.paymentId}
              shop={detail}
              paymentId={undo.paymentId}
              until={undo.until}
            />
            {next ? <CheckNext next={next} /> : null}
          </div>
        ) : detail && tab === 'billing' && !pending && next ? (
          <CheckNext next={next} />
        ) : detail && tab === 'billing' && pending ? (
          // Keyed so each payment gets its own retry key (T134, audit S6).
          <ReviewBar key={pending.id} shop={detail} payment={pending} />
        ) : detail && tab === 'overview' && detail.stage !== 'closed' ? (
          <OverviewFooter key={detail.id} shop={detail} onAsk={setAsk} />
        ) : undefined
      }
    >
      {detail ? (
        <Tabs
          key={detail.id}
          value={tab}
          onValueChange={(value) => {
            const next = PANEL_TABS.find((t) => t === value);
            if (next) onTab(next);
          }}
          className="gap-3 p-4"
        >
          <TabBar className="w-full">
            {PANEL_TABS.map((t) => (
              <TabBarItem key={t} value={t} className="flex-1">
                {P.tabs[t]}
                {t === 'billing' && pending ? (
                  <span className="ml-1 size-2 rounded-full bg-warning" aria-hidden="true" />
                ) : null}
              </TabBarItem>
            ))}
          </TabBar>
          <TabsContent value="overview">
            <Overview shop={detail} ask={ask} onAsk={setAsk} onClose={onClose} />
          </TabsContent>
          <TabsContent value="billing">
            <Billing shop={detail} />
          </TabsContent>
          <TabsContent value="activity">
            <Activity entries={detail.activity} />
          </TabsContent>
        </Tabs>
      ) : query.isError ? (
        <div className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {errorCodeOf(query.error) === 'not_found' ? A.notFound : A.loadError}
          </p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {A.tryAgain}
          </Button>
        </div>
      ) : (
        <div className="space-y-3 p-4" aria-hidden="true">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      )}
    </ResponsiveSheet>
  );
}

function PanelHeader({ row, onClose }: { row: AdminShopRow | undefined; onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 border-b px-4 pt-3 pb-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <StoreIcon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {row ? (
          <>
            <h2 className="truncate text-lg leading-tight font-bold">{row.name}</h2>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {[row.ownerName, row.city].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <ShopStateBadge row={row} />
              {row.isTest ? <TestBadge /> : null}
              {row.flags.map((f) => (
                <FlagBadge key={f} flag={f} />
              ))}
            </div>
          </>
        ) : (
          <Skeleton className="h-12 w-48" />
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="-mt-1 -mr-2 size-11"
        aria-label={P.close}
        onClick={onClose}
      >
        <XIcon />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- overview

type Ask = 'extra' | 'record' | 'pro' | 'starter' | 'close' | 'delete' | 'owner' | 'not_yet' | null;

/**
 * The panel's sticky footer on Overview (Shops A, U6): the one or two steps the founder takes most, always
 * in reach however long the panel is. Approve before go-live; Open as owner and Record a payment after.
 */
function OverviewFooter({ shop, onAsk }: { shop: AdminShopDetail; onAsk: (ask: Ask) => void }) {
  const online = useOnlineStatus();
  const approve = useApproveGoLive();
  const approveAction = useAsyncAction();
  // One key per shop panel (T134, audit S6): a double tap or a retry approves once.
  const [requestKey] = React.useState(newRequestKey);
  const notYet = shop.stage === 'setting_up' || shop.stage === 'asked';
  return (
    <div className="flex gap-2 border-t bg-background px-4 py-3">
      <Button variant="outline" className="h-11 flex-1 md:h-9" onClick={() => onAsk('owner')}>
        <LifeBuoyIcon aria-hidden="true" />
        {P.openAsOwner}
      </Button>
      {notYet ? (
        <AsyncButton
          status={approveAction.status}
          busyLabel={P.approving}
          doneLabel={P.approve}
          disabled={!online}
          className="h-11 flex-1 font-semibold md:h-9"
          onClick={() =>
            void approveAction
              .run(async () => {
                await approve.mutateAsync({ shopId: shop.id, requestKey });
                notify({ title: P.approved(shop.name), tone: 'success' });
              })
              .catch(failed)
          }
        >
          <RocketIcon aria-hidden="true" />
          {allSetUp(shop) ? P.approve : P.approveEarly}
        </AsyncButton>
      ) : (
        <Button className="h-11 flex-1 md:h-9" onClick={() => onAsk('record')}>
          <WalletIcon aria-hidden="true" />
          {P.recordPayment}
        </Button>
      )}
    </div>
  );
}

function Overview({
  shop,
  ask,
  onAsk: setAsk,
  onClose,
}: {
  shop: AdminShopDetail;
  ask: Ask;
  onAsk: (ask: Ask) => void;
  onClose: () => void;
}) {
  const now = useNow().getTime();
  const online = useOnlineStatus();
  const remind = useSendPlanReminder();
  const remindAction = useAsyncAction();
  const ownerCode = useSendOwnerCode();
  const codeAction = useAsyncAction();
  const reopen = useReopenShop();
  const [reopenKey, setReopenKey] = React.useState(newRequestKey);
  const link = `${env.VITE_STOREFRONT_URL}/${shop.slug}`;
  const live = shop.stage === 'live';
  const notYet = shop.stage === 'setting_up' || shop.stage === 'asked';
  const closed = shop.stage === 'closed';
  // T134 (audit S4): a close planned for the end of the paid days can be called off.
  const closing = !closed && shop.closesOn !== null;
  const reopenNow = () =>
    void reopen
      .mutateAsync({ shopId: shop.id, requestKey: reopenKey })
      .then(() => {
        setReopenKey(newRequestKey());
        notify({ title: closed ? P.reopened : P.closingCancelled, tone: 'success' });
      })
      .catch(failed);

  const rows: InfoRow[] = [
    { id: 'owner', label: P.owner, value: shop.ownerName },
    {
      id: 'email',
      label: P.email,
      // T162 (audit S4): the address sits under its label, so a long one never runs over "Email" on a phone.
      description: shop.ownerEmail,
      value: <CopyButton value={shop.ownerEmail} iconOnly className="-my-1 size-8" />,
    },
    ...(shop.ownerPhone
      ? [
          {
            id: 'mobile',
            label: P.mobile,
            value: (
              <span className="flex items-center gap-1 tabular-nums">
                {formatPhPhone(shop.ownerPhone)}
                <CopyButton
                  value={formatPhPhone(shop.ownerPhone).replace(/\s/g, '')}
                  iconOnly
                  className="-my-1 size-8"
                />
              </span>
            ),
          },
        ]
      : []),
    { id: 'kind', label: P.kind, value: signupWords.shop.kinds[shop.kind] },
    { id: 'city', label: P.city, value: shop.city || P.cityNone },
    ...(shop.facebookPage ? [{ id: 'fb', label: P.facebook, value: shop.facebookPage }] : []),
    { id: 'source', label: P.source, value: sourceText(shop.source) },
    { id: 'signed', label: P.signedUp, value: formatManila(shop.createdAt, 'date') },
  ];
  const planRows: InfoRow[] = [
    {
      id: 'plan',
      label: P.plan,
      // With a planned move the price is the next plan's, so it stands on that line (T225).
      value: shop.planNext
        ? TIER[shop.planTier]
        : P.planValue(TIER[shop.planTier], formatPeso(shop.priceMonthly)),
    },
    ...(shop.planNext
      ? [
          {
            id: 'next',
            label: T.next,
            description: P.planValue(TIER[shop.planNext.tier], formatPeso(shop.priceMonthly)),
            value: dayText(shop.planNext.from),
          },
        ]
      : []),
    {
      id: 'until',
      label: shop.paidUntil ? P.paidUntil : P.trialUntil,
      value: shop.paidUntil
        ? dayText(shop.paidUntil)
        : shop.trialEndsAt
          ? formatManila(shop.trialEndsAt, 'date')
          : P.notLive,
    },
    {
      id: 'storage',
      label: P.storage,
      value: P.storageValue(
        formatStorage(shop.storageUsedBytes),
        formatStorage(shop.storageLimitBytes),
      ),
    },
    { id: 'orders', label: P.orders, value: String(shop.orders7d) },
    { id: 'members', label: P.members, value: String(shop.members) },
    { id: 'active', label: P.lastActive, value: agoText(shop.lastActiveAt, now) },
    ...(notYet
      ? [{ id: 'steps', label: P.steps, value: P.stepsValue(shop.setupDone + shop.ownerSetupDone) }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      {closed ? null : <ShopRoad done={roadOf(shop)} />}
      {notYet ? (
        <section
          aria-label={P.steps}
          className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3"
        >
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {[
              ...shop.ownerSteps.map((s) => ({ ...s, title: goLiveWords.ownerSteps[s.step] })),
              ...shop.steps.map((s) => ({ ...s, title: goLiveWords.steps[s.step] })),
            ].map((s) => (
              <li key={s.step} className="flex items-center gap-2">
                {s.done ? (
                  <CheckIcon className="size-4 shrink-0 text-success-text" aria-hidden="true" />
                ) : (
                  <CircleDashedIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <span className={s.done ? 'text-foreground' : 'text-muted-foreground'}>
                  {s.title}
                </span>
                <span className="sr-only">
                  {s.done ? goLiveWords.doneAria : goLiveWords.todoAria}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-foreground">
            {allSetUp(shop) ? P.approveHint : P.approveEarlyHint}
          </p>
        </section>
      ) : null}
      {shop.closesOn ? (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-text">
          {A.shops.line.closes(dayText(shop.closesOn))}
        </p>
      ) : null}

      <InfoList rows={rows} />
      <InfoList rows={planRows} />

      <section className="flex flex-col gap-2" aria-label={P.actions}>
        <h3 className="text-sm font-semibold text-foreground">{P.actions}</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            className="h-11 justify-start md:h-9"
            nativeButton={false}
            render={<a href={link} target="_blank" rel="noopener noreferrer" />}
          >
            <ExternalLinkIcon aria-hidden="true" />
            {P.openShop}
          </Button>
          {notYet ? (
            <AsyncButton
              variant="outline"
              status={codeAction.status}
              busyLabel={B.sending}
              doneLabel={P.codeSent}
              disabled={!online}
              className="h-11 justify-start md:h-9"
              onClick={() =>
                void codeAction
                  .run(async () => {
                    await ownerCode.mutateAsync({ shopId: shop.id });
                    notify({ title: P.codeSentLine(shop.ownerEmail), tone: 'success' });
                  })
                  .catch(failed)
              }
            >
              <KeyRoundIcon aria-hidden="true" />
              {P.sendCode}
            </AsyncButton>
          ) : null}
          {shop.stage === 'asked' ? (
            <Button
              variant="outline"
              className="h-11 justify-start md:h-9"
              onClick={() => setAsk('not_yet')}
            >
              <CornerUpLeftIcon aria-hidden="true" />
              {P.notYet}
            </Button>
          ) : null}
          {live ? (
            <>
              <Button
                variant="outline"
                className="h-11 justify-start md:h-9"
                onClick={() => setAsk('extra')}
              >
                <CalendarPlusIcon aria-hidden="true" />
                {P.extraDays}
              </Button>
              <AsyncButton
                variant="outline"
                status={remindAction.status}
                busyLabel={B.sending}
                doneLabel={B.sent}
                disabled={!online}
                className="h-11 justify-start md:h-9"
                onClick={() =>
                  void remindAction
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
            </>
          ) : null}
          {closed || shop.planTier === 'business' ? null : <PlanMoves shop={shop} onAsk={setAsk} />}
          {closed || closing ? (
            <Button
              variant="outline"
              className="h-11 justify-start md:h-9"
              disabled={!online || reopen.isPending}
              onClick={reopenNow}
            >
              <RotateCcwIcon aria-hidden="true" />
              {closed ? P.reopen : P.cancelClosing}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="h-11 justify-start text-destructive-text md:h-9"
              onClick={() => setAsk('close')}
            >
              <XCircleIcon aria-hidden="true" />
              {P.closeShop}
            </Button>
          )}
          {closed && !shop.hasDemoData ? (
            <Button
              variant="outline"
              className="h-11 justify-start text-destructive-text md:h-9"
              onClick={() => setAsk('delete')}
            >
              <Trash2Icon aria-hidden="true" />
              {P.deleteForever}
            </Button>
          ) : null}
        </div>
        {shop.remindedAt ? (
          <p className="text-xs text-muted-foreground">
            {P.remindedOn(formatManila(shop.remindedAt, 'datetime'))}
          </p>
        ) : null}
      </section>

      {!shop.hasDemoData ? <TestShopSwitch shop={shop} /> : null}
      <OfflineSalesSwitch shop={shop} />
      {shop.testTools ? <TestTools shop={shop} /> : null}

      <ExtraDaysDialog
        shop={shop}
        open={ask === 'extra'}
        onOpenChange={(o) => setAsk(o ? 'extra' : null)}
      />
      <RecordPaymentDialog
        shop={shop}
        open={ask === 'record'}
        onOpenChange={(o) => setAsk(o ? 'record' : null)}
      />
      <SetPlanDialog
        shop={shop}
        tier={ask === 'pro' || ask === 'starter' ? ask : null}
        onOpenChange={(o) => (o ? undefined : setAsk(null))}
      />
      <CloseShopDialog
        shop={shop}
        open={ask === 'close'}
        onOpenChange={(o) => setAsk(o ? 'close' : null)}
      />
      <DeleteShopDialog
        shop={shop}
        open={ask === 'delete'}
        onOpenChange={(o) => setAsk(o ? 'delete' : null)}
        onDeleted={onClose}
      />
      <OpenAsOwnerDialog
        shop={shop}
        open={ask === 'owner'}
        onOpenChange={(o) => setAsk(o ? 'owner' : null)}
      />
      <NotYetDialog
        shop={shop}
        open={ask === 'not_yet'}
        onOpenChange={(o) => setAsk(o ? 'not_yet' : null)}
      />
    </div>
  );
}

/** Moving a shop with no payment (T225): a pilot shop up, or back down. A waiting payment comes first. */
function PlanMoves({ shop, onAsk }: { shop: AdminShopDetail; onAsk: (ask: Ask) => void }) {
  const up = shop.planTier === 'starter';
  return (
    <>
      {up || shop.planNext ? (
        <Button
          variant="outline"
          className="h-11 justify-start md:h-9"
          disabled={shop.pending !== null}
          onClick={() => onAsk('pro')}
        >
          <SparklesIcon aria-hidden="true" />
          {up ? T.toPro : T.keepPro}
        </Button>
      ) : null}
      {up ? null : (
        <Button
          variant="outline"
          className="h-11 justify-start md:h-9"
          disabled={shop.pending !== null}
          onClick={() => onAsk('starter')}
        >
          <UndoDotIcon aria-hidden="true" />
          {T.toStarter}
        </Button>
      )}
    </>
  );
}

/** A test shop (T118 Q7): the founder's own tries never reach Meta or Today's money. */
function TestShopSwitch({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const set = useSetTestShop();
  return (
    <Field orientation="horizontal" className="rounded-xl border border-border p-3">
      <FieldContent>
        <FieldLabel htmlFor="shop-test">{P.testShop}</FieldLabel>
        <FieldDescription>{P.testShopLine}</FieldDescription>
      </FieldContent>
      <Switch
        id="shop-test"
        checked={shop.isTest}
        disabled={!online || set.isPending}
        onCheckedChange={(isTest) =>
          void set
            .mutateAsync({ shopId: shop.id, isTest })
            .then(() => notify({ title: isTest ? P.testOn : P.testOff, tone: 'success' }))
            .catch(failed)
        }
      />
    </Field>
  );
}

/**
 * Sell without internet (decision 14A, T182): only a test or sample shop may have it on until the pilot, so
 * the switch is locked for a real shop that has it off. Off turns every phone of the shop off.
 */
function OfflineSalesSwitch({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const set = useSetOfflineSales();
  const allowed = shop.isTest || shop.hasDemoData;
  return (
    <Field orientation="horizontal" className="rounded-xl border border-border p-3">
      <FieldContent>
        <FieldLabel htmlFor="shop-offline">{offlineWords.admin.switchLabel}</FieldLabel>
        <FieldDescription>
          {allowed ? offlineWords.admin.switchLine : offlineWords.admin.switchTestOnly}
        </FieldDescription>
      </FieldContent>
      <Switch
        id="shop-offline"
        checked={shop.offlineSales}
        disabled={!online || set.isPending || (!allowed && !shop.offlineSales)}
        onCheckedChange={(on) =>
          void set
            .mutateAsync({ shopId: shop.id, on })
            .then(() =>
              notify({
                title: on ? offlineWords.admin.switchOn : offlineWords.admin.switchOff,
                tone: 'success',
              }),
            )
            .catch(failed)
        }
      />
    </Field>
  );
}

/**
 * Billing Test tools (T140): staging and sample data only, on a live test shop. Each button moves the plan
 * (or adds a waiting payment, or sends today's reminder) so every state can be seen; Approve, Reject, Undo
 * and Void stay the real buttons above.
 */
function TestTools({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const run = useTestPlan();
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3">
      <div className="flex items-start gap-2">
        <FlaskConicalIcon className="mt-0.5 size-4 text-muted-foreground" />
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-foreground">{P.testTools}</h3>
          <p className="text-sm text-muted-foreground">{P.testToolsLine}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {TEST_PLAN_ACTIONS.map((action) => (
          <Button
            key={action}
            variant="outline"
            className="h-11 justify-start md:h-9"
            disabled={!online || run.isPending}
            onClick={() =>
              void run
                .mutateAsync({ shopId: shop.id, action })
                .then(() => notify({ title: P.testDone, tone: 'success' }))
                .catch(failed)
            }
          >
            {P.testActions[action]}
          </Button>
        ))}
      </div>
    </section>
  );
}

/**
 * The 10 minutes after an approval (T118 Q4): its Purchase, its email and the new paid-until can still be
 * taken back, before Meta or the owner hears anything.
 */
function UndoBar({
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

// ---------------------------------------------------------------- billing

/** The next payment waiting, one tap away once this one is checked (Payments A, T132). */
function CheckNext({ next }: { next: { shopName: string; onOpen: () => void } }) {
  return (
    <Button className="h-12 w-full gap-2 text-base font-semibold md:h-11" onClick={next.onOpen}>
      {A.payments.checkNext(next.shopName)}
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  );
}

function Billing({ shop }: { shop: AdminShopDetail }) {
  const note = useSendBillingNote();
  const proof = shop.pending?.proofUrl ?? null;
  const [voiding, setVoiding] = React.useState<PlanPayment | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{B.adminHint}</p>
      {proof ? (
        // Payments A (T132): the receipt big at the top while it waits, so the amount and reference read
        // without zooming. The chat below still opens it full size.
        <figure className="flex flex-col gap-1.5">
          <img
            src={proof}
            alt={B.photoAlt}
            className="max-h-96 w-full rounded-xl border bg-muted object-contain"
          />
          <figcaption className="text-xs text-muted-foreground">{B.photo}</figcaption>
        </figure>
      ) : null}
      <BillingThread
        thread={shop.thread}
        payments={shop.payments}
        viewer="admin"
        ownerName={shop.ownerName}
      />
      <BillingComposer
        onSend={async (text) => {
          await note.mutateAsync({ shopId: shop.id, text });
        }}
      />
      <PaymentList shop={shop} onVoid={setVoiding} />
      <VoidPaymentDialog
        shop={shop}
        payment={voiding}
        onOpenChange={(o) => {
          if (!o) setVoiding(null);
        }}
      />
    </div>
  );
}

/**
 * Every payment of the shop with its receipt number (T134, audit S5 and S16). An approved payment can be
 * voided once its 10-minute Undo has passed; only its own days come off the plan.
 */
function PaymentList({
  shop,
  onVoid,
}: {
  shop: AdminShopDetail;
  onVoid: (payment: PlanPayment) => void;
}) {
  const online = useOnlineStatus();
  const now = useNow().getTime();
  const undoing =
    shop.undo && new Date(shop.undo.until).getTime() > now ? shop.undo.paymentId : null;
  return (
    <section className="flex flex-col gap-2" aria-label={P.paymentsTitle}>
      <h3 className="text-sm font-semibold text-foreground">{P.paymentsTitle}</h3>
      {shop.payments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{P.noPayments}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {shop.payments.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate text-sm font-semibold tabular-nums">
                  {P.paymentLine(formatPeso(p.amount), paidForText(p), dayText(p.coversUntil))}
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <PaymentBadge status={p.status} />
                  {formatManila(p.submittedAt, 'date')}
                  {p.receiptNo ? ` · ${B.receipt(p.receiptNo)}` : ''}
                </span>
                {p.credit > 0 ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {T.credit(formatPeso(p.credit))}
                  </span>
                ) : null}
                {p.voidReason ? (
                  <span className="text-xs text-muted-foreground">{B.voided(p.voidReason)}</span>
                ) : null}
              </div>
              {p.status === 'approved' && p.id !== undoing ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11 shrink-0 text-destructive-text md:h-8"
                  disabled={!online}
                  onClick={() => onVoid(p)}
                >
                  <BanIcon aria-hidden="true" />
                  {P.voidPayment}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Checking a plan payment (T88), pinned under the Billing chat: the reminder to check the money in GCash or
 * Maya first, Approve the amount, or Not approved with a picked reason. A different amount needs a reason.
 */
function ReviewBar({ shop, payment }: { shop: AdminShopDetail; payment: PlanPayment }) {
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

// ---------------------------------------------------------------- activity

function activityLine(a: ShopActivity): string {
  const L = A.activity;
  const amount = a.amount !== null ? formatPeso(a.amount) : '';
  switch (a.kind) {
    case 'signed_up':
      return L.signed_up;
    case 'asked':
      return L.asked;
    case 'approved':
      return L.approved;
    case 'payment_sent':
      return L.payment_sent(amount);
    case 'payment_approved':
      return L.payment_approved(amount);
    case 'payment_rejected':
      return L.payment_rejected(
        a.reason && isRejectReason(a.reason) ? billingWords.reasons[a.reason] : '',
      );
    case 'payment_recorded':
      return L.payment_recorded(amount);
    case 'payment_undone':
      return L.payment_undone(amount);
    case 'reminder': {
      // T162 (audit M3): which reminder went out, the same words as the Billing line.
      const r = planReminderOf(a.reason);
      return r ? billingWords.reminders[r.stage](r.end ? dayText(r.end) : '') : L.reminder;
    }
    case 'extra_days':
      return L.extra_days(a.days ?? 0, a.note ?? '');
    case 'support':
      // The start line has no note; the end line lists the changed areas (Part E).
      return a.note === null
        ? L.support(a.minutes ?? 0, supportReason(a.reason))
        : L.supportEnd(a.minutes ?? 0, supportAreas(a.note));
    case 'closed':
      return L.closed(closeReason(a.reason));
    case 'reopened':
      return L.reopened;
    case 'created_by_admin':
      return L.created_by_admin;
    case 'not_yet':
      return L.not_yet(a.note ?? '');
    case 'payment_voided':
      return L.payment_voided(amount, a.note ?? '');
    case 'close_cancelled':
      return L.close_cancelled;
    case 'moved_to_pro':
      return T.activity.moved_to_pro;
    case 'starter_planned':
      return T.activity.starter_planned(a.note ? dayText(a.note) : '');
    case 'kept_pro':
      return T.activity.kept_pro;
    case 'back_to_starter':
      return a.reason === 'payment_voided'
        ? T.activity.back_to_starter_voided
        : T.activity.back_to_starter;
  }
}

function isRejectReason(value: string): value is PlanRejectReason {
  return PLAN_REJECT_REASONS.some((r) => r === value);
}

function supportReason(value: string | null): string {
  if (value === 'set_up' || value === 'fix_problem' || value === 'owner_asked')
    return supportWords.reasons[value];
  return '';
}

function supportAreas(note: string): string {
  return note
    .split(',')
    .map((key) => SupportChangeAreaEnum.safeParse(key))
    .flatMap((parsed) => (parsed.success ? [L_AREAS[parsed.data]] : []))
    .join(', ');
}

const L_AREAS = A.activity.areas;

function closeReason(value: string | null): string {
  switch (value) {
    case 'not_paying':
    case 'owner_asked':
    case 'duplicate':
    case 'not_real':
    case 'other':
      return A.close.reasons[value];
    default:
      return '';
  }
}

function Activity({ entries }: { entries: readonly ShopActivity[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{P.noActivity}</p>;
  // Shops A (T132): the ReUI Timeline the member history uses, newest first, one dot colour per actor.
  return (
    <Timeline defaultValue={entries.length} className="gap-0">
      {entries.map((a, index) => (
        <TimelineItem
          key={a.id}
          step={index + 1}
          className="group-orientation-vertical/timeline:not-last:pb-4"
        >
          <TimelineHeader className="flex items-center gap-2.5">
            <TimelineSeparator />
            <TimelineIndicator
              aria-hidden="true"
              className={cn(
                'size-3 border-none',
                a.by === 'admin'
                  ? 'bg-primary'
                  : a.by === 'owner'
                    ? 'bg-success'
                    : 'bg-muted-foreground',
              )}
            />
            <TimelineDate className="mb-0 text-xs text-muted-foreground tabular-nums">
              {A.activity.by[a.by]} · {formatManila(a.at, 'datetime')}
            </TimelineDate>
          </TimelineHeader>
          <TimelineContent className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium text-wrap text-foreground">{activityLine(a)}</span>
            {a.events.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                {A.activity.meta(a.events.map((e) => A.tracking.names[e]).join(', '))}
              </span>
            ) : null}
          </TimelineContent>
        </TimelineItem>
      ))}
    </Timeline>
  );
}

/** The shop's 4 steps and the owner's 3 (T249). */
function allSetUp(shop: AdminShopDetail): boolean {
  return [...shop.steps, ...shop.ownerSteps].every((s) => s.done);
}

/**
 * A shop's road on the ReUI Stepper (Shops A, T132): Signed up, Set up, Asked, Live, Paying. Done steps
 * tick; the next one is current. Shown at the top of Overview so where a shop stands reads at a glance.
 */
/** The road for this shop: each step done or not. */
function roadOf(shop: AdminShopDetail): Record<RoadStep, boolean> {
  const live = shop.stage === 'live';
  return {
    signed_up: true,
    set_up: allSetUp(shop) || live,
    asked: shop.stage === 'asked' || live,
    live,
    paying: shop.payments.some((p) => p.status === 'approved'),
  };
}
