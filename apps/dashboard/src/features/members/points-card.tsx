import * as React from 'react';
import {
  CheckIcon,
  CoinsIcon,
  GiftIcon,
  PlusIcon,
  StampIcon,
  TicketPercentIcon,
} from 'lucide-react';
import { formatPeso, type OwnerItem } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { Slider } from '@smartapp/ui/components/slider';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { ItemPic } from '@/app/pro/photo';
import { useShop } from '@/app/shop';
import { StepCard } from './card-parts.js';

export type LoyaltyKind = 'stamps' | 'points';

/** Stamps or points: one choice for the whole shop, so customers never have two cards. */
export function LoyaltyPicker({
  value,
  onChange,
}: {
  value: LoyaltyKind;
  onChange: (kind: LoyaltyKind) => void;
}) {
  return (
    <ChoiceChips<LoyaltyKind>
      label="Stamps or points"
      value={value}
      onChange={onChange}
      className="mb-3 grid grid-cols-2 items-stretch md:mb-4 md:max-w-3xl"
      itemClassName="h-auto min-h-18 justify-start gap-3 rounded-2xl p-3 text-left whitespace-normal"
      choices={[
        {
          value: 'stamps',
          label: (
            <>
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-member-soft text-member-text"
              >
                <StampIcon className="size-5" />
              </span>
              <span className="flex flex-col">
                <span className="text-base font-bold">Stamps</span>
                <span className="text-xs font-normal text-muted-foreground">
                  One order, one stamp. Easiest to explain
                </span>
              </span>
            </>
          ),
        },
        {
          value: 'points',
          label: (
            <>
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-highlight/20 text-warning-text"
              >
                <CoinsIcon className="size-5" />
              </span>
              <span className="flex flex-col">
                <span className="text-base font-bold">Points</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Spend more, earn more. They choose the prize
                </span>
              </span>
            </>
          ),
        },
      ]}
    />
  );
}

const EVERY = ['20', '50', '100'] as const;

interface Prize {
  id: string;
  name: string;
  photo: string | null;
  // Centavos it is worth.
  worth: number;
  points: number;
}

/** Points: how they earn, a ladder of prizes, and the card the customer sees with a slider to try it. */
export function PointsEditor({ items }: { items: readonly OwnerItem[] }) {
  const shop = useShop();
  const [every, setEvery] = React.useState<(typeof EVERY)[number]>('50');
  const [changed, setChanged] = React.useState<Readonly<Record<string, number>>>({});
  const [try_, setTry] = React.useState(64);
  const active = items.filter((i) => i.status === 'active');
  const cheap = [...active].sort((a, b) => a.basePrice - b.basePrice);
  const small = cheap[Math.floor(cheap.length * 0.2)];
  const big = cheap[Math.floor(cheap.length * 0.75)];
  const prizes: Prize[] = [
    ...(small
      ? [
          {
            id: small.id,
            name: `Free ${small.name}`,
            photo: small.photos[0] ?? null,
            worth: small.basePrice,
            points: 30,
          },
        ]
      : []),
    { id: 'off', name: '₱100 off', photo: null, worth: 10_000, points: 50 },
    ...(big && big !== small
      ? [
          {
            id: big.id,
            name: `Free ${big.name}`,
            photo: big.photos[0] ?? null,
            worth: big.basePrice,
            points: 100,
          },
        ]
      : []),
  ]
    .map((p) => ({ ...p, points: changed[p.id] ?? p.points }))
    .sort((a, b) => a.points - b.points);
  const next = prizes.find((p) => p.points > try_);
  const top = prizes.at(-1)?.points ?? 100;
  const share = (p: Prize) => (p.worth / (p.points * Number(every) * 100)) * 100;

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-5 xl:grid-cols-3">
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:order-last lg:col-span-2 xl:col-span-1">
        <section
          aria-label="What they see"
          className="flex flex-col gap-4 rounded-3xl bg-member p-5 text-member-foreground"
        >
          <div className="flex items-start justify-between">
            <span className="text-sm font-bold">{shop.name}</span>
            <CoinsIcon aria-hidden="true" className="size-6" />
          </div>
          <p className="text-6xl leading-none font-extrabold tabular-nums">
            {try_}
            <span className="pl-2 text-lg font-bold">points</span>
          </p>
          <div className="relative pt-1 pb-7">
            <span className="block h-3 overflow-hidden rounded-full bg-card/50">
              <span
                style={cssVars({ '--at': `${Math.min(100, (try_ / top) * 100)}%` })}
                className="block h-full w-(--at) rounded-full bg-foreground transition-all duration-base"
              />
            </span>
            {prizes.map((p) => (
              <span
                key={p.id}
                style={cssVars({ '--at': `${(p.points / top) * 100}%` })}
                className="absolute top-0 left-(--at) flex -translate-x-full flex-col items-center gap-0.5 last:-translate-x-full"
              >
                <span
                  className={cn(
                    'flex size-5 items-center justify-center rounded-full ring-2 ring-member',
                    p.points <= try_
                      ? 'bg-foreground text-background'
                      : 'bg-card text-muted-foreground',
                  )}
                >
                  {p.points <= try_ ? (
                    <CheckIcon aria-hidden="true" className="size-3" strokeWidth={4} />
                  ) : null}
                </span>
                <span className="text-xs font-bold tabular-nums">{p.points}</span>
              </span>
            ))}
          </div>
          <p className="rounded-2xl bg-card/60 p-3 text-sm font-bold">
            {next ? `${next.points - try_} more for ${next.name}` : 'Every prize is ready to use'}
          </p>
        </section>
        <label className="flex flex-col gap-2 rounded-2xl border bg-card p-4 text-sm">
          <span className="font-bold">Slide to try it</span>
          <Slider
            aria-label="Try the points"
            value={[try_]}
            min={0}
            max={top}
            onValueChange={(v) => setTry(typeof v === 'number' ? v : (v[0] ?? 0))}
            className="py-2"
          />
          <span className="text-muted-foreground">
            {try_} points is about {formatPeso(try_ * Number(every) * 100)} of orders
          </span>
        </label>
      </aside>
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 xl:col-span-2">
        <StepCard
          step={1}
          title="How do they earn?"
          help="Points come by themselves when an order is Done"
        >
          <ChoiceChips
            label="How do they earn"
            value={every}
            onChange={setEvery}
            className="grid grid-cols-3"
            itemClassName="h-16 flex-col justify-center gap-0 text-base font-extrabold"
            choices={EVERY.map((e) => ({
              value: e,
              label: (
                <>
                  ₱{e}
                  <span className="text-xs font-semibold text-muted-foreground">1 point</span>
                </>
              ),
            }))}
          />
        </StepCard>
        <StepCard
          step={2}
          title="What can they get?"
          help="A small prize soon keeps them coming back"
        >
          <ul className="flex flex-col gap-3">
            {prizes.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-3">
                {p.photo ? (
                  <ItemPic name={p.name} photo={p.photo} width={128} className="size-14" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-14 items-center justify-center rounded-xl bg-highlight/20 text-warning-text"
                  >
                    <TicketPercentIcon className="size-6" />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold">{p.name}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    After {formatPeso(p.points * Number(every) * 100)} · costs you{' '}
                    {share(p).toFixed(1)}% of that
                  </span>
                </span>
                <NumberField
                  value={p.points}
                  min={5}
                  max={500}
                  step={5}
                  onValueChange={(v) => {
                    if (v !== null && !Number.isNaN(v)) setChanged((b) => ({ ...b, [p.id]: v }));
                  }}
                  className="w-36 max-sm:w-full"
                >
                  <NumberFieldGroup className="h-11">
                    <NumberFieldDecrement aria-label={`Fewer points for ${p.name}`} />
                    <NumberFieldInput
                      aria-label={`Points for ${p.name}`}
                      className="text-base font-extrabold"
                    />
                    <NumberFieldIncrement aria-label={`More points for ${p.name}`} />
                  </NumberFieldGroup>
                </NumberField>
              </li>
            ))}
          </ul>
          <Button variant="outline" className="h-12 gap-2 border-dashed font-bold">
            <PlusIcon aria-hidden="true" />
            Add a prize
          </Button>
        </StepCard>
        <p className="flex items-start gap-2.5 rounded-2xl bg-member-soft p-4 text-sm text-member-text">
          <GiftIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          Members keep what they have. When you switch, each stamp becomes the points it was worth.
        </p>
      </div>
    </div>
  );
}
