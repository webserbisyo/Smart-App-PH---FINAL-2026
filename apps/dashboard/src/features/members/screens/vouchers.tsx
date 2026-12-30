import * as React from 'react';
import {
  BadgePercentIcon,
  CloudRainIcon,
  GiftIcon,
  HandCoinsIcon,
  HeartHandshakeIcon,
  HistoryIcon,
  PlusIcon,
  SparklesIcon,
  TicketPercentIcon,
  WalletIcon,
  WifiOffIcon,
  type LucideIcon,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import {
  errorWords,
  formatPeso,
  formatPesoShort,
  manilaDate,
  ordersWords,
  ownerVoucherWords,
  voucherState,
  words,
  type OwnerItem,
  type OwnerVoucher,
  type VoucherUse,
} from '@smartapp/core';
import { errorCodeOf, useOwnerItems, useVouchers } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { VoucherTicket } from '@smartapp/ui/compositions/voucher-ticket';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { pickableItems } from '@/app/catalog/picker-items';
import { Notice } from '@/app/notice';
import { Tiles, type Tile } from '@/app/number-tiles';
import { whenAnyDay } from '@/app/orders/calendar-days';
import { CustomerFace } from '@/app/owner-avatar';
import { PageError } from '@/app/page-state';
import { ProOnly } from '@/app/pro/pro-only';
import { PageHead } from '@/app/shell/page-bar';
import { useOnlineStatus } from '@/app/use-online-status';
import { useMembersTabs } from '../tabs.js';
import { ShareVoucher, VoucherCard } from '../voucher-card.js';
import {
  draftOfVoucher,
  ideaDraft,
  newVoucher,
  VOUCHER_IDEAS,
  type VoucherDraft,
  type VoucherIdea,
} from '../voucher-draft.js';
import { ticketOfDraft } from '../voucher-look.js';
import { VoucherMaker } from '../voucher-maker.js';

const W = ownerVoucherWords;
type Show = 'live' | 'used' | 'sales' | 'gave';

const IDEA_ICON: Readonly<Record<VoucherIdea, LucideIcon>> = {
  rain: CloudRainIcon,
  miss: HeartHandshakeIcon,
  first: SparklesIcon,
};

/** Members › Vouchers (T241): every code as a ticket, what it brought in, and three ready ideas. */
export function VouchersScreen() {
  return (
    <ProOnly waiting={<Waiting />}>
      <Vouchers />
    </ProOnly>
  );
}

function Waiting() {
  return (
    <div className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
      <Skeleton className="h-18 rounded-2xl" />
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        <Skeleton className="h-60 rounded-3xl" />
        <Skeleton className="h-60 rounded-3xl" />
        <Skeleton className="h-60 rounded-3xl max-xl:hidden" />
      </div>
    </div>
  );
}

const BY: Readonly<Record<Show, (v: OwnerVoucher) => number>> = {
  live: (v) => (voucherState(v, v.used, new Date()) === 'on' ? 1 : 0),
  used: (v) => v.used,
  sales: (v) => v.sales,
  gave: (v) => v.gave,
};

function Vouchers() {
  const tabs = useMembersTabs();
  const online = useOnlineStatus();
  const page = useVouchers({ enabled: true });
  const items = pickableItems(useOwnerItems().data ?? []);
  const [show, setShow] = React.useState<Show>('live');
  const [draft, setDraft] = React.useState<VoucherDraft | null>(null);
  const [sharing, setSharing] = React.useState<OwnerVoucher | null>(null);
  const all = page.data?.vouchers ?? [];
  const list = [...all].sort((a, b) => BY[show](b) - BY[show](a));
  const sum = (id: Show) => all.reduce((n, v) => n + BY[id](v), 0);
  const tiles: Tile<Show>[] = [
    {
      id: 'live',
      icon: TicketPercentIcon,
      tone: 'bg-primary text-primary-foreground',
      label: W.tiles.live,
      value: String(sum('live')),
    },
    {
      id: 'used',
      icon: GiftIcon,
      tone: 'bg-chart-4/15 text-chart-4',
      label: W.tiles.used,
      value: String(sum('used')),
    },
    {
      id: 'sales',
      icon: WalletIcon,
      tone: 'bg-chart-3/15 text-chart-3',
      label: W.tiles.sales,
      value: formatPesoShort(sum('sales')),
    },
    {
      id: 'gave',
      icon: HandCoinsIcon,
      tone: 'bg-chart-2/15 text-chart-2',
      label: W.tiles.gave,
      value: formatPesoShort(sum('gave')),
    },
  ];

  const body = () => {
    if (page.isPending) return <Waiting />;
    if (!page.data)
      return (
        <PageError
          title={W.errorTitle}
          message={errorWords(errorCodeOf(page.error))}
          retryLabel={ordersWords.states.tryAgain}
          onRetry={() => void page.refetch()}
        />
      );
    return (
      <main className="flex flex-col gap-3 px-4 pt-3 md:gap-4 md:px-6">
        {online ? null : (
          <Notice tone="warning" icon={<WifiOffIcon />}>
            {W.offline}
          </Notice>
        )}
        {all.length === 0 ? (
          <FirstVoucher items={items} onUse={setDraft} />
        ) : (
          <>
            <Tiles tiles={tiles} value={show} onChange={setShow} label={W.show} />
            <ul className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
              {list.map((v, i) => (
                <VoucherCard
                  key={v.id}
                  voucher={v}
                  index={i}
                  onChange={() => setDraft(draftOfVoucher(v))}
                  onShare={() => setSharing(v)}
                />
              ))}
            </ul>
            <UsedLately uses={page.data.lately} />
            <Ideas items={items} onUse={setDraft} />
          </>
        )}
      </main>
    );
  };

  return (
    <div className="flex min-h-full flex-col pb-24 md:pb-8">
      <PageHead
        title={words.screens.members.title}
        tabs={tabs}
        actions={
          <Button
            className="h-11 gap-2 font-bold max-md:w-full md:h-10"
            disabled={!page.data}
            onClick={() => setDraft(newVoucher())}
          >
            <PlusIcon aria-hidden="true" />
            {/* A small tablet has no room for five tabs and the words. */}
            <span className="md:max-lg:sr-only">{W.add}</span>
          </Button>
        }
      />
      {body()}
      <VoucherMaker draft={draft} items={items} onClose={() => setDraft(null)} />
      <ShareVoucher voucher={sharing} onClose={() => setSharing(null)} />
    </div>
  );
}

/** The last customers who used one, with a face each: the owner sees it working. */
function UsedLately({ uses }: { uses: readonly VoucherUse[] }) {
  if (uses.length === 0) return null;
  const today = manilaDate(new Date());
  return (
    <section aria-labelledby="used-title" className="flex flex-col gap-3 pt-1">
      <h2 id="used-title" className="flex items-center gap-2 text-base font-bold">
        <HistoryIcon aria-hidden="true" className="size-5 text-muted-foreground" />
        {W.lately}
      </h2>
      <ul className="grid overflow-hidden rounded-2xl border bg-card shadow-xs md:grid-cols-2 xl:grid-cols-3">
        {uses.map((use) => (
          <li key={use.orderId} className="-mr-px -mb-px min-w-0 border-r border-b">
            <Link
              to="/orders"
              search={{ order: use.orderId }}
              className="flex h-full items-center gap-3 p-3.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <CustomerFace avatar={null} name={use.name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-bold">{use.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {whenAnyDay(use.at, today)}
                </span>
              </span>
              <span className="rounded-md border border-dashed border-border-strong px-2 py-0.5 text-xs font-extrabold tracking-wider">
                {use.code}
              </span>
              <span className="text-sm font-extrabold tabular-nums">{formatPeso(use.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Ideas({
  items,
  onUse,
}: {
  items: readonly OwnerItem[];
  onUse: (draft: VoucherDraft) => void;
}) {
  return (
    <section aria-labelledby="ideas" className="flex flex-col gap-3 pt-1">
      <h2 id="ideas" className="flex items-center gap-2 text-base font-bold">
        <BadgePercentIcon aria-hidden="true" className="size-5 text-highlight" />
        {W.ideas}
      </h2>
      <ul className="grid gap-3 md:grid-cols-3 md:gap-4">
        {VOUCHER_IDEAS.map((idea) => {
          const Icon = IDEA_ICON[idea];
          return (
            <li key={idea}>
              <button
                type="button"
                onClick={() => onUse(ideaDraft(idea, items))}
                className="flex h-full w-full items-center gap-3.5 rounded-2xl border border-dashed bg-card p-4 text-left transition-colors outline-none hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted"
                >
                  <Icon className="size-6" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold">{W.idea[idea].title}</span>
                  <span className="text-sm text-muted-foreground">{W.idea[idea].line}</span>
                </span>
                <PlusIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** No voucher yet: the ready ones as real tickets, so the owner picks by looking. */
function FirstVoucher({
  items,
  onUse,
}: {
  items: readonly OwnerItem[];
  onUse: (draft: VoucherDraft) => void;
}) {
  return (
    <section aria-labelledby="first-voucher" className="flex flex-col gap-4 md:pt-2">
      <div className="flex flex-col gap-1">
        <h2 id="first-voucher" className="text-2xl leading-tight font-extrabold">
          {W.empty.title}
        </h2>
        <p className="text-muted-foreground">{W.empty.body}</p>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {VOUCHER_IDEAS.map((idea, i) => {
          const Icon = IDEA_ICON[idea];
          const draft = ideaDraft(idea, items);
          return (
            <li
              key={idea}
              className={cn(
                'flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 shadow-xs',
                staggerIn(i),
              )}
            >
              <VoucherTicket {...ticketOfDraft(draft, items)} className="flex-1" />
              <div className="flex min-h-16 items-start gap-3 px-1.5">
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{W.idea[idea].title}</span>
                  <span className="text-sm text-muted-foreground">{W.idea[idea].line}</span>
                </span>
              </div>
              <Button className="h-11 font-bold" onClick={() => onUse(draft)}>
                {W.empty.use}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
