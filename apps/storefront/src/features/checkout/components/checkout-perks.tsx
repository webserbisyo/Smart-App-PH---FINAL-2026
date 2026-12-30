'use client';

import { useState } from 'react';
import { CheckCircle2Icon, ChevronRightIcon, GiftIcon, TicketPercentIcon } from 'lucide-react';
import { cn } from '@smartapp/ui/lib/utils';
import { formatPeso, imageSources, type Catalog } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { PROTO_VOUCHERS, protoPrizes } from '../../rewards/proto';

export interface Perk {
  id: string;
  title: string;
  line: string;
  photo: string | null;
  kind: 'prize' | 'voucher';
  off: number;
}

/** Prizes and vouchers in one card: one pick for each order, or a code typed in. */
export function CheckoutPerks({
  catalog,
  points,
  subtotal,
  value,
  onChange,
}: {
  catalog: Catalog;
  points: number;
  subtotal: number;
  value: Perk | null;
  onChange: (perk: Perk | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const prizes = protoPrizes(catalog).filter((p) => p.points <= points);
  const perks: (Perk & { need: number })[] = [
    ...prizes.map((p) => ({
      id: p.id,
      title: p.name,
      line: `Uses ${p.points} of your ${points} points`,
      photo: p.photo,
      kind: 'prize' as const,
      off: p.worth,
      need: 0,
    })),
    ...PROTO_VOUCHERS.map((v) => ({
      id: v.code,
      title: v.gives,
      line: `${v.code} · ${v.ends}`,
      photo: null,
      kind: 'voucher' as const,
      off: v.off,
      need: Math.max(0, v.min - subtotal),
    })),
  ];
  const usable = perks.filter((p) => p.need === 0);

  const apply = () => {
    const typed = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const found = perks.find((p) => p.id === typed);
    if (!found) setError(`${typed || 'That code'} isn't a voucher here. Check the letters.`);
    else if (found.need > 0) setError(`${typed} needs ${formatPeso(found.need)} more`);
    else {
      setError(null);
      onChange(found);
      setOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-18 w-full items-center gap-3 rounded-3xl bg-member-soft p-4 text-left text-member-soft-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-member text-member-foreground">
          {value ? (
            <CheckCircle2Icon aria-hidden="true" className="size-6" />
          ) : (
            <TicketPercentIcon aria-hidden="true" className="size-5" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-bold">{value ? value.title : 'Prizes and vouchers'}</span>
          <span className="text-sm">
            {value ? value.line : `${usable.length} you can use on this order`}
          </span>
        </span>
        {value ? (
          <span className="text-sm font-bold underline underline-offset-4">Change</span>
        ) : (
          <ChevronRightIcon aria-hidden="true" className="size-5" />
        )}
      </button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Prizes and vouchers"
        description="Pick one for this order"
        scroll
      >
        <div className="flex flex-col gap-4">
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="voucher-code">Have a code?</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="voucher-code"
                value={code}
                placeholder="SUKI50"
                autoCapitalize="characters"
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError(null);
                }}
                className="h-12 rounded-xl text-base font-bold tracking-wider uppercase"
              />
              <Button type="button" className="h-12 rounded-xl px-5 font-bold" onClick={apply}>
                Apply
              </Button>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <ul className="flex flex-col gap-2.5">
            {perks.map((p) => {
              const on = value?.id === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={p.need > 0}
                    aria-pressed={on}
                    onClick={() => {
                      onChange(on ? null : p);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      on && 'border-member bg-member-soft',
                    )}
                  >
                    {p.photo ? (
                      <ShopImage
                        src={imageSources(p.photo)}
                        alt=""
                        ratio="1:1"
                        sizes="56px"
                        className="size-14 shrink-0 rounded-xl"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-14 shrink-0 items-center justify-center rounded-xl',
                          p.need > 0
                            ? 'bg-muted text-muted-foreground'
                            : 'bg-member-soft text-member-text',
                        )}
                      >
                        {p.kind === 'prize' ? (
                          <GiftIcon className="size-6" />
                        ) : (
                          <TicketPercentIcon className="size-6" />
                        )}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-bold">{p.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {p.need > 0 ? `Add ${formatPeso(p.need)} more to use it` : p.line}
                      </span>
                    </span>
                    {on ? (
                      <CheckCircle2Icon
                        aria-hidden="true"
                        className="size-6 shrink-0 text-member-text"
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {value ? (
            <ResponsiveDialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-12 w-full rounded-full font-bold"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                Use nothing
              </Button>
            </ResponsiveDialogFooter>
          ) : null}
        </div>
      </ResponsiveDialog>
    </>
  );
}
