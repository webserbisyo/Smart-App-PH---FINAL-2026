import * as React from 'react';
import { GiftIcon, UsersIcon, CoinsIcon } from 'lucide-react';
import {
  editorWords,
  errorWords,
  formatPeso,
  imageSources,
  membersWords,
  variantLabel,
  type OwnerItem,
  type StampCardSettings,
  pointsWords,
} from '@smartapp/core';
import {
  errorCodeOf,
  useOwnerItems,
  useSaveStampCard,
  useSetStampCardStatus,
  useStampCard,
  useStampCardPreview,
} from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Spinner } from '@smartapp/ui/components/spinner';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from 'cn';
import { ItemPicker } from '@/app/catalog/item-picker';
import { env } from '@/app/env';
import { useShop } from '@/app/shop';
import { cardCost, freeItemReward, prizeWorth } from '@/app/stamp-card/card-cost';
import { useOnlineStatus } from '@/app/use-online-status';
import { PanelBody, PanelHeading } from './panel-body.js';
import { MoreLink, PanelSaveButton, PanelWaiting, usePanelSave } from './panel-save.js';
import type { LiveHost, PanelProps } from '../panel-types.js';
import { useLiveEdit } from './use-live-edit.js';

const W = editorWords.card;
const M = membersWords.card;
const GOALS = [5, 6, 8, 10, 12] as const;

/** The prize and how many stamps win it (T208), live on Save. How a stamp is earned stays in Members. */
export function StampCardPanel({ phone, live }: PanelProps) {
  const card = useStampCard();
  const items = useOwnerItems();
  if (!card.data || !items.data)
    return (
      <PanelWaiting
        failed={card.isError || items.isError}
        onRetry={() => {
          void card.refetch();
          void items.refetch();
        }}
      />
    );
  if (card.data.points)
    return (
      <PanelBody>
        {card.data.status === 'off' ? <CardOff live={live} card={card.data} /> : null}
        <section className="flex flex-col gap-2 rounded-2xl bg-muted/70 p-3.5">
          <CoinsIcon aria-hidden="true" className="size-6 text-warning-text" />
          <PanelHeading>{pointsWords.editor.title}</PanelHeading>
          <p className="text-sm text-muted-foreground">{pointsWords.editor.body}</p>
          <MoreLink to="/members/stamp-card">{pointsWords.editor.open}</MoreLink>
        </section>
      </PanelBody>
    );
  return <CardFields saved={card.data} items={items.data} phone={phone} live={live} />;
}

function CardFields({
  saved,
  items,
  phone,
  live,
}: {
  saved: StampCardSettings;
  items: OwnerItem[];
  phone: boolean;
  live: LiveHost;
}) {
  const { kind } = useShop();
  const [picking, setPicking] = React.useState(false);
  const [changed, setChanged] = React.useState<StampCardSettings | null>(null);
  const saveCard = useSaveStampCard();
  const panel = usePanelSave('rewards');
  // Turning the card on keeps what is being changed.
  const card = changed ? { ...changed, status: saved.status } : saved;
  const { rule, reward } = card;
  const dirty = JSON.stringify(card) !== JSON.stringify(saved);
  const item = items.find((i) => i.id === reward.itemId);
  // A deleted prize item has to be picked again first.
  const valid = reward.kind !== 'free_item' || item !== undefined;
  const impact = useStampCardPreview(React.useDeferredValue(dirty && valid ? card : null)).data;

  const save = async () => {
    if (!valid) return false;
    const ok = await panel.save(() => saveCard.mutateAsync(card));
    if (ok) {
      live.saved({ stampCard: card });
      setChanged(null);
    }
    return ok;
  };
  useLiveEdit(live, { part: 'rewards', dirty, live: valid ? { stampCard: card } : null, save });

  const cost = cardCost(rule, prizeWorth(reward, item));
  const variant = item?.variants.find((v) => v.id === reward.variantId) ?? item?.variants[0];
  const size = item && variant && item.variants.length > 1 ? variantLabel(variant) : null;
  let line: string = W.custom;
  if (reward.kind === 'discount') line = W.discount;
  else if (reward.kind === 'free_item')
    line = variant ? W.worth(size, formatPeso(variant.price)) : M.itemNeeded;
  const goals = [...new Set([...GOALS, rule.stampsNeeded])].sort((a, b) => a - b);

  let members: string = W.before;
  if (dirty && impact) {
    const lines = [
      impact.readyNow > 0 ? W.ready(impact.readyNow) : null,
      impact.loseReady > 0 ? W.lose(impact.loseReady) : null,
      impact.pendingClaims > 0 && JSON.stringify(reward) !== JSON.stringify(saved.reward)
        ? M.impactClaims(impact.pendingClaims)
        : null,
    ].filter((text) => text !== null);
    members = lines.length > 0 ? lines.join(' ') : W.noChange;
  }

  return (
    <PanelBody
      footer={
        <>
          {phone ? null : <MoreLink to="/members/stamp-card">{W.earn}</MoreLink>}
          <PanelSaveButton
            status={panel.status}
            disabled={!dirty || !valid}
            wide={phone}
            onSave={() => void save()}
          >
            {W.save}
          </PanelSaveButton>
        </>
      }
    >
      {saved.status === 'off' ? <CardOff live={live} card={saved} /> : null}
      <section className="flex flex-col gap-3">
        <PanelHeading>{W.prize}</PanelHeading>
        <div className="flex items-center gap-3 rounded-2xl border p-2.5">
          <span className="block size-16 shrink-0 overflow-hidden rounded-xl">
            {reward.image || item ? (
              <ShopImage
                src={imageSources(reward.image ?? item?.photos[0] ?? null, env.VITE_STOREFRONT_URL)}
                alt=""
                ratio="1:1"
                fallbackText={reward.title}
                sizes="64px"
                assetOrigin={env.VITE_STOREFRONT_URL}
              />
            ) : (
              <span className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                <GiftIcon className="size-6" aria-hidden />
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-sm font-semibold">
              {valid ? reward.title : W.pick}
            </span>
            <span className="block text-sm text-muted-foreground tabular-nums">{line}</span>
          </span>
          <Button
            variant="outline"
            className="h-11 shrink-0 rounded-xl px-3.5 font-semibold md:h-10"
            onClick={() => setPicking(true)}
          >
            {W.change}
          </Button>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <PanelHeading>{W.stamps}</PanelHeading>
        <ToggleGroup
          aria-label={W.stamps}
          value={[String(rule.stampsNeeded)]}
          onValueChange={(value) => {
            const stampsNeeded = goals.find((n) => String(n) === value[0]);
            if (stampsNeeded) setChanged({ ...card, rule: { ...rule, stampsNeeded } });
          }}
          className={cn(
            'grid w-full gap-2',
            goals.length > GOALS.length ? 'grid-cols-6' : 'grid-cols-5',
          )}
        >
          {goals.map((n) => (
            <ToggleGroupItem
              key={n}
              value={String(n)}
              aria-label={M.goalPick(n)}
              className="h-11 min-w-0 rounded-xl border border-border bg-card px-0 text-sm font-semibold tabular-nums hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {n}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>
      <section className="flex flex-col gap-2 rounded-2xl bg-muted/70 p-3.5 text-sm">
        <h3 className="font-bold">{W.cost}</h3>
        <p className="flex justify-between gap-3">
          <span className="text-muted-foreground">
            {W.orders(cost.orders, rule.minOrderTotal > 0 ? formatPeso(rule.minOrderTotal) : null)}
          </span>
          {cost.spend === null ? null : (
            <span className="font-bold tabular-nums">{formatPeso(cost.spend)}</span>
          )}
        </p>
        {cost.worth === null ? null : (
          <p className="flex justify-between gap-3">
            <span className="text-muted-foreground">{W.give}</span>
            <span className="font-bold tabular-nums">{formatPeso(cost.worth)}</span>
          </p>
        )}
      </section>
      <p className="flex gap-2.5 text-sm text-muted-foreground" aria-live="polite">
        <UsersIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        {members}
      </p>
      {phone ? <MoreLink to="/members/stamp-card">{W.earn}</MoreLink> : null}
      <ItemPicker
        open={picking}
        onOpenChange={setPicking}
        kind={kind}
        title={M.pickPrize}
        description={M.pickerHint}
        itemId={item?.id ?? null}
        variantId={variant?.id ?? null}
        withVariants
        actionLabel={M.usePrize}
        onUse={(picked, variantId) =>
          setChanged({
            ...card,
            reward: freeItemReward(picked, variantId, reward, M.freeItemTitle),
          })
        }
      />
    </PanelBody>
  );
}

function CardOff({ live, card }: { live: LiveHost; card: StampCardSettings }) {
  const setStatus = useSetStampCardStatus();
  const online = useOnlineStatus();
  const turnOn = async () => {
    try {
      await setStatus.mutateAsync({ status: 'on' });
      live.saved({ stampCard: { ...card, status: 'on' } });
      notify({ title: W.turnedOn, tone: 'success' });
    } catch (err: unknown) {
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-warning-soft p-3.5 text-sm text-warning-text">
      <p className="font-medium">{card.points ? pointsWords.home.off : W.off}</p>
      <Button
        className="h-11 self-start rounded-xl px-4 font-semibold md:h-10"
        disabled={!online || setStatus.isPending}
        onClick={() => void turnOn()}
      >
        {setStatus.isPending ? <Spinner /> : null}
        {W.turnOn}
      </Button>
    </div>
  );
}
