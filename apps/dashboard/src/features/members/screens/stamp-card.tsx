import * as React from 'react';
import { InfoIcon, SparklesIcon, WifiOffIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  imageSources,
  membersWords,
  pointsWords,
  STAMP_PERIODS,
  StampCardSettingsSchema,
  words,
  type OwnerItem,
  type Reward,
  type ShopLook,
  type StampCardSettings,
  type StampCardStatus,
  type StampRule,
} from '@smartapp/core';
import {
  ApiRequestError,
  errorCodeOf,
  useOwnerItems,
  useSaveStampCard,
  useSetStampCardStatus,
  useStampCard,
  useStampCardPreview,
  useStorefront,
} from '@smartapp/data';
import { ActionBar, ActionBarSelection } from '@smartapp/ui/components/action-bar';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel, FieldTitle } from '@smartapp/ui/components/field';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { StampCard } from '@smartapp/ui/compositions/stamp-card';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { ChoiceChips } from '@/app/choice-chips';
import { env } from '@/app/env';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { PesoInput } from '@/app/peso-input';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { ShopLookTheme } from '@/app/shop-look';
import { useDockClearance } from '@/app/use-dock-clearance';
import { useMediaQuery } from '@/app/use-media-query';
import { useIsPro } from '@/app/use-is-pro';
import { useOnlineStatus } from '@/app/use-online-status';
import { cardCost, prizeWorth } from '@/app/stamp-card/card-cost';
import { BackToStamps } from '../back-to-stamps.js';
import { CostCard, StepCard, SwitchLine } from '../card-parts.js';
import { PrizeStep, prizeProblems } from '../card-prize.js';
import { LoyaltyPicker, type LoyaltyKind } from '../loyalty-picker.js';
import { PointsEditor } from '../points-editor.js';
import { useMembersTabs } from '../tabs.js';

const W = membersWords.card;
const GOAL_MIN = 4;
const GOAL_MAX = 20;
const GOAL_PICKS = [6, 8, 10, 12] as const;
// Centavos; 0 = any order.
const MIN_PICKS = [0, 10_000, 15_000, 25_000, 50_000] as const;
const STATUSES = ['on', 'paused', 'off'] as const satisfies readonly StampCardStatus[];
const OTHER = 'other';
const NO_CAP = 'none';

interface Draft {
  rule: StampRule;
  reward: Reward;
}

/**
 * The Stamp card tab (T60, T200): On, Paused or Off saved at once with Undo; what they win, how many
 * stamps and how they earn one saved together, with the card, its cost and what a change does to members
 * (M9) beside the steps.
 */
export function StampCardScreen() {
  const tabs = useMembersTabs();
  const shop = useShop();
  const cardQuery = useStampCard();
  const storefront = useStorefront(shop.slug);
  const items = useOwnerItems();
  const online = useOnlineStatus();
  // Beside the tabs when the top bar has room; under them otherwise.
  const roomy = useMediaQuery('(min-width: 1280px)');
  const card = cardQuery.data;
  const { pro } = useIsPro();
  const [picked, setPicked] = React.useState<LoyaltyKind | null>(null);
  const gives: LoyaltyKind = card?.points ? 'points' : 'stamps';
  const kind = picked ?? gives;
  const look = storefront.data?.storefront.look;
  const status = card ? (
    <StatusSwitch status={card.status} online={online} points={gives === 'points'} />
  ) : null;

  let body: React.ReactNode;
  if (cardQuery.isPending) body = <EditorSkeleton />;
  else if (cardQuery.isError || !card)
    body = (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(cardQuery.error))}
        retryLabel={membersWords.states.tryAgain}
        onRetry={() => void cardQuery.refetch()}
      />
    );
  else if (kind === 'points')
    // Their photos and prices come with the items, and so do the first prizes.
    body = items.isPending ? (
      <EditorSkeleton />
    ) : (
      <PointsEditor
        key={JSON.stringify(card.points)}
        card={card}
        items={items.data ?? []}
        look={look}
        online={online}
        locked={!pro}
        onCancel={() => setPicked(null)}
      />
    );
  else if (gives === 'points')
    body = (
      <BackToStamps
        card={card}
        online={online}
        preview={
          <Preview draft={{ rule: card.rule, reward: card.reward }} look={look} status="on" />
        }
      />
    );
  else
    body = (
      <StampCardEditor
        // A saved card starts a fresh draft; turning the card on or off keeps the draft.
        key={JSON.stringify({ rule: card.rule, reward: card.reward })}
        card={card}
        items={items.data ?? []}
        itemsReady={!items.isPending}
        look={look}
        online={online}
      />
    );

  return (
    <div className="flex min-h-full flex-col pb-32 md:pb-24">
      <PageHead
        title={words.screens.members.title}
        tabs={tabs}
        actions={
          roomy && status ? (
            <>
              <span className="text-sm font-semibold" aria-hidden="true">
                {gives === 'points' ? pointsWords.pick.points : membersWords.tabs.stampCard}
              </span>
              {status}
            </>
          ) : undefined
        }
      />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-3 md:px-6 md:pt-4">
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />} className="mb-3">
            {membersWords.states.offline}
          </Notice>
        ) : null}
        {roomy ? null : <div className="mb-3 empty:hidden">{status}</div>}
        {card && (pro || card.points) ? <LoyaltyPicker value={kind} onChange={setPicked} /> : null}
        {card?.points && !pro ? (
          <Notice tone="info" icon={<InfoIcon className="size-4" />} className="mb-3">
            {pointsWords.starter}
          </Notice>
        ) : null}
        {body}
      </main>
    </div>
  );
}

function StampCardEditor({
  card,
  items,
  itemsReady,
  look,
  online,
}: {
  card: StampCardSettings;
  items: OwnerItem[];
  itemsReady: boolean;
  look: ShopLook | undefined;
  online: boolean;
}) {
  const saved: Draft = { rule: card.rule, reward: card.reward };
  const [draft, setDraft] = React.useState<Draft>(saved);
  const [serverErrors, setServerErrors] = React.useState<Record<string, string[]>>({});
  // Discard starts the steps over, so an open "Other amount" closes too.
  const [round, setRound] = React.useState(0);
  const save = useSaveStampCard();
  const action = useAsyncAction();
  const dockClearance = useDockClearance();
  const desktop = useFormFactor() === 'desktop';

  const { rule, reward } = draft;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const pickedItem = items.find((i) => i.id === reward.itemId);

  const next = { status: card.status, ...draft };
  const valid =
    !prizeProblems(reward, pickedItem).any && StampCardSettingsSchema.safeParse(next).success;

  const checking = React.useDeferredValue(dirty && valid ? next : null);
  const impact = useStampCardPreview(checking).data;
  const rewardChanged = JSON.stringify(reward) !== JSON.stringify(card.reward);

  const setRule = (patch: Partial<StampRule>) =>
    setDraft((d) => ({ ...d, rule: { ...d.rule, ...patch } }));
  const setReward = (patch: Partial<Reward>) =>
    setDraft((d) => ({ ...d, reward: { ...d.reward, ...patch } }));

  const onSave = async () => {
    setServerErrors({});
    try {
      await action.run(() => save.mutateAsync(next));
      notify({ title: W.savedToast, tone: 'success' });
    } catch (err) {
      if (err instanceof ApiRequestError && err.apiError.fieldErrors)
        setServerErrors(err.apiError.fieldErrors);
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const cost = (
    <CostCard cost={cardCost(rule, prizeWorth(reward, pickedItem))} kind={reward.kind} />
  );

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-5 xl:grid-cols-3">
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:order-last lg:col-span-2 xl:col-span-1">
        <Preview draft={draft} look={look} status={card.status} />
        {impact &&
        (impact.readyNow > 0 ||
          impact.loseReady > 0 ||
          (rewardChanged && impact.pendingClaims > 0)) ? (
          <Notice tone="info" icon={<InfoIcon className="size-4" />}>
            <ul className="flex flex-col gap-1 text-sm">
              {impact.readyNow > 0 ? <li>{W.impactReady(impact.readyNow)}</li> : null}
              {impact.loseReady > 0 ? <li>{W.impactLose(impact.loseReady)}</li> : null}
              {rewardChanged && impact.pendingClaims > 0 ? (
                <li>{W.impactClaims(impact.pendingClaims)}</li>
              ) : null}
            </ul>
          </Notice>
        ) : null}
        {desktop ? cost : null}
      </aside>

      <div key={round} className="flex min-w-0 flex-col gap-4 lg:col-span-3 xl:col-span-2">
        <PrizeStep
          saved={card.reward}
          reward={reward}
          items={items}
          itemsReady={itemsReady}
          online={online}
          serverErrors={serverErrors}
          onChange={setReward}
        />
        <StepCard step={2} title={W.goal} help={W.goalHint}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <NumberField
              value={rule.stampsNeeded}
              min={GOAL_MIN}
              max={GOAL_MAX}
              onValueChange={(value) => {
                if (value === null || Number.isNaN(value)) return;
                setRule({ stampsNeeded: Math.min(GOAL_MAX, Math.max(GOAL_MIN, value)) });
              }}
              className="w-44"
            >
              <NumberFieldGroup className="h-12">
                <NumberFieldDecrement className="h-full w-12" />
                <NumberFieldInput
                  aria-label={W.goal}
                  className="text-2xl font-extrabold tabular-nums md:text-2xl"
                />
                <NumberFieldIncrement className="h-full w-12" />
              </NumberFieldGroup>
            </NumberField>
            <ChoiceChips
              label={W.goalQuick}
              value={String(rule.stampsNeeded)}
              onChange={(value) => setRule({ stampsNeeded: Number(value) })}
              choices={GOAL_PICKS.map((n) => ({
                value: String(n),
                label: n,
                ariaLabel: W.goalPick(n),
              }))}
              className="w-auto"
              itemClassName="min-w-11 tabular-nums"
            />
          </div>
        </StepCard>
        <EarnStep rule={rule} onChange={setRule} />
        {desktop ? null : cost}
      </div>

      <ActionBar
        open={dirty}
        onOpenChange={() => undefined}
        side="bottom"
        sideOffset={dockClearance}
        className="w-11/12 max-w-xl items-center gap-2 border-border/80 bg-card px-3 py-2 text-card-foreground shadow-xl"
      >
        <ActionBarSelection className="border-0 px-0 font-semibold whitespace-nowrap">
          {W.unsaved}
        </ActionBarSelection>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            className="h-11 md:h-9"
            onClick={() => {
              setDraft(saved);
              setServerErrors({});
              setRound((n) => n + 1);
            }}
          >
            {W.discard}
          </Button>
          <AsyncButton
            status={action.status}
            busyLabel={W.saving}
            doneLabel={W.saved}
            disabled={!valid || !online}
            className="h-11 font-semibold md:h-9"
            onClick={() => void onSave()}
          >
            {W.save}
          </AsyncButton>
        </div>
      </ActionBar>
    </div>
  );
}

/** Step 3: the smallest order, how often, and the welcome stamp. */
function EarnStep({
  rule,
  onChange,
}: {
  rule: StampRule;
  onChange: (patch: Partial<StampRule>) => void;
}) {
  const isPick = MIN_PICKS.some((pick) => pick === rule.minOrderTotal);
  const [other, setOther] = React.useState(!isPick);
  const typing = other || !isPick;
  return (
    <StepCard step={3} title={W.earnTitle}>
      <Field>
        <FieldTitle id="card-min-label">{W.minOrder}</FieldTitle>
        <ChoiceChips
          label={W.minOrder}
          labelledBy="card-min-label"
          value={typing ? OTHER : String(rule.minOrderTotal)}
          onChange={(value) => {
            setOther(value === OTHER);
            if (value !== OTHER) onChange({ minOrderTotal: Number(value) });
          }}
          choices={[
            ...MIN_PICKS.map((pick) => ({
              value: String(pick),
              label: pick === 0 ? W.minOrderAny : formatPeso(pick),
            })),
            { value: OTHER, label: W.minOrderOther, className: 'border-dashed' },
          ]}
        />
        {typing ? (
          <div className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
            <FieldLabel htmlFor="card-min">{W.minOrderType}</FieldLabel>
            <PesoInput
              id="card-min"
              value={rule.minOrderTotal}
              placeholder={W.minOrderAny}
              onChange={(minOrderTotal) => onChange({ minOrderTotal })}
              className="sm:w-48"
            />
          </div>
        ) : null}
        <FieldDescription>{W.minOrderHint}</FieldDescription>
      </Field>
      <Field>
        <FieldTitle id="card-cap-label">{W.cap}</FieldTitle>
        <ChoiceChips
          label={W.cap}
          labelledBy="card-cap-label"
          value={rule.period ?? NO_CAP}
          onChange={(value) => {
            const period = STAMP_PERIODS.find((p) => p === value);
            onChange(
              period
                ? { period, maxEarned: rule.maxEarned ?? 1 }
                : { period: null, maxEarned: null },
            );
          }}
          choices={[
            ...STAMP_PERIODS.map((p) => ({
              value: p,
              label: W.capOption(rule.maxEarned ?? 1, p),
            })),
            { value: NO_CAP, label: W.capNone },
          ]}
        />
        <FieldDescription>{W.capHint}</FieldDescription>
      </Field>
      <div className="border-t pt-4">
        <SwitchLine
          id="card-welcome"
          icon={<SparklesIcon className="size-5" />}
          label={W.welcome}
          help={W.welcomeHint}
          checked={rule.welcomeStamps === 1}
          onCheckedChange={(on) => onChange({ welcomeStamps: on ? 1 : 0 })}
        />
      </div>
    </StepCard>
  );
}

/** On, Paused, Off: saved as soon as it is picked, with Undo (T60). */
function StatusSwitch({
  status,
  online,
  points,
}: {
  status: StampCardStatus;
  online: boolean;
  points: boolean;
}) {
  const S = points
    ? { saved: pointsWords.statusSaved, line: pointsWords.status }
    : { saved: W.statusSaved, line: W.statusLine };
  const setStatus = useSetStampCardStatus();
  const change = (to: StampCardStatus, from: StampCardStatus) => {
    setStatus
      .mutateAsync({ status: to })
      .then(() =>
        notify({
          title: S.saved[to],
          description: S.line[to],
          tone: 'success',
          durationMs: 10_000,
          action: {
            label: membersWords.toast.undo,
            onClick: () =>
              void setStatus
                .mutateAsync({ status: from })
                .catch((err: unknown) =>
                  notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                ),
          },
        }),
      )
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <ChoiceChips
      look="segments"
      label={W.statusLabel}
      value={status}
      onChange={(to) => change(to, status)}
      disabled={!online || setStatus.isPending}
      choices={STATUSES.map((s) => ({ value: s, label: W.status[s] }))}
      className="xl:w-64"
    />
  );
}

/** The storefront card as members will see it, in the shop's colours, with a few stamps on it. */
function Preview({
  draft,
  look,
  status,
}: {
  draft: Draft;
  look: ShopLook | undefined;
  status: StampCardStatus;
}) {
  const { rule, reward } = draft;
  const goal = rule.stampsNeeded;
  const stamped = Math.min(3, goal - 1);
  const cap =
    rule.maxEarned !== null && rule.period ? words.rewards.cap(rule.maxEarned, rule.period) : null;
  const ruleLine =
    rule.minOrderTotal > 0
      ? words.rewards.rule(formatPeso(rule.minOrderTotal), cap)
      : words.rewards.ruleNoMin(cap);
  const title =
    reward.kind === 'free_item' && reward.itemId === null
      ? W.yourPrize
      : reward.title.trim() || W.prizeNamePlaceholder;
  const card = (
    <StampCard
      needed={goal}
      stamped={stamped}
      title={W.previewToGo(goal - stamped, title)}
      body={ruleLine}
      progressLabel={membersWords.stampsLabel(stamped, goal)}
      prize={{
        title,
        // A photo just picked shows from the phone's own copy until it is saved (T107).
        photo:
          reward.image?.startsWith('blob:') === true
            ? { avif: '', webp: `${reward.image} 640w`, widths: [640] }
            : imageSources(reward.image, env.VITE_STOREFRONT_URL),
        label: membersWords.panel.prizeLabel,
      }}
      assetOrigin={env.VITE_STOREFRONT_URL}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">{W.previewTitle}</h2>
        {reward.kind === 'custom' && reward.quantityLeft !== null ? (
          <span className="text-sm font-semibold tabular-nums">{W.left(reward.quantityLeft)}</span>
        ) : null}
      </div>
      <div className={status === 'off' ? 'opacity-60' : undefined}>
        <ShopLookTheme look={look}>{card}</ShopLookTheme>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {W.statusLine[status]}
      </p>
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:gap-5 xl:grid-cols-3"
      aria-hidden="true"
    >
      <Skeleton className="h-64 w-full rounded-2xl lg:order-last lg:col-span-2 xl:col-span-1" />
      <div className="flex flex-col gap-4 lg:col-span-3 xl:col-span-2">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}
