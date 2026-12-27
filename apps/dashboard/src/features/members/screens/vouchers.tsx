import * as React from 'react';
import {
  BadgePercentIcon,
  CakeIcon,
  CloudRainIcon,
  GiftIcon,
  HandCoinsIcon,
  HeartHandshakeIcon,
  HistoryIcon,
  PlusIcon,
  SendIcon,
  TicketPercentIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { formatPeso, startWords, words } from '@smartapp/core';
import { useOpenOrders, useOwnerItems } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Switch } from '@smartapp/ui/components/switch';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { CustomerFace } from '@/app/owner-avatar';
import { useNow } from '@/app/orders/use-now';
import { PRO_FRESH } from '@/app/pro/fresh';
import { whenText } from '@/app/pro/time';
import { Tiles, type Tile } from '@/app/pro/tiles';
import { PageHead } from '@/app/shell/page-bar';
import { useShop } from '@/app/shop';
import { useMembersTabs } from '../tabs.js';
import {
  KIND_LOOK,
  VOUCHER_KINDS,
  VoucherTicket,
  type Voucher,
  type VoucherKind,
} from '../voucher-ticket.js';

type Show = 'live' | 'used' | 'sales' | 'cost';

interface Idea {
  icon: LucideIcon;
  title: string;
  line: string;
  draft: Partial<Draft>;
}
interface Draft {
  kind: VoucherKind;
  amount: string;
  who: string;
  min: string;
  code: string;
}
const BLANK: Draft = { kind: 'pesos', amount: '50', who: 'Everyone', min: '300', code: 'SUKI50' };

const AMOUNTS: Readonly<Record<VoucherKind, readonly string[]>> = {
  pesos: ['30', '50', '100'],
  percent: ['5', '10', '20'],
  item: ['0', '1', '2'],
  delivery: ['0'],
};
const WHO = ['Everyone', 'Members', 'First order', 'Birthdays'] as const;
const MINS = ['0', '200', '300', '500'] as const;

const IDEAS: readonly Idea[] = [
  {
    icon: CloudRainIcon,
    title: 'Rainy day',
    line: 'Free delivery when nobody wants to go out',
    draft: { kind: 'delivery', amount: '0', who: 'Everyone', min: '300', code: 'ULAN' },
  },
  {
    icon: HeartHandshakeIcon,
    title: 'Miss you, suki',
    line: '₱50 off for members who have not ordered in 30 days',
    draft: { kind: 'pesos', amount: '50', who: 'Members', min: '200', code: 'BALIKSUKI' },
  },
  {
    icon: CakeIcon,
    title: 'Birthday treat',
    line: 'A free item in their birthday month',
    draft: { kind: 'item', amount: '0', who: 'Birthdays', min: '0', code: 'BDAY' },
  },
];

/** Members › Vouchers: every code as a ticket, what it brought in, and three ready ideas. */
export function VouchersScreen() {
  const tabs = useMembersTabs();
  const items = (useOwnerItems().data ?? []).filter((i) => i.status === 'active');
  const [show, setShow] = React.useState<Show>('live');
  const [mine, setMine] = React.useState<readonly Voucher[]>([]);
  const [off, setOff] = React.useState<ReadonlySet<string>>(new Set(['old']));
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const picks = items.slice(1, 4).map((i) => ({ name: i.name, photo: i.photos[0] ?? null }));
  const free = items[1];
  // A shop on its first day has no vouchers; the ready ones below are the way to start.
  const sample: Voucher[] = PRO_FRESH
    ? []
    : [
        {
          id: 'suki',
          kind: 'pesos',
          gives: '₱50 off',
          photo: null,
          code: 'SUKI50',
          rule: 'Orders from ₱300 · Members',
          who: 'Members',
          used: 41,
          limit: 100,
          sales: 1_824_000,
          cost: 205_000,
          ends: 'Until 31 Dec',
          on: true,
        },
        {
          id: 'free',
          kind: 'item',
          gives: `Free ${free?.name ?? 'item'}`,
          photo: free?.photos[0] ?? null,
          code: 'LIBRE',
          rule: 'First order · 1 each',
          who: 'First order',
          used: 23,
          limit: 50,
          sales: 962_000,
          cost: 78_000,
          ends: 'Until 15 Jan',
          on: true,
        },
        {
          id: 'old',
          kind: 'percent',
          gives: '10% off',
          photo: null,
          code: 'PASKO10',
          rule: 'Everyone · from ₱500',
          who: 'Everyone',
          used: 60,
          limit: 60,
          sales: 3_410_000,
          cost: 341_000,
          ends: 'All used',
          on: false,
        },
      ];
  const all = [...mine, ...sample].map((v) => ({ ...v, on: !off.has(v.id) }));
  const sum = (pick: (v: Voucher) => number) => all.reduce((n, v) => n + pick(v), 0);
  const list =
    show === 'live'
      ? all
      : [...all].sort((a, b) =>
          show === 'used'
            ? b.used - a.used
            : show === 'sales'
              ? b.sales - a.sales
              : b.cost - a.cost,
        );
  const tiles: Tile<Show>[] = [
    {
      id: 'live',
      icon: TicketPercentIcon,
      tone: 'bg-primary text-primary-foreground',
      label: 'On now',
      value: String(all.filter((v) => v.on).length),
    },
    {
      id: 'used',
      icon: GiftIcon,
      tone: 'bg-chart-4/15 text-chart-4',
      label: 'Times used',
      value: String(sum((v) => v.used)),
    },
    {
      id: 'sales',
      icon: WalletIcon,
      tone: 'bg-chart-3/15 text-chart-3',
      label: 'Orders with one',
      value: formatPeso(sum((v) => v.sales)),
    },
    {
      id: 'cost',
      icon: HandCoinsIcon,
      tone: 'bg-chart-2/15 text-chart-2',
      label: 'You gave',
      value: formatPeso(sum((v) => v.cost)),
    },
  ];

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead
        title={words.screens.members.title}
        tabs={tabs}
        actions={
          <Button
            className="h-11 gap-2 font-bold max-md:w-full md:h-10"
            onClick={() => setDraft(BLANK)}
          >
            <PlusIcon aria-hidden="true" />
            New voucher
          </Button>
        }
      />
      <main className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        {all.length === 0 ? null : (
          <Tiles tiles={tiles} value={show} onChange={setShow} label="Show" />
        )}
        <ul className="grid gap-3 empty:hidden md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {list.map((v, i) => (
            <li
              key={v.id}
              className={cn(
                'flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 shadow-xs',
                staggerIn(i),
              )}
            >
              <VoucherTicket voucher={v} className="flex-1" />
              <div className="flex items-center gap-3 px-1.5">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <p className="flex justify-between gap-2 text-sm">
                    <span className="font-bold whitespace-nowrap tabular-nums">
                      {v.used} of {v.limit} used
                    </span>
                    <span className="truncate text-muted-foreground tabular-nums">
                      {v.sales > 0 ? `${formatPeso(v.sales)} sales` : 'New'}
                    </span>
                  </p>
                  <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                    <span
                      style={cssVars({ '--used': `${(v.used / v.limit) * 100}%` })}
                      className={cn('block h-full w-(--used) rounded-full', KIND_LOOK[v.kind].tone)}
                    />
                  </span>
                </div>
                <Switch
                  checked={v.on}
                  aria-label={`${v.code} is on`}
                  onCheckedChange={(on) =>
                    setOff((b) => {
                      const next = new Set(b);
                      if (on) next.delete(v.id);
                      else next.add(v.id);
                      return next;
                    })
                  }
                />
              </div>
              <Button
                variant="outline"
                className="h-11 gap-2 font-bold"
                onClick={() => notify({ title: `${v.code} link copied`, tone: 'success' })}
              >
                <SendIcon aria-hidden="true" />
                Share it
              </Button>
            </li>
          ))}
        </ul>
        {PRO_FRESH ? null : <UsedLately codes={all.filter((v) => v.on).map((v) => v.code)} />}
        {all.length === 0 ? (
          <FirstVoucher picks={picks} onUse={(idea) => setDraft({ ...BLANK, ...idea.draft })} />
        ) : (
          <section aria-labelledby="ideas" className="flex flex-col gap-3 pt-1">
            <h2 id="ideas" className="flex items-center gap-2 text-base font-bold">
              <BadgePercentIcon aria-hidden="true" className="size-5 text-highlight" />
              Ready to use
            </h2>
            <ul className="grid gap-3 md:grid-cols-3 md:gap-4">
              {IDEAS.map((idea) => (
                <li key={idea.title}>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...BLANK, ...idea.draft })}
                    className="flex h-full w-full items-center gap-3.5 rounded-2xl border border-dashed bg-card p-4 text-left transition-colors outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted"
                    >
                      <idea.icon className="size-6" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-base font-bold">{idea.title}</span>
                      <span className="text-sm text-muted-foreground">{idea.line}</span>
                    </span>
                    <PlusIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <VoucherMaker
        draft={draft}
        onChange={setDraft}
        items={picks}
        onSave={(v) => {
          setMine((b) => [v, ...b]);
          setDraft(null);
          notify({
            title: `${v.code} is on`,
            description: 'It works in your app and at the counter.',
            tone: 'success',
          });
        }}
      />
    </div>
  );
}

/** The last customers who used one, with a face each: the owner sees it working. */
function UsedLately({ codes }: { codes: readonly string[] }) {
  const orders = useOpenOrders(useShop().slug).data ?? [];
  const now = useNow(60_000);
  const used = orders
    .filter((o) => o.type !== 'walk_in')
    .slice(0, 6)
    .map((o, i) => ({ order: o, code: codes[i % Math.max(1, codes.length)] ?? 'SUKI50' }));
  if (used.length === 0 || codes.length === 0) return null;
  return (
    <section aria-labelledby="used-title" className="flex flex-col gap-3 pt-1">
      <h2 id="used-title" className="flex items-center gap-2 text-base font-bold">
        <HistoryIcon aria-hidden="true" className="size-5 text-muted-foreground" />
        Used lately
      </h2>
      <ul className="grid overflow-hidden rounded-2xl border bg-card shadow-xs md:grid-cols-2 xl:grid-cols-3">
        {used.map(({ order, code }) => (
          <li
            key={order.id}
            className="-mr-px -mb-px flex min-w-0 items-center gap-3 border-r border-b p-3.5"
          >
            <CustomerFace avatar={order.customerAvatar} name={order.customerName} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">{order.customerName}</span>
              <span className="truncate text-xs text-muted-foreground">
                {whenText(Date.parse(order.placedAt), now.getTime())}
              </span>
            </span>
            <span className="rounded-md border border-dashed border-border-strong px-2 py-0.5 text-xs font-extrabold tracking-wider">
              {code}
            </span>
            <span className="text-sm font-extrabold tabular-nums">{formatPeso(order.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type PickItem = { name: string; photo: string | null };

function voucherOf(d: Draft, items: readonly PickItem[]): Voucher {
  const item = items[Number(d.amount)] ?? items[0];
  const gives =
    d.kind === 'pesos'
      ? `₱${d.amount} off`
      : d.kind === 'percent'
        ? `${d.amount}% off`
        : d.kind === 'item'
          ? `Free ${item?.name ?? 'item'}`
          : 'Free delivery';
  const min = Number(d.min);
  return {
    id: `mine-${d.code}`,
    kind: d.kind,
    gives,
    photo: d.kind === 'item' ? (item?.photo ?? null) : null,
    code: d.code || 'CODE',
    rule: `${d.who} · ${min === 0 ? 'any order' : `from ${formatPeso(min * 100)}`}`,
    who: d.who,
    used: 0,
    limit: 50,
    sales: 0,
    cost: 0,
    ends: 'Until 31 Jan',
    on: true,
  };
}

/** No voucher yet: the ready ones as real tickets, so the owner picks by looking. */
function FirstVoucher({
  picks,
  onUse,
}: {
  picks: readonly PickItem[];
  onUse: (idea: Idea) => void;
}) {
  return (
    <section aria-labelledby="first-voucher" className="flex flex-col gap-4 md:pt-2">
      <div className="flex flex-col gap-1">
        <h2 id="first-voucher" className="text-2xl leading-tight font-extrabold">
          {startWords.vouchers.title}
        </h2>
        <p className="text-muted-foreground">{startWords.vouchers.body}</p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {IDEAS.map((idea, i) => (
          <li
            key={idea.title}
            className={cn(
              'flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 shadow-xs',
              staggerIn(i),
            )}
          >
            <VoucherTicket
              voucher={voucherOf({ ...BLANK, ...idea.draft }, picks)}
              className="flex-1"
            />
            <div className="flex min-h-16 items-start gap-3 px-1.5">
              <idea.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <span className="flex min-w-0 flex-col">
                <span className="font-bold">{idea.title}</span>
                <span className="text-sm text-muted-foreground">{idea.line}</span>
              </span>
            </div>
            <Button className="h-11 font-bold" onClick={() => onUse(idea)}>
              Use this one
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Make a voucher: the ticket on top changes with every tap, so you see what the customer gets. */
function VoucherMaker({
  draft,
  onChange,
  items,
  onSave,
}: {
  draft: Draft | null;
  onChange: (draft: Draft | null) => void;
  items: readonly { name: string; photo: string | null }[];
  onSave: (voucher: Voucher) => void;
}) {
  const [last, setLast] = React.useState<Draft>(BLANK);
  if (draft && draft !== last) setLast(draft);
  const d = draft ?? last;
  const set = (patch: Partial<Draft>) => onChange({ ...d, ...patch });
  const voucher = voucherOf(d, items);
  const label = 'text-base font-bold';
  return (
    <ResponsiveDialog
      open={draft !== null}
      onOpenChange={(o) => (o ? undefined : onChange(null))}
      title="New voucher"
      scroll
    >
      <div className="flex flex-col gap-5">
        <VoucherTicket voucher={voucher} />
        <section className="flex flex-col gap-2">
          <h3 className={label}>What do they get?</h3>
          <ToggleGroup
            value={[d.kind]}
            onValueChange={(v) => {
              const kind = VOUCHER_KINDS.find((k) => k === v[0]);
              if (kind) set({ kind, amount: AMOUNTS[kind][1] ?? AMOUNTS[kind][0] ?? '0' });
            }}
            aria-label="What do they get"
            spacing={2}
            className="grid w-full grid-cols-4"
          >
            {VOUCHER_KINDS.map((k) => {
              const look = KIND_LOOK[k];
              return (
                <ToggleGroupItem
                  key={k}
                  value={k}
                  className="h-20 min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card px-1 text-xs font-semibold whitespace-normal hover:bg-muted/60 aria-pressed:border-primary aria-pressed:bg-primary-soft"
                >
                  <look.icon aria-hidden="true" className="size-6" />
                  {look.label}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </section>
        {d.kind === 'delivery' ? null : (
          <ChoiceChips
            label="How much"
            value={d.amount}
            onChange={(amount) => set({ amount })}
            className="grid grid-cols-3"
            itemClassName="h-12 min-w-0 justify-center font-bold"
            choices={AMOUNTS[d.kind].map((a) => ({
              value: a,
              label: (
                <span className="truncate">
                  {d.kind === 'pesos'
                    ? `₱${a}`
                    : d.kind === 'percent'
                      ? `${a}%`
                      : (items[Number(a)]?.name ?? 'Item')}
                </span>
              ),
            }))}
          />
        )}
        <section className="flex flex-col gap-2">
          <h3 className={label}>For who?</h3>
          <ChoiceChips
            label="For who"
            value={d.who}
            onChange={(who) => set({ who })}
            choices={WHO.map((w) => ({ value: w, label: w }))}
          />
        </section>
        <section className="flex flex-col gap-2">
          <h3 className={label}>Smallest order</h3>
          <ChoiceChips
            label="Smallest order"
            value={d.min}
            onChange={(m) => set({ min: m })}
            className="grid grid-cols-4"
            itemClassName="justify-center"
            choices={MINS.map((m) => ({ value: m, label: m === '0' ? 'Any' : `₱${m}` }))}
          />
        </section>
        <section className="flex flex-col gap-2">
          <label htmlFor="voucher-code" className={label}>
            Code
          </label>
          <Input
            id="voucher-code"
            value={d.code}
            onChange={(e) =>
              set({
                code: e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, '')
                  .slice(0, 12),
              })
            }
            autoComplete="off"
            className="h-12 text-lg font-extrabold tracking-wider"
          />
        </section>
        <ResponsiveDialogFooter>
          <Button
            className="h-12 w-full gap-2 text-base font-bold"
            disabled={d.code.length < 3}
            onClick={() => onSave(voucher)}
          >
            <TicketPercentIcon aria-hidden="true" />
            Turn it on
          </Button>
        </ResponsiveDialogFooter>
      </div>
    </ResponsiveDialog>
  );
}
