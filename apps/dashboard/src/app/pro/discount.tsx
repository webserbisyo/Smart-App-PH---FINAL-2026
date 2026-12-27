import * as React from 'react';
import {
  AccessibilityIcon,
  BadgePercentIcon,
  CheckIcon,
  HandHeartIcon,
  ShieldCheckIcon,
  TicketPercentIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cn } from 'cn';
import { ChoiceChips } from '../choice-chips.js';
import { PesoInput } from '../peso-input.js';
import { AskWait } from './ask-wait.js';
import { useMoneyRule } from './limit.js';
import { usePro } from './store.js';
import { findPerson, useMe, usePeople } from './use-pro.js';

const KINDS = ['senior', 'pwd', 'voucher', 'pesos'] as const;
type Kind = (typeof KINDS)[number];

export interface Discount {
  kind: Kind;
  label: string;
  // Percent of the order, or centavos off.
  percent: number;
  off: number;
}

const LOOK: Readonly<Record<Kind, { icon: LucideIcon; label: string; tone: string }>> = {
  senior: { icon: HandHeartIcon, label: 'Senior', tone: 'bg-chart-1/15 text-chart-1' },
  pwd: { icon: AccessibilityIcon, label: 'PWD', tone: 'bg-chart-3/15 text-chart-3' },
  voucher: { icon: TicketPercentIcon, label: 'Voucher', tone: 'bg-chart-5/15 text-chart-5' },
  pesos: { icon: BadgePercentIcon, label: 'Pesos off', tone: 'bg-chart-2/15 text-chart-2' },
};

const VOUCHERS = [
  { code: 'SUKI50', gives: '₱50 off', off: 5_000, percent: 0, min: 30_000 },
  { code: 'PASKO10', gives: '10% off', off: 0, percent: 10, min: 50_000 },
] as const;

export function discountOff(discount: Discount | null, total: number): number {
  if (!discount) return 0;
  const off = discount.percent > 0 ? Math.round((total * discount.percent) / 100) : discount.off;
  return Math.min(total, off);
}

/** Under the total in Charge: one quiet button, or the discount that is on with its amount. */
export function DiscountRow({
  total,
  value,
  onChange,
}: {
  total: number;
  value: Discount | null;
  onChange: (discount: Discount | null) => void;
}) {
  const [open, setOpen] = React.useState(false);
  if (value) {
    const look = LOOK[value.kind];
    return (
      <div className="motion-safe:animate-in motion-safe:zoom-in-95 flex items-center gap-3 rounded-2xl border bg-card p-2 pl-3">
        <span
          aria-hidden="true"
          className={cn('flex size-10 items-center justify-center rounded-xl', look.tone)}
        >
          <look.icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col text-left">
          <span className="text-sm font-bold">{look.label}</span>
          <span className="truncate text-xs text-muted-foreground">{value.label}</span>
        </span>
        <span className="text-lg font-extrabold tabular-nums">
          −{formatPeso(discountOff(value, total))}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Remove the discount"
          onClick={() => onChange(null)}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
    );
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full gap-2 border-dashed font-bold"
        disabled={total === 0}
        onClick={() => setOpen(true)}
      >
        <BadgePercentIcon aria-hidden="true" />
        Add a discount
      </Button>
      <DiscountSheet
        open={open}
        onClose={() => setOpen(false)}
        total={total}
        onPick={(d) => {
          onChange(d);
          setOpen(false);
        }}
      />
    </>
  );
}

function DiscountSheet({
  open,
  onClose,
  total,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  total: number;
  onPick: (discount: Discount) => void;
}) {
  const me = useMe();
  const people = usePeople();
  const ask = usePro((s) => s.ask);
  const addLog = usePro((s) => s.addLog);
  const asks = usePro((s) => s.asks);
  const stopAsk = usePro((s) => s.stopAsk);
  const gaveAlone = usePro((s) => s.gaveAlone);
  const [kind, setKind] = React.useState<Kind>('senior');
  const [idNo, setIdNo] = React.useState('');
  const [code, setCode] = React.useState<string>(VOUCHERS[0].code);
  const [off, setOff] = React.useState(5_000);
  const [askId, setAskId] = React.useState<string | null>(null);
  const mine = asks.find((a) => a.id === askId);
  const voucher = VOUCHERS.find((v) => v.code === code) ?? VOUCHERS[0];

  const made: Discount =
    kind === 'voucher'
      ? {
          kind,
          label: `${voucher.code} · ${voucher.gives}`,
          percent: voucher.percent,
          off: voucher.off,
        }
      : kind === 'pesos'
        ? { kind, label: `Given by ${me.person.first}`, percent: 0, off }
        : { kind, label: `20% off · ID ${idNo}`, percent: 20, off: 0 };
  const amount = discountOff(made, total);
  const rule = useMoneyRule(me.role, me.person.id, amount);
  const mustAsk = kind === 'pesos' && rule.asks;
  const ready =
    kind === 'pesos'
      ? off > 0 && off <= total
      : kind === 'voucher'
        ? total >= voucher.min
        : idNo.trim().length >= 4;

  const reset = () => {
    setAskId(null);
    setIdNo('');
    setKind('senior');
  };
  const close = () => {
    if (askId) stopAsk(askId);
    onClose();
    window.setTimeout(reset, 300);
  };
  const yes = mine?.state === 'yes';

  const save = () => {
    if (mustAsk) {
      setAskId(
        ask({
          kind: 'discount',
          by: me.person.id,
          amount,
          what: `Off an order of ${formatPeso(total)}`,
          photo: null,
          order: null,
          why: 'Special price',
          how: 'Discount',
        }),
      );
      return;
    }
    if (me.role === 'cashier' && kind === 'pesos') gaveAlone(me.person.id, amount);
    addLog({
      who: me.person.id,
      kind: 'discount',
      text: 'gave a discount',
      detail: `${LOOK[kind].label} · ${made.label}`,
      amount,
      photo: null,
      look: false,
    });
    onPick(made);
    window.setTimeout(reset, 300);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => (o ? undefined : close())}
      title="Discount"
      scroll
    >
      {mine && yes ? (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <p className="flex items-center gap-2 rounded-full bg-success-soft py-1.5 pr-4 pl-2 text-sm font-bold text-success-text">
            <DrawnCheckIcon className="size-5" />
            {findPerson(people, mine.answeredBy ?? 'owner').first} said yes
          </p>
          <p className="text-6xl leading-tight font-extrabold tabular-nums">
            −{formatPeso(mine.amount)}
          </p>
          <Button
            type="button"
            className="h-14 w-full gap-2 text-base font-bold"
            onClick={() => {
              onPick(made);
              window.setTimeout(reset, 300);
            }}
          >
            <CheckIcon aria-hidden="true" />
            They pay {formatPeso(total - mine.amount)}
          </Button>
        </div>
      ) : mine ? (
        <AskWait
          ask={mine}
          onStop={() => {
            stopAsk(mine.id);
            setAskId(null);
          }}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <ToggleGroup
            value={[kind]}
            onValueChange={(v) => {
              const next = KINDS.find((k) => k === v[0]);
              if (next) setKind(next);
            }}
            aria-label="What kind"
            spacing={2}
            className="grid w-full grid-cols-4"
          >
            {KINDS.map((k) => {
              const look = LOOK[k];
              return (
                <ToggleGroupItem
                  key={k}
                  value={k}
                  className="h-20 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
                >
                  <look.icon aria-hidden="true" className="size-6" />
                  {look.label}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>

          {kind === 'senior' || kind === 'pwd' ? (
            <Field>
              <FieldLabel htmlFor="discount-id">Number on the ID</FieldLabel>
              <Input
                id="discount-id"
                value={idNo}
                inputMode="numeric"
                autoComplete="off"
                placeholder="1234567"
                className="h-12 text-lg font-bold"
                onChange={(e) => setIdNo(e.target.value.slice(0, 20))}
              />
              <FieldDescription>
                Look at the card first. It is saved with the order.
              </FieldDescription>
            </Field>
          ) : null}
          {kind === 'voucher' ? (
            <ul className="flex flex-col gap-2">
              {VOUCHERS.map((v) => {
                const on = v.code === code;
                const short = total < v.min;
                return (
                  <li key={v.code}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={short}
                      onClick={() => setCode(v.code)}
                      className={cn(
                        'flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                        on && !short && 'border-primary bg-primary-soft',
                      )}
                    >
                      <TicketPercentIcon aria-hidden="true" className="size-6 text-chart-5" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base font-extrabold">{v.gives}</span>
                        <span className="text-sm text-muted-foreground">
                          {short
                            ? `${formatPeso(v.min - total)} more to use it`
                            : `Orders from ${formatPeso(v.min)}`}
                        </span>
                      </span>
                      <span className="rounded-md border border-dashed border-border-strong px-2 py-0.5 text-sm font-extrabold tracking-wider">
                        {v.code}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {kind === 'pesos' ? (
            <div className="flex flex-col gap-3">
              <PesoInput id="discount-pesos" value={off} onChange={setOff} aria-label="Pesos off" />
              <ChoiceChips
                label="Quick amounts"
                value={String(off)}
                onChange={(v) => setOff(Number(v))}
                className="grid grid-cols-4"
                itemClassName="justify-center font-bold"
                choices={[2_000, 5_000, 10_000, 20_000].map((v) => ({
                  value: String(v),
                  label: formatPeso(v),
                }))}
              />
              {rule.line ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
                  {rule.line}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-baseline justify-between rounded-2xl bg-muted/60 px-4 py-3">
            <span className="text-sm font-semibold">They pay</span>
            <span className="flex items-baseline gap-2 tabular-nums">
              <s className="text-sm text-muted-foreground">{formatPeso(total)}</s>
              <span className="text-2xl font-extrabold">{formatPeso(total - amount)}</span>
            </span>
          </div>
          <ResponsiveDialogFooter>
            <Button
              type="button"
              className="h-12 w-full gap-2 text-base font-bold"
              disabled={!ready}
              onClick={save}
            >
              {mustAsk ? <ShieldCheckIcon aria-hidden="true" /> : <CheckIcon aria-hidden="true" />}
              {mustAsk ? `Ask for a yes · ${formatPeso(amount)}` : `Take ${formatPeso(amount)} off`}
            </Button>
          </ResponsiveDialogFooter>
        </div>
      )}
    </ResponsiveDialog>
  );
}
