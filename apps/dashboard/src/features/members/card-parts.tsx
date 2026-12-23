import type * as React from 'react';
import { HandCoinsIcon } from 'lucide-react';
import { formatPeso, membersWords, type RewardKind } from '@smartapp/core';
import { Label } from '@smartapp/ui/components/label';
import { BigSwitch } from '@smartapp/ui/compositions/big-switch';
import type { CardCost } from '@/app/stamp-card/card-cost';

const W = membersWords.card;

/** One numbered step of the stamp card: the number, what it asks, and a short help beside it. */
export function StepCard({
  step,
  title,
  help,
  children,
}: {
  step: number;
  title: string;
  help?: string | undefined;
  children: React.ReactNode;
}) {
  const id = `card-step-${step}`;
  return (
    <section
      className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5"
      aria-labelledby={id}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-extrabold text-primary"
        >
          {step}
        </span>
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {help ? (
          <p className="w-full text-sm text-muted-foreground sm:ml-auto sm:w-auto">{help}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** A switch with its name and help on the left, across the whole row. */
export function SwitchLine({
  id,
  icon,
  label,
  help,
  checked,
  onCheckedChange,
}: {
  id: string;
  icon?: React.ReactNode;
  label: string;
  help: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      {icon ? (
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-member-soft text-member-soft-foreground"
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="text-sm font-bold">
          {label}
        </Label>
        <p className="text-sm text-muted-foreground">{help}</p>
      </div>
      <BigSwitch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

/** What this card costs you (T200): orders to fill it, what they spend, what the prize is worth. */
export function CostCard({ cost, kind }: { cost: CardCost; kind: RewardKind }) {
  const C = W.cost;
  const worth =
    kind === 'custom' ? C.worthCustom : cost.worth === null ? C.worthNone : formatPeso(cost.worth);
  const rows = [
    [C.orders, String(cost.orders)],
    [C.spend, cost.spend === null ? C.spendAny : formatPeso(cost.spend)],
    [C.worth, worth],
  ] as const;
  // Whole pesos: this is a feel for the size of the gift, not an invoice.
  const back = cost.backPerHundred === null ? null : Math.round(cost.backPerHundred / 100) * 100;
  let line: string | null = null;
  if (cost.spend === null) line = C.noMin;
  else if (kind === 'custom')
    line = cost.tenBackWorth ? C.custom(formatPeso(cost.tenBackWorth)) : null;
  else if (back !== null) line = back === 0 ? C.backTiny : C.back(formatPeso(back));
  return (
    <section
      className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5"
      aria-labelledby="card-cost"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-member-soft text-member-soft-foreground"
        >
          <HandCoinsIcon className="size-5" />
        </span>
        <h2 id="card-cost" className="text-base font-bold">
          {C.title}
        </h2>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right text-base font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {line ? (
        <p className="border-t pt-3 text-sm font-semibold" aria-live="polite">
          {line}
        </p>
      ) : null}
    </section>
  );
}
