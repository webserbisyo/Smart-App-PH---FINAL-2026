import * as React from 'react';
import { LockIcon, TicketPercentIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  imageSources,
  mostItCosts,
  ownerVoucherWords,
  variantLabel,
  voucherCode,
  voucherWords,
  VOUCHER_CODE_MAX,
  VOUCHER_KINDS,
  VOUCHER_WHO,
  type OwnerItem,
} from '@smartapp/core';
import { errorCodeOf, useOwnerSettings, useSaveVoucher } from '@smartapp/data';
import { Input } from '@smartapp/ui/components/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { VoucherTicket, VOUCHER_LOOK } from '@smartapp/ui/compositions/voucher-ticket';
import { ItemPicker } from '@/app/catalog/item-picker';
import { ChoiceChips } from '@/app/choice-chips';
import { Notice } from '@/app/notice';
import { PesoInput } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import {
  givesOf,
  inputOf,
  lastDayIn,
  MIN_PICKS,
  MOST_PICKS,
  PERCENT_PICKS,
  PESO_PICKS,
  TOTAL_PICKS,
  voucherProblems,
  type VoucherDraft,
  type VoucherField,
} from './voucher-draft.js';
import { env } from '@/app/env';
import { ticketOfDraft } from './voucher-look.js';

const W = ownerVoucherWords;
const OTHER = 'other';
const NONE = 'none';

/** Make or change a voucher: the ticket on top changes with every tap, so the owner sees what the customer gets. */
export function VoucherMaker({
  draft,
  items,
  onClose,
}: {
  draft: VoucherDraft | null;
  items: readonly OwnerItem[];
  onClose: () => void;
}) {
  // The window keeps its last content while it closes.
  const [last, setLast] = React.useState(draft);
  if (draft && draft !== last) setLast(draft);
  return (
    <ResponsiveDialog
      open={draft !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={last?.id ? W.changeTitle(last.code) : W.makeTitle}
      description={W.makeLine}
      scroll
    >
      {last ? (
        <Maker key={last.id ?? last.code} start={last} items={items} onClose={onClose} />
      ) : null}
    </ResponsiveDialog>
  );
}

function Maker({
  start,
  items,
  onClose,
}: {
  start: VoucherDraft;
  items: readonly OwnerItem[];
  onClose: () => void;
}) {
  const [d, setDraft] = React.useState(start);
  const [tried, setTried] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const save = useSaveVoucher();
  const saving = useAsyncAction();
  const delivery = useOwnerSettings().data?.delivery;
  const set = (patch: Partial<VoucherDraft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    setError(null);
  };
  const locked = d.used > 0;
  const wrong = voucherProblems(d);
  const say = (field: VoucherField, text: string) =>
    tried && wrong.includes(field) ? (
      <p role="alert" className="text-sm font-semibold text-destructive-text">
        {text}
      </p>
    ) : null;
  const gives = givesOf(d);
  const size = items
    .find((i) => i.id === d.item?.itemId)
    ?.variants.find((v) => v.id === d.item?.variantId);
  const cost =
    gives &&
    mostItCosts({ gives, totalMax: d.totalMax }, d.used, {
      item: size?.price ?? 0,
      delivery: Math.max(
        0,
        ...(delivery?.distance ?? []).map((r) => r.fee),
        ...(delivery?.zones ?? []).map((z) => z.fee),
      ),
    });

  const submit = async () => {
    const input = inputOf(d);
    if (!input) {
      setTried(true);
      return;
    }
    try {
      await saving.run(() => save.mutateAsync({ id: d.id, input }));
      notify(
        d.id
          ? { title: W.saved, tone: 'success' }
          : { title: W.isReady(input.code), description: W.makeLine, tone: 'success' },
      );
      onClose();
    } catch (err) {
      setError(errorWords(errorCodeOf(err)));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <VoucherTicket {...ticketOfDraft(d, items)} />
      {locked ? (
        <Notice tone="info" icon={<LockIcon />}>
          {W.locked}
        </Notice>
      ) : null}
      {locked ? null : (
        <>
          <Part title={W.gives}>
            <ToggleGroup
              value={[d.kind]}
              onValueChange={(v) => {
                const kind = VOUCHER_KINDS.find((k) => k === v[0]);
                if (kind) set({ kind });
              }}
              aria-label={W.gives}
              spacing={2}
              className="grid w-full grid-cols-4"
            >
              {VOUCHER_KINDS.map((k) => {
                const { icon: Icon } = VOUCHER_LOOK[k];
                return (
                  <ToggleGroupItem
                    key={k}
                    value={k}
                    className="h-20 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
                  >
                    <Icon aria-hidden="true" className="size-6" />
                    {W.kinds[k]}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </Part>
          {d.kind === 'pesos' ? (
            <Part title={W.amount}>
              <PesoPick
                key="pesos"
                label={W.amount}
                picks={PESO_PICKS}
                value={d.pesos}
                onChange={(pesos) => set({ pesos })}
              />
              {say('gives', W.errors.amount)}
            </Part>
          ) : null}
          {d.kind === 'percent' ? (
            <>
              <Part title={W.percent}>
                <NumberPick
                  label={W.percent}
                  picks={PERCENT_PICKS}
                  word={(n) => `${n}%`}
                  after="%"
                  most={100}
                  value={d.percent}
                  onChange={(percent) => set({ percent })}
                />
                {d.percent < 1 || d.percent > 100 ? say('gives', W.errors.percent) : null}
              </Part>
              <Part title={W.most}>
                <PesoPick
                  key="most"
                  label={W.most}
                  picks={MOST_PICKS}
                  value={d.most}
                  onChange={(most) => set({ most })}
                />
                {d.most < 100 ? say('gives', W.errors.amount) : null}
              </Part>
            </>
          ) : null}
          {d.kind === 'item' ? (
            <Part title={W.item}>
              <FreeItem value={d.item} items={items} onChange={(item) => set({ item })} />
              {say('gives', W.errors.item)}
            </Part>
          ) : null}
          {d.kind === 'delivery' ? (
            <p className="text-sm text-muted-foreground">{W.delivery}</p>
          ) : null}
          <Part title={W.who}>
            <ChoiceChips
              label={W.who}
              value={d.who}
              onChange={(who) => set({ who, ...(who === 'first' ? { eachMax: 1 } : {}) })}
              choices={VOUCHER_WHO.map((w) => ({ value: w, label: voucherWords.who[w] }))}
            />
          </Part>
          {d.who === 'first' ? null : (
            <Part title={W.each}>
              <ChoiceChips
                label={W.each}
                value={d.eachMax === null ? 'many' : 'once'}
                onChange={(each) => set({ eachMax: each === 'once' ? 1 : null })}
                choices={[
                  { value: 'once', label: W.eachOptions.once },
                  { value: 'many', label: W.eachOptions.many },
                ]}
              />
            </Part>
          )}
          <Part title={W.min}>
            <PesoPick
              label={W.min}
              picks={MIN_PICKS}
              zero={W.minAny}
              value={d.minOrder}
              onChange={(minOrder) => set({ minOrder })}
            />
          </Part>
        </>
      )}
      <Part title={W.total}>
        <NumberPick
          label={W.total}
          picks={TOTAL_PICKS}
          word={String}
          most={100_000}
          none={W.totalAny}
          value={d.totalMax}
          onChange={(totalMax) => set({ totalMax })}
          onNone={() => set({ totalMax: null })}
        />
        {say('total', d.used > 0 ? W.errors.totalUsed(d.used) : W.errors.total)}
      </Part>
      <Part title={W.last}>
        <LastDay value={d.lastDay} onChange={(lastDay) => set({ lastDay })} />
        {say('day', W.errors.day)}
      </Part>
      {locked ? null : (
        <Part title={W.code} htmlFor="new-voucher-code">
          <Input
            id="new-voucher-code"
            value={d.code}
            placeholder={voucherWords.placeholder}
            onChange={(e) => set({ code: voucherCode(e.target.value).slice(0, VOUCHER_CODE_MAX) })}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={tried && wrong.includes('code') ? true : undefined}
            className="h-12 text-lg font-extrabold tracking-wider placeholder:font-semibold"
          />
          {say('code', W.errors.code) ?? (
            <p className="text-sm text-muted-foreground">{W.codeHint}</p>
          )}
        </Part>
      )}
      <ResponsiveDialogFooter>
        {error ? (
          <p role="alert" className="pb-1 text-sm font-semibold text-destructive-text">
            {error}
          </p>
        ) : gives ? (
          <p className="pb-1 text-center text-sm font-semibold text-balance">
            {cost === null ? W.noEndCost : W.mostItCosts(formatPeso(cost))}
          </p>
        ) : null}
        <AsyncButton
          className="h-12 w-full gap-2 text-base font-bold"
          status={saving.status}
          busyLabel={W.saving}
          doneLabel={W.saved}
          onClick={() => void submit()}
        >
          <TicketPercentIcon aria-hidden="true" />
          {d.id ? W.saveChange : W.save}
        </AsyncButton>
      </ResponsiveDialogFooter>
    </div>
  );
}

function Part({
  title,
  htmlFor,
  children,
}: {
  title: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  const heading = 'text-base font-bold';
  return (
    <section className="flex flex-col gap-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={heading}>
          {title}
        </label>
      ) : (
        <h3 className={heading}>{title}</h3>
      )}
      {children}
    </section>
  );
}

/** Three amounts to tap, or any other to type. */
function PesoPick({
  label,
  picks,
  zero,
  value,
  onChange,
}: {
  label: string;
  picks: readonly number[];
  // The word for ₱0, when nothing is an answer.
  zero?: string;
  value: number;
  onChange: (centavos: number) => void;
}) {
  const [other, setOther] = React.useState(!picks.includes(value));
  return (
    <>
      <ChoiceChips
        label={label}
        value={other ? OTHER : String(value)}
        onChange={(v) => {
          setOther(v === OTHER);
          if (v !== OTHER) onChange(Number(v));
        }}
        choices={[
          ...picks.map((p) => ({
            value: String(p),
            label: p === 0 && zero ? zero : formatPeso(p),
          })),
          { value: OTHER, label: W.other },
        ]}
      />
      {other ? <PesoInput aria-label={label} value={value} onChange={onChange} /> : null}
    </>
  );
}

function NumberPick({
  label,
  picks,
  word,
  after,
  most,
  none,
  value,
  onChange,
  onNone,
}: {
  label: string;
  picks: readonly number[];
  word: (n: number) => string;
  after?: string;
  most: number;
  // The word for no number at all.
  none?: string;
  value: number | null;
  onChange: (n: number) => void;
  onNone?: () => void;
}) {
  const [other, setOther] = React.useState(value !== null && !picks.includes(value));
  return (
    <>
      <ChoiceChips
        label={label}
        value={other ? OTHER : value === null ? NONE : String(value)}
        onChange={(v) => {
          setOther(v === OTHER);
          if (v === NONE) onNone?.();
          else if (v !== OTHER) onChange(Number(v));
          else if (value === null) onChange(picks[0] ?? 1);
        }}
        choices={[
          ...picks.map((p) => ({ value: String(p), label: word(p) })),
          ...(none ? [{ value: NONE, label: none }] : []),
          { value: OTHER, label: W.other },
        ]}
      />
      {other ? (
        <InputGroup className="h-11 bg-card md:h-9">
          <InputGroupInput
            aria-label={label}
            inputMode="numeric"
            autoComplete="off"
            value={value ? String(value) : ''}
            onChange={(e) =>
              onChange(Math.min(most, Number(e.target.value.replace(/\D/g, '').slice(0, 6))))
            }
          />
          {after ? <InputGroupAddon align="inline-end">{after}</InputGroupAddon> : null}
        </InputGroup>
      ) : null}
    </>
  );
}

function LastDay({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (day: string | null) => void;
}) {
  const week = lastDayIn(7);
  const month = lastDayIn(30);
  const [pick, setPick] = React.useState(value !== null && value !== week && value !== month);
  return (
    <>
      <ChoiceChips
        label={W.last}
        value={pick ? OTHER : (value ?? NONE)}
        onChange={(v) => {
          setPick(v === OTHER);
          if (v === NONE) onChange(null);
          else if (v !== OTHER) onChange(v);
          else if (value === null) onChange(month);
        }}
        choices={[
          { value: week, label: W.lastWeek },
          { value: month, label: W.lastMonth },
          { value: NONE, label: W.lastNone },
          { value: OTHER, label: W.lastPick },
        ]}
      />
      {pick ? (
        <Input
          type="date"
          aria-label={W.lastPick}
          min={lastDayIn(0)}
          value={value ?? ''}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          className="h-11 md:h-9"
        />
      ) : null}
    </>
  );
}

function FreeItem({
  value,
  items,
  onChange,
}: {
  value: VoucherDraft['item'];
  items: readonly OwnerItem[];
  onChange: (item: VoucherDraft['item']) => void;
}) {
  const { kind } = useShop();
  const [open, setOpen] = React.useState(false);
  const item = items.find((i) => i.id === value?.itemId);
  const variant = item?.variants.find((v) => v.id === value?.variantId);
  const photo = item?.photos[0];
  const size = variant ? variantLabel(variant) : null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card p-2.5 pr-4 text-left transition-colors outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ShopImage
          src={photo ? imageSources(photo, env.VITE_STOREFRONT_URL) : null}
          alt=""
          fallbackText={item?.name ?? W.kinds.item}
          ratio="1:1"
          sizes="48px"
          className="size-12 shrink-0 rounded-xl"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold">{item?.name ?? W.errors.item}</span>
          {variant ? (
            <span className="truncate text-sm text-muted-foreground tabular-nums">
              {[size, formatPeso(variant.price)].filter(Boolean).join(' · ')}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 text-sm font-bold text-primary">{item ? W.change : W.pick}</span>
      </button>
      <ItemPicker
        open={open}
        onOpenChange={setOpen}
        kind={kind}
        title={W.item}
        itemId={value?.itemId ?? null}
        variantId={value?.variantId ?? null}
        withVariants
        actionLabel={W.useItem}
        onUse={(picked, variantId) => {
          const id = variantId ?? picked.variants[0]?.id;
          if (id) onChange({ itemId: picked.id, variantId: id });
          setOpen(false);
        }}
      />
    </>
  );
}
