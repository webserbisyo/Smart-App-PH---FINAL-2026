'use client';

import { useState } from 'react';
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  GiftIcon,
  TicketPercentIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  formatPeso,
  imageSources,
  pointsShopWords,
  shopErrorWords,
  voucherCode as cleanCode,
  voucherNo,
  voucherProblemOf,
  voucherWords,
  words,
  type Item,
  type MemberVoucher,
  type OrderPayload,
  type Quote,
} from '@smartapp/core';
import { errorCodeOf, useMyVouchers, useTryVoucher } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Spinner } from '@smartapp/ui/components/spinner';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from '@smartapp/ui/lib/utils';
import { PrizePicks, prizesFor, type CheckoutPrizesProps } from './checkout-prizes';

const W = voucherWords;
const P = pointsShopWords;

/** The free item a voucher needs in the basket. */
export interface VoucherGift {
  itemId: string;
  variantId: string;
}

export interface CheckoutVouchersProps {
  slug: string;
  member: boolean;
  items: readonly Item[];
  // The order as it is now, to try a code on.
  payload: OrderPayload | null;
  quote: Quote | undefined;
  loading: boolean;
  code: string | null;
  // Null takes it off; a gift goes in the basket with it.
  onCode: (code: string | null, gift: VoucherGift | null) => void;
  /** A member's prizes in a shop with points (T240): one sheet for both, as an order takes one of them. */
  prizes: CheckoutPrizesProps | null;
}

/** A code to type or a ticket to tap, for one order (T241). */
export function CheckoutVouchers({
  slug,
  member,
  items,
  payload,
  quote,
  loading,
  code,
  onCode,
  prizes,
}: CheckoutVouchersProps) {
  const [open, setOpen] = useState(false);
  const mine = useMyVouchers(slug, { enabled: member }).data ?? [];
  const tryCode = useTryVoucher(slug);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const wins = prizes ? prizesFor(prizes) : [];
  const prize = code === null ? (prizes?.value ?? null) : null;
  const subtotal = quote?.subtotal ?? 0;
  const nameOf = (id: string | undefined) => items.find((i) => i.id === id)?.name ?? null;

  const on = code !== null && quote?.voucher?.code === code ? quote.voucher : null;
  const no = code === null ? null : voucherProblemOf(quote?.problems ?? []);
  const missing = no?.item ?? (prize ? prizes?.missing : null);
  const title = on
    ? on.title
    : (code ?? prize?.title ?? (wins.length > 0 ? W.pickBoth : W.pickTitle));
  const line = on
    ? `${on.code} · ${W.saved(formatPeso(on.amount))}`
    : code !== null
      ? no
        ? voucherNo(no, code, nameOf(no.item?.itemId))
        : loading
          ? W.using
          : ''
      : prize && prizes
        ? P.pick.uses(prize.points, prizes.balance)
        : W.pickLine;
  const Icon = on || prize ? CheckCircle2Icon : no ? TriangleAlertIcon : TicketPercentIcon;

  const close = () => {
    setOpen(false);
    setTyped('');
    setError(null);
  };
  const use = (wanted: string) => {
    if (wanted === '' || !payload || tryCode.isPending) return;
    setTyped(wanted);
    setError(null);
    tryCode
      .mutateAsync({ ...payload, useReward: false, prizeId: null, voucherCode: wanted })
      .then((problem) => {
        // Its free item goes in the basket at once.
        if (problem === null || problem.item) {
          onCode(wanted, problem?.item ?? null);
          close();
        } else setError(voucherNo(problem, wanted));
      })
      .catch((err: unknown) => setError(shopErrorWords(errorCodeOf(err))));
  };

  return (
    <div id="checkout-voucher" className="flex w-full flex-col gap-2">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex min-h-18 w-full items-center gap-3 rounded-3xl bg-member-soft p-4 text-left text-member-soft-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
          <Icon aria-hidden="true" className={on || prize ? 'size-6' : 'size-5'} />
        </span>
        <span aria-live="polite" className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-bold">{title}</span>
          <span className={cn('text-sm', no && 'font-semibold')}>{line}</span>
        </span>
        {code !== null || prize ? (
          <span className="text-sm font-bold underline underline-offset-4">{W.change}</span>
        ) : (
          <ChevronRightIcon aria-hidden="true" className="size-5" />
        )}
      </button>
      {missing ? (
        <Alert role="status">
          <GiftIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {words.checkout.rewardAddItem(
                typeof missing === 'string' ? missing : (nameOf(missing.itemId) ?? ''),
              )}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 rounded-full px-4"
              onClick={() =>
                typeof missing === 'string' ? prizes?.onAddItem() : onCode(code, missing)
              }
            >
              {words.checkout.rewardAddItemButton}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
        title={wins.length > 0 ? W.pickBoth : W.pickTitle}
        description={W.pickOne}
        scroll
      >
        <div className="flex flex-col gap-5">
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="checkout-voucher-code">{W.code}</FieldLabel>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                use(cleanCode(typed));
              }}
            >
              <Input
                id="checkout-voucher-code"
                value={typed}
                placeholder={W.placeholder}
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                maxLength={24}
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setError(null);
                }}
                className="h-12 rounded-xl text-base font-bold tracking-wider uppercase placeholder:font-medium"
              />
              <Button
                type="submit"
                disabled={cleanCode(typed) === '' || tryCode.isPending}
                className="h-12 min-w-20 rounded-xl px-5 font-bold"
              >
                {tryCode.isPending ? <Spinner aria-label={W.using} /> : W.use}
              </Button>
            </form>
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          {mine.length > 0 ? (
            <section aria-labelledby="my-vouchers" className="flex flex-col gap-2.5">
              <h3 id="my-vouchers" className="font-bold">
                {W.yours}
              </h3>
              <ul className="flex flex-col gap-2.5">
                {mine.map((v) => (
                  <TicketRow
                    key={v.id}
                    voucher={v}
                    more={Math.max(0, v.minOrder - subtotal)}
                    picked={v.code === code}
                    busy={tryCode.isPending}
                    onPick={() => {
                      if (v.code !== code) return use(v.code);
                      onCode(null, null);
                      close();
                    }}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {prizes && wins.length > 0 ? (
            <section aria-labelledby="my-prizes" className="flex flex-col gap-2.5">
              <h3 id="my-prizes" className="font-bold">
                {W.yourPrizes}
              </h3>
              <PrizePicks
                prizes={wins}
                balance={prizes.balance}
                value={prize}
                onPick={(next) => {
                  prizes.onChange(next);
                  close();
                }}
              />
            </section>
          ) : null}
          {code !== null || prize ? (
            <ResponsiveDialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-12 w-full rounded-full font-bold"
                onClick={() => {
                  if (code !== null) onCode(null, null);
                  else prizes?.onChange(null);
                  close();
                }}
              >
                {W.none}
              </Button>
            </ResponsiveDialogFooter>
          ) : null}
        </div>
      </ResponsiveDialog>
    </div>
  );
}

function TicketRow({
  voucher: v,
  more,
  picked,
  busy,
  onPick,
}: {
  voucher: MemberVoucher;
  // What the items still need to cost.
  more: number;
  picked: boolean;
  busy: boolean;
  onPick: () => void;
}) {
  const off = more > 0 && !picked;
  return (
    <li>
      <button
        type="button"
        disabled={off || busy}
        aria-pressed={picked}
        onClick={onPick}
        className={cn(
          'flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          picked && 'border-member bg-member-soft',
        )}
      >
        {v.photo ? (
          <ShopImage
            src={imageSources(v.photo)}
            alt=""
            ratio="1:1"
            sizes="56px"
            className={cn('size-14 shrink-0 rounded-xl', off && 'opacity-60')}
          />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'flex size-14 shrink-0 items-center justify-center rounded-xl',
              off ? 'bg-muted text-muted-foreground' : 'bg-member-soft text-member-text',
            )}
          >
            <TicketPercentIcon className="size-6" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{v.title}</span>
          <span className="text-sm text-muted-foreground">
            {off
              ? voucherNo({ code: 'voucher_min', amount: more }, v.code)
              : `${v.code} · ${v.lastDay ? W.until(v.lastDay) : W.noEnd}`}
          </span>
        </span>
        {picked ? (
          <CheckCircle2Icon aria-hidden="true" className="size-6 shrink-0 text-member-text" />
        ) : null}
      </button>
    </li>
  );
}
