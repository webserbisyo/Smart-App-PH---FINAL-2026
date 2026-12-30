import * as React from 'react';
import { CheckIcon, ShieldCheckIcon } from 'lucide-react';
import {
  askWords,
  DISCOUNT_WHY,
  DISCOUNT_WHYS,
  discountOff,
  discountSum,
  discountWords,
  errorWords,
  formatPeso,
  TAKES_CARDS,
  type DiscountInput,
  type DiscountWhy,
  type OwnerOrder,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { errorCodeOf, useAskForYes, type NewOrderDraft } from '@smartapp/data';
import { FieldError } from '@smartapp/ui/components/field';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { AskFlow, type SaleCost } from '@/app/asks/ask-flow';
import { useMoneyRule, useMostAlone } from '@/app/asks/use-money-rule';
import { ChoiceChips } from '@/app/choice-chips';
import { PesoInput } from '@/app/peso-input';
import { useShopKind } from '@/app/shop';
import type { TrackStep } from '@/app/step-track';
import { useOnlineStatus } from '@/app/use-online-status';
import { CardsFields, cardsInput, firstGap, newCards, type CardsDraft } from './discount-cards.js';
import { VoucherPick } from './voucher-pick.js';
import { DISCOUNT_TILES, TILE_LOOK, WHY_ICON, type DiscountTile } from './discount-look.js';

const W = discountWords;
const COLUMNS: Readonly<Record<number, string>> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};
const QUICK = [2_000, 5_000, 10_000, 20_000] as const;
const PICK: TrackStep = { icon: TILE_LOOK.pesos.icon, label: askWords.steps.pick };
const TILE =
  'min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary';

/** A question about pesos off that is still open (T231). */
export type AskingDiscount = NonNullable<NewOrderDraft['asking']>;

export interface DiscountSheetProps {
  open: boolean;
  onClose: () => void;
  // What the items cost after a prize, and the delivery on top.
  cost: SaleCost;
  // What a question is about: an order, or the sale on the screen that is not one yet.
  target: { orderId: string } | { sale: OwnerOrderPayload };
  detail?: OwnerOrder | undefined;
  asking: AskingDiscount | null;
  onAsking: (asking: AskingDiscount | null) => void;
  // Puts it on. A promise when the server has to say yes first.
  onTake: (discount: DiscountInput) => void | Promise<void>;
  // A sale can have a voucher instead (T241); an order that is made already can't.
  onVoucher?: ((code: string) => void) | undefined;
  // The sale is made without internet (T248): the phone works the discount out by itself.
  offline?: boolean;
}

/**
 * The discount somebody at the counter gives (T231). Senior and PWD: the card's number and name, and the law's 20% off
 * that person's own share. Pesos off: how much and why; over the cashier's limit the owner or a manager is asked, in
 * the same window as money that goes back.
 */
export function DiscountSheet(props: DiscountSheetProps) {
  const { open, onClose } = props;
  // Each time it opens it starts empty; kept while the window slides away.
  const [round, setRound] = React.useState(0);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRound((n) => n + 1);
  }
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={W.title}
      scroll
    >
      <DiscountBody key={round} {...props} />
    </ResponsiveDialog>
  );
}

function DiscountBody({
  open,
  onClose,
  cost,
  target,
  detail,
  asking,
  onAsking,
  onTake,
  onVoucher,
  offline = false,
}: DiscountSheetProps) {
  const online = useOnlineStatus() || offline;
  const askForYes = useAskForYes();
  const take = useAsyncAction();
  const cards = TAKES_CARDS[useShopKind()];
  const [tile, setTile] = React.useState<'cards' | 'voucher' | 'pesos'>(
    cards ? 'cards' : onVoucher ? 'voucher' : 'pesos',
  );
  const [holders, setHolders] = React.useState<CardsDraft>(() => newCards('senior'));
  const [amount, setAmount] = React.useState(0);
  const [why, setWhy] = React.useState<DiscountWhy | null>(null);
  const [tried, setTried] = React.useState(false);
  // The question this window shows, kept while the window slides away after it is over.
  const [shown, setShown] = React.useState<{ asking: AskingDiscount; since?: number } | null>(
    asking ? { asking } : null,
  );
  const alone = useMostAlone(open && shown !== null);

  const pesos = tile === 'pesos';
  const draft: DiscountInput | null = !pesos
    ? cardsInput(holders)
    : why && amount > 0
      ? { kind: 'pesos', amount, why, askId: null }
      : null;
  const tooMuch = pesos && amount > cost.items;
  const off = tooMuch
    ? 0
    : draft
      ? discountOff(discountSum(draft), cost.items)
      : pesos
        ? amount
        : 0;
  const rule = useMoneyRule(pesos && !tooMuch ? amount : 0, open && pesos);

  const failed = (err: unknown) => {
    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
  };
  const put = (discount: DiscountInput) => {
    // A sale only carries it until it is made: nothing to wait for.
    if ('sale' in target) {
      void onTake(discount);
      onClose();
      return;
    }
    take
      .run(async () => {
        await onTake(discount);
      })
      .then(onClose)
      .catch(failed);
  };
  const next = () => {
    setTried(true);
    if (!pesos) {
      const gap = firstGap(holders);
      if (gap) {
        document.getElementById(gap)?.focus();
        return;
      }
    }
    if (!draft || tooMuch) return;
    if (draft.kind === 'cards' || !rule.asks) {
      put(draft);
      return;
    }
    askForYes
      .mutateAsync({
        cause: 'discount',
        amount,
        why: draft.why,
        orderId: 'orderId' in target ? target.orderId : null,
        sale: 'sale' in target ? target.sale : null,
      })
      .then((ask) => {
        const started = { askId: ask.id, amount, why: draft.why };
        setShown({ asking: started, since: Date.now() });
        onAsking(started);
      })
      .catch(failed);
  };

  if (shown) {
    const { askId, amount: asked, why: because } = shown.asking;
    const less = alone !== null && alone < asked ? Math.min(alone, cost.items) : 0;
    return (
      <AskFlow
        key={askId}
        askId={askId}
        since={shown.since}
        detail={detail}
        sale={cost}
        first={PICK}
        onAgain={() => {
          setAmount(asked);
          setWhy(because);
          setTile('pesos');
          setShown(null);
          onAsking(null);
        }}
        onClose={onClose}
        onOver={() => {
          onAsking(null);
          onClose();
        }}
        onDone={(ask) => {
          onAsking(null);
          // An order took it off with the yes itself.
          if (ask.order === null) put({ kind: 'pesos', amount: ask.amount, why: because, askId });
          else {
            notify({ title: W.saved(formatPeso(ask.amount)), tone: 'success' });
            onClose();
          }
        }}
        alone={
          less > 0
            ? {
                amount: less,
                onTake: () => {
                  onAsking(null);
                  put({ kind: 'pesos', amount: less, why: because, askId: null });
                },
              }
            : undefined
        }
      />
    );
  }

  const tiles = DISCOUNT_TILES.filter((t) =>
    t === 'voucher' ? onVoucher !== undefined : cards || t === 'pesos',
  );
  const picked: DiscountTile = tile === 'cards' ? (holders.cards[0]?.kind ?? 'senior') : tile;
  const label = pesos
    ? amount === 0 || tooMuch
      ? W.howMuch
      : why === null
        ? W.tellWhy(formatPeso(amount))
        : rule.asks
          ? askWords.askFor(formatPeso(amount))
          : W.take(formatPeso(off))
    : W.take(formatPeso(off));
  const Icon = rule.asks ? ShieldCheckIcon : CheckIcon;
  return (
    <div className="flex flex-col gap-5">
      {tiles.length > 1 ? (
        <ToggleGroup
          value={[picked]}
          onValueChange={(v) => {
            const to = tiles.find((t) => t === v[0]);
            if (!to) return;
            setTried(false);
            if (to === 'pesos' || to === 'voucher') {
              setTile(to);
              return;
            }
            setTile('cards');
            setHolders((h) => ({
              ...h,
              cards: h.cards.map((c, i) => (i === 0 ? { ...c, kind: to } : c)),
            }));
          }}
          aria-label={W.tilesAria}
          spacing={2}
          className={cn('grid w-full', COLUMNS[tiles.length])}
        >
          {tiles.map((t) => {
            const { icon: TileIcon } = TILE_LOOK[t];
            return (
              <ToggleGroupItem key={t} value={t} className={`h-20 ${TILE}`}>
                <TileIcon aria-hidden="true" className="size-6" />
                {W.tiles[t]}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      ) : null}

      {tile === 'voucher' && 'sale' in target && onVoucher ? (
        <VoucherPick
          sale={target.sale}
          items={cost.items}
          onPick={(code) => {
            onVoucher(code);
            onClose();
          }}
        />
      ) : pesos ? (
        <>
          <div className="flex flex-col gap-3">
            <PesoInput
              id="discount-pesos"
              value={amount}
              onChange={setAmount}
              aria-label={W.amount}
              enterKeyHint="done"
              invalid={tooMuch}
              big
            />
            {tooMuch ? <FieldError>{W.tooMuch(formatPeso(cost.items))}</FieldError> : null}
            <ChoiceChips
              label={W.quick}
              value={amount > 0 ? String(amount) : null}
              onChange={(v) => setAmount(Number(v))}
              className="grid grid-cols-4"
              itemClassName="justify-center px-1 font-bold tabular-nums"
              choices={QUICK.map((v) => ({
                value: String(v),
                label: formatPeso(v),
                disabled: v > cost.items,
              }))}
            />
          </div>
          <section className="flex flex-col gap-2">
            <h3 className="text-base font-bold">{W.why}</h3>
            <ToggleGroup
              value={why ? [why] : []}
              onValueChange={(v) => setWhy(DISCOUNT_WHYS.find((r) => r === v[0]) ?? null)}
              aria-label={W.why}
              spacing={2}
              className="grid w-full grid-cols-4"
            >
              {DISCOUNT_WHYS.map((r) => {
                const WhyIcon = WHY_ICON[r];
                return (
                  <ToggleGroupItem key={r} value={r} className={`h-18 ${TILE}`}>
                    <WhyIcon aria-hidden="true" className="size-5" />
                    {DISCOUNT_WHY[r]}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          </section>
        </>
      ) : (
        <CardsFields
          value={holders}
          onChange={(value) => {
            // A new card starts without its mistakes.
            if (value.cards.length > holders.cards.length) setTried(false);
            setHolders(value);
          }}
          tried={tried}
        />
      )}

      {tile === 'voucher' ? null : (
        <ResponsiveDialogFooter>
          <div className="mb-3 flex items-baseline justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-3">
            <span className="text-sm font-semibold">{W.theyPay}</span>
            <span className="flex items-baseline gap-2 tabular-nums">
              {off > 0 ? (
                <s className="text-sm text-muted-foreground">{formatPeso(cost.items + cost.fee)}</s>
              ) : null}
              <span className="text-2xl font-extrabold">
                {formatPeso(cost.items - off + cost.fee)}
              </span>
            </span>
          </div>
          {rule.line ? (
            <p className="flex items-center justify-center gap-1.5 pb-2 text-center text-sm text-muted-foreground">
              {rule.asks ? (
                <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-success-text" />
              )}
              {rule.line}
            </p>
          ) : null}
          <AsyncButton
            type="button"
            status={take.status}
            busyLabel={W.saving}
            doneLabel={W.saved(formatPeso(off))}
            disabled={
              !online || askForYes.isPending || (pesos && (amount === 0 || why === null || tooMuch))
            }
            className="h-12 w-full gap-2 text-base font-bold tabular-nums"
            onClick={next}
          >
            <Icon aria-hidden="true" />
            {label}
          </AsyncButton>
        </ResponsiveDialogFooter>
      )}
    </div>
  );
}
