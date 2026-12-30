import {
  BikeIcon,
  PiggyBankIcon,
  ShoppingBasketIcon,
  TagIcon,
  TicketPercentIcon,
  Undo2Icon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, salesWords, type SalesPath } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { aboutPeso } from './numbers.js';

const W = salesWords.money;
type StepId = keyof typeof W.steps;

interface Step {
  id: StepId;
  icon: LucideIcon;
  tone: string;
  bar: string;
  amount: number;
  // Where the bar starts and ends, in centavos.
  from: number;
  to: number;
  minus?: boolean;
  big?: boolean;
}

const QUIET = { tone: 'bg-muted text-muted-foreground', bar: 'bg-muted-foreground/40' } as const;

/** Each step of the money; a step that is nothing (no discount, no delivery) is left out. */
function stepsOf(path: SalesPath): Step[] {
  const { menu, discounts, givenBack, delivery, sales } = path;
  const paid = menu - discounts;
  const items = sales - delivery;
  // What the items cost is what the owner thinks they cost: whole pesos, and what is left follows from it.
  const cost = path.cost === null ? null : Math.round(path.cost / 100) * 100;
  const steps: Step[] = [
    { id: 'menu', icon: TagIcon, ...QUIET, amount: menu, from: 0, to: menu },
    {
      id: 'discounts',
      icon: TicketPercentIcon,
      tone: 'bg-chart-5/15 text-chart-5',
      bar: 'bg-chart-5',
      amount: discounts,
      from: paid,
      to: menu,
      minus: true,
    },
    {
      id: 'givenBack',
      icon: Undo2Icon,
      tone: 'bg-chart-4/15 text-chart-4',
      bar: 'bg-chart-4',
      amount: givenBack,
      from: items,
      to: paid,
      minus: true,
    },
    {
      id: 'delivery',
      icon: BikeIcon,
      tone: 'bg-type-delivery/15 text-type-delivery',
      bar: 'bg-type-delivery',
      amount: delivery,
      from: items,
      to: sales,
    },
    {
      id: 'sales',
      icon: WalletIcon,
      tone: 'bg-chart-1/15 text-chart-1',
      bar: 'bg-chart-1',
      amount: sales,
      from: 0,
      to: sales,
      big: true,
    },
  ];
  if (cost !== null) {
    const left = items - cost;
    steps.push(
      {
        id: 'deliveryOut',
        icon: BikeIcon,
        ...QUIET,
        amount: delivery,
        from: items,
        to: sales,
        minus: true,
      },
      {
        id: 'cost',
        icon: ShoppingBasketIcon,
        ...QUIET,
        amount: cost,
        from: Math.max(0, left),
        to: items,
        minus: true,
      },
      {
        id: 'left',
        icon: PiggyBankIcon,
        tone: 'bg-chart-2/15 text-chart-2',
        bar: 'bg-chart-2',
        amount: left,
        from: 0,
        to: Math.max(0, left),
        big: true,
      },
    );
  }
  return steps.filter((s) => s.amount !== 0 || s.big === true || s.id === 'menu');
}

/** What is left is "about": whole pesos, the same number as on the Overview. */
function amountText({ id, amount, minus }: Step): string {
  if (id === 'left') return aboutPeso(amount);
  return minus ? W.minus(formatPeso(amount)) : formatPeso(amount);
}

/** From the menu price to what is left: the same sales total Home shows sits in the middle. */
export function MoneyPath({ path, fill }: { path: SalesPath; fill: boolean }) {
  const steps = stepsOf(path);
  const max = Math.max(1, path.menu, path.sales);
  return (
    <ol className={cn('flex flex-col gap-3', fill && 'flex-1 justify-between')}>
      {steps.map((s) => {
        const { label, note } = W.steps[s.id];
        return (
          <li key={s.id} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', s.tone)}
            >
              <s.icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-sm">
                  <span className="font-bold">{label}</span>
                  <span className="text-muted-foreground max-sm:hidden"> · {note}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 font-extrabold tabular-nums',
                    s.big ? 'text-lg' : 'text-sm',
                  )}
                >
                  {amountText(s)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="flex h-3 overflow-hidden rounded-full bg-muted/60"
              >
                <span
                  style={cssVars({ '--skip': `${(s.from / max) * 100}%` })}
                  className="w-(--skip) shrink-0"
                />
                <span
                  style={cssVars({ '--part': `${(Math.max(0, s.to - s.from) / max) * 100}%` })}
                  className={cn('w-(--part) min-w-1.5 shrink-0 rounded-full', s.bar)}
                />
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** In place of the last steps while too few costs are typed. It fills what those steps leave empty. */
export function AskCosts({ missing, onCosts }: { missing: number; onCosts: () => void }) {
  return (
    <div className="flex flex-1 flex-wrap items-center gap-3 rounded-2xl bg-chart-2/10 p-3 lg:flex-col lg:flex-nowrap lg:justify-center lg:p-6 lg:text-center">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-chart-2/15 text-chart-2"
      >
        <PiggyBankIcon className="size-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm lg:flex-none">
        <span className="block font-bold">{W.noCosts}</span>
        <span className="text-muted-foreground">{W.noCostsLine(missing)}</span>
      </p>
      <Button className="h-11 font-bold max-sm:w-full md:h-10" onClick={onCosts}>
        {salesWords.moves.costsDo}
      </Button>
    </div>
  );
}
