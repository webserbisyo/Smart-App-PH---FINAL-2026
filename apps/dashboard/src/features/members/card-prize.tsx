import * as React from 'react';
import { GiftIcon, InfoIcon, LayoutGridIcon } from 'lucide-react';
import {
  formatPeso,
  imageSources,
  imageUrl,
  itemPriceLabel,
  membersWords,
  variantLabel,
  vocab,
  type OwnerItem,
  type Reward,
  type RewardKind,
} from '@smartapp/core';
import { useOwnerCategories } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Textarea } from '@smartapp/ui/components/textarea';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { ItemPicker } from '@/app/catalog/item-picker';
import { pickableItems } from '@/app/catalog/picker-items';
import { ChoiceChips } from '@/app/choice-chips';
import { env } from '@/app/env';
import { ImageUploadRow } from '@/app/image-upload-row';
import { Notice } from '@/app/notice';
import { PesoInput } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import { freeItemReward } from '@/app/stamp-card/card-cost';
import { StepCard, SwitchLine } from './card-parts.js';

const W = membersWords.card;
// The order an owner thinks of them: something from the menu first (T200).
const KINDS = ['free_item', 'discount', 'custom'] as const satisfies readonly RewardKind[];
// Centavos.
const OFF_PICKS = [5_000, 10_000, 15_000, 20_000] as const;
const OTHER = 'other';
const PIECES_MAX = 9999;
// A custom prize photo is kept square, like a menu photo (T107).
const PRIZE_SIDE = 1080;

/** What the photo row shows: the photo just picked, or the saved one. */
function prizePhotoSrc(ref: string | null): string | null {
  if (!ref) return null;
  if (/^(blob:|data:|https?:\/\/)/.test(ref)) return ref;
  return imageUrl(ref, 256, env.VITE_STOREFRONT_URL);
}

function heldOf(reward: Reward): number {
  return reward.kind === 'custom' && reward.quantityTotal !== null && reward.quantityLeft !== null
    ? reward.quantityTotal - reward.quantityLeft
    : 0;
}

/** What still stops this prize from being saved. */
export function prizeProblems(reward: Reward, item: OwnerItem | undefined) {
  const amount = reward.kind === 'discount' && !(reward.amount && reward.amount > 0);
  const missing = reward.kind === 'free_item' && !item;
  const title = reward.kind === 'custom' && reward.title.trim() === '';
  return { amount, item: missing, title, any: amount || missing || title };
}

/** Step 1: an item from the menu, peso off, or something else the shop hands over. */
export function PrizeStep({
  saved,
  reward,
  items,
  itemsReady,
  online,
  serverErrors,
  onChange,
}: {
  saved: Reward;
  reward: Reward;
  items: OwnerItem[];
  itemsReady: boolean;
  online: boolean;
  serverErrors: Record<string, string[]>;
  onChange: (patch: Partial<Reward>) => void;
}) {
  const { kind: shopKind } = useShop();
  const catalog = vocab(shopKind).catalog;
  // Each kind keeps what was set for it, so looking at another one loses nothing.
  const drafts = React.useRef<Partial<Record<RewardKind, Reward>>>({ [saved.kind]: saved });

  const pickKind = (kind: RewardKind) => {
    drafts.current[reward.kind] = reward;
    const kept = drafts.current[kind];
    if (kept) return onChange(kept);
    const base: Reward = {
      ...reward,
      kind,
      amount: null,
      itemId: null,
      variantId: null,
      description: null,
      image: null,
      quantityTotal: null,
      quantityLeft: null,
      onePerCustomer: false,
    };
    if (kind === 'discount') {
      const amount = 10_000;
      return onChange({ ...base, amount, title: W.discountTitle(formatPeso(amount)) });
    }
    if (kind === 'free_item') return onChange({ ...base, title: W.itemPlaceholder });
    onChange({ ...base, title: '' });
  };

  return (
    <StepCard step={1} title={W.rewardTitle}>
      <ChoiceChips
        look="segments"
        label={W.rewardLabel}
        value={reward.kind}
        onChange={pickKind}
        choices={KINDS.map((kind) => ({ value: kind, label: W.kind[kind](catalog) }))}
        itemClassName="flex-auto px-2 sm:flex-1 sm:px-3"
      />
      {reward.kind === 'free_item' ? (
        <ItemPrize
          reward={reward}
          items={items}
          itemsReady={itemsReady}
          catalog={catalog}
          onChange={onChange}
        />
      ) : null}
      {reward.kind === 'discount' ? <PesoOff reward={reward} onChange={onChange} /> : null}
      {reward.kind === 'custom' ? (
        <CustomPrize
          saved={saved}
          reward={reward}
          online={online}
          piecesError={serverErrors.quantityTotal?.[0]}
          onChange={onChange}
        />
      ) : null}
    </StepCard>
  );
}

/** The free item as a big row with its photo; the picker changes it, the chips change its size. */
function ItemPrize({
  reward,
  items,
  itemsReady,
  catalog,
  onChange,
}: {
  reward: Reward;
  items: OwnerItem[];
  itemsReady: boolean;
  catalog: string;
  onChange: (patch: Partial<Reward>) => void;
}) {
  const { kind: shopKind } = useShop();
  const [picking, setPicking] = React.useState(false);
  const categories = useOwnerCategories().data ?? [];
  const item = items.find((i) => i.id === reward.itemId);
  if (!itemsReady) return <Skeleton className="h-24 w-full rounded-xl" />;
  if (!item && pickableItems(items).length === 0)
    return (
      <Notice tone="warning" icon={<InfoIcon className="size-4" />}>
        {W.noItems(catalog)}
      </Notice>
    );
  const category = categories.find((c) => c.id === item?.categoryId);
  const variant = item?.variants.find((v) => v.id === reward.variantId) ?? item?.variants[0];
  const [axis, second] = item?.axes ?? [];
  const use = (picked: OwnerItem, variantId: string | null) =>
    onChange(freeItemReward(picked, variantId, reward, W.freeItemTitle));
  return (
    <>
      <div className="flex flex-col gap-3 rounded-2xl bg-muted/60 p-2.5 sm:flex-row sm:items-center sm:pr-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="block size-20 shrink-0 overflow-hidden rounded-xl">
            {item ? (
              <ShopImage
                src={imageSources(item.photos[0] ?? null, env.VITE_STOREFRONT_URL)}
                alt=""
                ratio="1:1"
                fallbackIcon={category?.icon}
                fallbackText={item.name}
                sizes="80px"
                assetOrigin={env.VITE_STOREFRONT_URL}
              />
            ) : (
              <span className="flex size-full items-center justify-center border border-dashed border-border-strong bg-card text-muted-foreground">
                <GiftIcon className="size-7" aria-hidden="true" />
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-lg leading-snug font-bold">
              {item?.name ?? W.itemPlaceholder}
            </span>
            {item ? (
              <span className="block truncate text-sm text-muted-foreground tabular-nums">
                {[category?.name, variant ? formatPeso(variant.price) : itemPriceLabel(item)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            ) : (
              <span className="block text-sm text-muted-foreground">{W.itemNeeded}</span>
            )}
          </span>
        </div>
        <Button
          type="button"
          className="h-11 gap-2 px-4 text-base font-bold"
          onClick={() => setPicking(true)}
        >
          <LayoutGridIcon aria-hidden="true" />
          {item ? W.changePrize : W.pickPrize}
        </Button>
      </div>
      {item && variant && item.variants.length > 1 ? (
        <Field>
          <FieldTitle id="reward-variant-label">
            {W.whichFree(axis && !second ? axis.name : null)}
          </FieldTitle>
          <ChoiceChips
            label={W.whichFree(null)}
            labelledBy="reward-variant-label"
            value={variant.id}
            onChange={(id) => use(item, id)}
            choices={item.variants.map((v) => ({
              value: v.id,
              label: (
                <>
                  {variantLabel(v)}
                  <span className="tabular-nums">{formatPeso(v.price)}</span>
                </>
              ),
            }))}
          />
        </Field>
      ) : null}
      <p className="text-sm text-muted-foreground">{W.itemGuard(catalog)}</p>
      <ItemPicker
        open={picking}
        onOpenChange={setPicking}
        kind={shopKind}
        title={W.pickPrize}
        description={W.pickerHint}
        itemId={item?.id ?? null}
        variantId={variant?.id ?? null}
        withVariants
        actionLabel={W.usePrize}
        onUse={use}
      />
    </>
  );
}

function PesoOff({
  reward,
  onChange,
}: {
  reward: Reward;
  onChange: (patch: Partial<Reward>) => void;
}) {
  const amount = reward.amount ?? 0;
  const isPick = OFF_PICKS.some((pick) => pick === amount);
  const [other, setOther] = React.useState(!isPick);
  const typing = other || !isPick;
  const missing = amount <= 0;
  const set = (next: number) =>
    onChange({ amount: next, title: W.discountTitle(formatPeso(next)) });
  return (
    <Field data-invalid={missing || undefined}>
      <FieldTitle id="reward-amount-label">{W.amount}</FieldTitle>
      <ChoiceChips
        label={W.amount}
        labelledBy="reward-amount-label"
        value={typing ? OTHER : String(amount)}
        onChange={(value) => {
          setOther(value === OTHER);
          if (value !== OTHER) set(Number(value));
        }}
        choices={[
          ...OFF_PICKS.map((pick) => ({ value: String(pick), label: formatPeso(pick) })),
          { value: OTHER, label: W.amountOther, className: 'border-dashed' },
        ]}
      />
      {typing ? (
        <div className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
          <FieldLabel htmlFor="reward-amount">{W.amountType}</FieldLabel>
          <PesoInput
            id="reward-amount"
            value={amount}
            invalid={missing}
            onChange={set}
            className="sm:w-48"
          />
          {missing ? <FieldError>{W.amountNeeded}</FieldError> : null}
        </div>
      ) : null}
    </Field>
  );
}

/** A thing the shop hands over: name, details, photo, limited pieces and one per customer (S26, T107). */
function CustomPrize({
  saved,
  reward,
  online,
  piecesError,
  onChange,
}: {
  saved: Reward;
  reward: Reward;
  online: boolean;
  piecesError: string | undefined;
  onChange: (patch: Partial<Reward>) => void;
}) {
  const held = heldOf(saved);
  const missing = reward.title.trim() === '';
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{W.customHint}</p>
      <Field data-invalid={missing || undefined}>
        <FieldLabel htmlFor="reward-name">{W.prizeName}</FieldLabel>
        <Input
          id="reward-name"
          value={reward.title}
          maxLength={60}
          placeholder={W.prizeNamePlaceholder}
          onChange={(e) => onChange({ title: e.target.value })}
          className="h-11 text-base md:h-9 md:text-sm"
        />
        {missing ? <FieldError>{W.prizeNameNeeded}</FieldError> : null}
      </Field>
      <Field>
        <FieldLabel htmlFor="reward-body">{W.prizeBody}</FieldLabel>
        <Textarea
          id="reward-body"
          value={reward.description ?? ''}
          maxLength={200}
          rows={2}
          placeholder={W.prizeBodyPlaceholder}
          onChange={(e) => onChange({ description: e.target.value || null })}
          className="text-base md:text-sm"
        />
      </Field>
      <ImageUploadRow
        id="reward-photo"
        kind="item"
        maxSide={PRIZE_SIDE}
        label={W.prizePhoto}
        help={W.prizePhotoHelp}
        pickLabel={W.prizePhotoPick}
        src={prizePhotoSrc(reward.image)}
        shape="rounded"
        crop={{ aspect: 1, side: PRIZE_SIDE, minSide: 400 }}
        frame={{ shape: 'square', minSide: 400 }}
        disabled={!online}
        onUploaded={(upload) => onChange({ image: upload.sample ? upload.preview : upload.ref })}
        onRemove={() => onChange({ image: null })}
      />
      <SwitchLine
        id="reward-limited"
        label={W.limited}
        help={W.limitedHint}
        checked={reward.quantityTotal !== null}
        onCheckedChange={(on) => {
          const total = Math.max(held, saved.quantityTotal ?? 20);
          onChange(
            on
              ? { quantityTotal: total, quantityLeft: total - held }
              : { quantityTotal: null, quantityLeft: null },
          );
        }}
      />
      {reward.quantityTotal !== null ? (
        <Field data-invalid={piecesError ? true : undefined}>
          <FieldLabel htmlFor="reward-pieces">{W.pieces}</FieldLabel>
          <NumberField
            id="reward-pieces"
            value={reward.quantityTotal}
            min={Math.max(1, held)}
            max={PIECES_MAX}
            onValueChange={(value) => {
              if (value === null || Number.isNaN(value)) return;
              const total = Math.min(PIECES_MAX, Math.max(1, held, value));
              onChange({ quantityTotal: total, quantityLeft: total - held });
            }}
            className="w-44"
          >
            <NumberFieldGroup className="h-11 md:h-9">
              <NumberFieldDecrement className="h-full" />
              <NumberFieldInput className="text-base font-semibold tabular-nums" />
              <NumberFieldIncrement className="h-full" />
            </NumberFieldGroup>
          </NumberField>
          <FieldDescription>{W.piecesHeld(held)}</FieldDescription>
          {piecesError ? <FieldError>{piecesError}</FieldError> : null}
        </Field>
      ) : null}
      <SwitchLine
        id="reward-one"
        label={W.onePerCustomer}
        help={W.onePerCustomerHint}
        checked={reward.onePerCustomer}
        onCheckedChange={(onePerCustomer) => onChange({ onePerCustomer })}
      />
    </div>
  );
}
