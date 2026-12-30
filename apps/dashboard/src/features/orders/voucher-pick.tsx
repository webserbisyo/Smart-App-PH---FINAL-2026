import * as React from 'react';
import { ChevronRightIcon } from 'lucide-react';
import {
  errorWords,
  formatPeso,
  imageSources,
  ownerVoucherWords,
  voucherCode,
  voucherNo,
  voucherWords,
  type OwnerOrderPayload,
} from '@smartapp/core';
import { errorCodeOf, useCheckVoucher, useOwnerItems, useReadyVouchers } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Spinner } from '@smartapp/ui/components/spinner';
import { VOUCHER_LOOK } from '@smartapp/ui/compositions/voucher-ticket';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { cn } from 'cn';
import { env } from '@/app/env';
import { useShop } from '@/app/shop';

const W = ownerVoucherWords;

/** A voucher for the sale on the screen (T241): type the customer's code, or tap one that is on. */
export function VoucherPick({
  sale,
  items,
  onPick,
}: {
  sale: OwnerOrderPayload;
  // What the items cost, for the ones that need more.
  items: number;
  onPick: (code: string) => void;
}) {
  const ready = useReadyVouchers({ enabled: true });
  const check = useCheckVoucher(useShop().slug);
  const menu = useOwnerItems().data;
  const nameOf = (id: string | undefined) => menu?.find((i) => i.id === id)?.name ?? null;
  const [typed, setTyped] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const code = voucherCode(typed);

  const use = (wanted: string) => {
    if (wanted === '' || check.isPending) return;
    setTyped(wanted);
    setError(null);
    check
      .mutateAsync({ ...sale, discount: null, voucherCode: wanted })
      .then((no) => {
        // Who the customer is can still be told after: the row under the total asks for it.
        if (no === null || no.code === 'voucher_who' || no.code === 'voucher_members')
          onPick(wanted);
        else setError(voucherNo(no, wanted, nameOf(no.item?.itemId), true));
      })
      .catch((err: unknown) => setError(errorWords(errorCodeOf(err))));
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor="voucher-code">{W.counterCode}</FieldLabel>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            use(code);
          }}
        >
          <Input
            id="voucher-code"
            value={typed}
            placeholder={voucherWords.placeholder}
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
            className="h-12 text-lg font-extrabold tracking-wider uppercase placeholder:font-semibold"
          />
          <Button
            type="submit"
            className="h-12 min-w-20 font-bold"
            disabled={code === '' || check.isPending}
          >
            {check.isPending ? <Spinner /> : W.counterUse}
          </Button>
        </form>
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {ready.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </div>
      ) : (ready.data ?? []).length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {ready.isError ? errorWords(errorCodeOf(ready.error)) : W.counterNone}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ready.data?.map((v) => {
            const more = Math.max(0, v.minOrder - items);
            const { icon: Icon, soft } = VOUCHER_LOOK[v.gives.kind];
            return (
              <li key={v.id}>
                <button
                  type="button"
                  disabled={more > 0 || check.isPending}
                  onClick={() => use(v.code)}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card p-2.5 pr-3 text-left transition-colors outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
                >
                  {v.photo ? (
                    <ShopImage
                      src={imageSources(v.photo, env.VITE_STOREFRONT_URL)}
                      alt=""
                      ratio="1:1"
                      sizes="44px"
                      className="size-11 shrink-0 rounded-xl"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-xl',
                        soft,
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-extrabold">{v.title}</span>
                    <span className="text-sm text-muted-foreground">
                      {more > 0
                        ? W.counterMore(formatPeso(more))
                        : v.minOrder > 0
                          ? voucherWords.from(formatPeso(v.minOrder))
                          : voucherWords.anyOrder}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-md border border-dashed border-border-strong px-2 py-0.5 text-sm font-extrabold tracking-wider">
                    {v.code}
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
