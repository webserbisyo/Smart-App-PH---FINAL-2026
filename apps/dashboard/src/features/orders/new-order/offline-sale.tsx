import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  CircleCheckIcon,
  CloudOffIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  TriangleAlertIcon,
  UserRoundIcon,
  XIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  lineIdentity,
  offlineTotals,
  offlineWords,
  priceRefsOf,
  type BasketLine,
  type Item,
  type OfflineMember,
  type OfflinePack,
  type OfflineSale,
  type QuoteLine,
} from '@smartapp/core';
import type { SaveProblem } from '@smartapp/data/offline';
import { Button } from '@smartapp/ui/components/button';
import { Input } from '@smartapp/ui/components/input';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { Notice } from '@/app/notice';
import { useOfflineSales } from '@/app/offline/offline-context';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { useTicketPaper } from '@/app/orders/ticket-paper';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty } from '@/app/page-state';
import { useShop } from '@/app/shop';
import { ChoicesSheet } from './choices-sheet.js';
import { addLine, emptyDraft, payloadOf, qtyOfItem, type Draft } from './draft.js';
import { ItemGrid } from './item-grid.js';
import { OrderLines } from './order-lines.js';

const W = offlineWords.sale;
const MEMBER_MATCHES = 5;

function problemWords(problem: SaveProblem, pack: OfflinePack): string {
  const P = W.problems;
  if (problem === 'over_sale_cap') return P.over_sale_cap(formatPeso(pack.caps.saleMax));
  return P[problem];
}

/** The sale's lines priced from the menu copy on this phone (the same numbers the saved sale carries). */
function pricedLines(lines: readonly BasketLine[], pack: OfflinePack): QuoteLine[] {
  const byRef = new Map(pack.prices.map((p) => [p.ref, p.price]));
  const items = pack.shop.catalog.items;
  return lines.map((line) => {
    const refs = priceRefsOf(line);
    const missing = refs.some((r) => !byRef.has(r));
    const unit = refs.reduce((sum, r) => sum + (byRef.get(r) ?? 0), 0);
    const item = items.find((i) => i.id === line.itemId);
    return {
      identity: lineIdentity(line),
      itemId: line.itemId,
      variantId: line.variantId,
      optionIds: line.optionIds,
      qty: line.qty,
      name: item?.name ?? '',
      variantLabel: null,
      optionLabels: pack.shop.catalog.optionGroups
        .flatMap((g) => g.options)
        .filter((o) => line.optionIds.includes(o.id))
        .map((o) => o.name),
      note: line.note,
      unitPrice: unit,
      lineTotal: unit * line.qty,
      photo: item?.photos[0] ?? null,
      problems: missing ? [{ code: 'item_missing', groupId: null, groupName: null }] : [],
    };
  });
}

function matchMembers(members: readonly OfflineMember[], query: string): OfflineMember[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return members
    .filter((m) => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q))
    .slice(0, MEMBER_MATCHES);
}

/**
 * New order with no internet on a phone that sells offline (T180, decisions 1A, 2A, 18A): walk-in, cash,
 * paid now, priced from the signed menu copy on this phone. Save keeps the sale on the phone first (the
 * outbox), shows its short number (A-12) and a slip to print; it is sent by itself once there is signal.
 */
export function OfflineSale() {
  const offline = useOfflineSales();
  const pack = offline.view?.pack ?? null;
  const identity = offline.view?.identity ?? null;
  const now = useNow(60_000);

  if (!offline.view) {
    return (
      <div className="flex flex-col gap-3 p-4 md:p-6" aria-busy>
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (!pack || !identity) {
    return (
      <PageEmpty
        variant="box"
        icon={<CloudOffIcon />}
        title={W.noPack}
        description={offlineWords.devices.intro}
        className="m-4 md:m-6"
      />
    );
  }
  if (now.getTime() > new Date(pack.expiresAt).getTime()) {
    return (
      <PageEmpty
        variant="box"
        icon={<CloudOffIcon />}
        title={W.packOld}
        description={W.needsInternet}
        className="m-4 md:m-6"
      />
    );
  }
  return <OfflineComposer pack={pack} label={identity.label} now={now} />;
}

function OfflineComposer({ pack, label, now }: { pack: OfflinePack; label: string; now: Date }) {
  const offline = useOfflineSales();
  const { catalog } = pack.shop;
  const [draft, setDraft] = React.useState<Draft>(() => emptyDraft('walk_in', 'cash'));
  const [picking, setPicking] = React.useState<{ item: Item; index: number | null } | null>(null);
  const [memberQuery, setMemberQuery] = React.useState('');
  const [clientKey, setClientKey] = React.useState(() => crypto.randomUUID());
  const [saved, setSaved] = React.useState<OfflineSale | null>(null);
  const [problem, setProblem] = React.useState<SaveProblem | null>(null);
  const action = useAsyncAction();

  const priced = React.useMemo(() => pricedLines(draft.lines, pack), [draft.lines, pack]);
  const totals = offlineTotals(draft.lines, pack.prices);
  const total = totals.ok ? totals.totals.total : 0;
  const matches = matchMembers(pack.members, memberQuery);
  const member = draft.customer.kind === 'member' ? draft.customer : null;

  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const pick = (item: Item) => {
    const variant = item.variants[0];
    if (item.variants.length === 1 && item.optionGroupIds.length === 0 && variant) {
      change({
        lines: addLine(draft.lines, {
          itemId: item.id,
          variantId: variant.id,
          optionIds: [],
          note: '',
          qty: 1,
        }),
      });
      return;
    }
    setPicking({ item, index: null });
  };
  const doneChoices = (line: BasketLine) => {
    const index = picking?.index ?? null;
    const rest = index === null ? draft.lines : draft.lines.filter((_, i) => i !== index);
    change({ lines: addLine(rest, line) });
    setPicking(null);
  };

  const save = () => {
    const payload = payloadOf(draft);
    if (!payload || !offline.runtime) return;
    const runtime = offline.runtime;
    void action
      .run(() => runtime.save({ clientKey, payload }))
      .then((result) => {
        if (!result.ok) {
          setProblem(result.problem);
          return;
        }
        setProblem(null);
        setSaved(result.sale);
      })
      .catch((err: unknown) => {
        const code = err instanceof Error && 'code' in err ? String(err.code) : '';
        notify({
          title:
            code === 'phone_storage_full'
              ? offlineWords.storage.phone_storage_full
              : offlineWords.storage.phone_storage_lost,
          tone: 'error',
        });
      });
  };

  const startNext = () => {
    setSaved(null);
    setProblem(null);
    setMemberQuery('');
    setDraft(emptyDraft('walk_in', 'cash'));
    setClientKey(crypto.randomUUID());
  };

  if (saved) {
    const sent = offline.view?.sales.find((s) => s.clientKey === saved.clientKey);
    return (
      <SavedSale
        sale={sent ?? saved}
        pack={pack}
        memberName={member?.name ?? null}
        onNext={startNext}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-40 md:p-6 md:pb-24" data-testid="offline-sale">
      <Notice tone="warning" icon={<CloudOffIcon className="size-4" />}>
        <p className="font-semibold">{W.banner(label)}</p>
        <p>{W.needsInternet}</p>
      </Notice>
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-5 lg:items-start">
        <div className="min-w-0 lg:col-span-3">
          <ItemGrid
            catalog={catalog}
            now={now}
            countOf={(itemId) => qtyOfItem(draft.lines, itemId)}
            onPick={pick}
          />
        </div>
        <section
          aria-labelledby="offline-sale-title"
          className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20 lg:col-span-2"
        >
          <h2 id="offline-sale-title" className="text-base font-semibold">
            {W.basket}
          </h2>
          <OrderLines
            lines={draft.lines}
            catalog={catalog}
            quoted={priced}
            onQty={(index, qty) =>
              change({ lines: draft.lines.map((l, i) => (i === index ? { ...l, qty } : l)) })
            }
            onRemove={(index) => change({ lines: draft.lines.filter((_, i) => i !== index) })}
            onEdit={(index) => {
              const line = draft.lines[index];
              const item = catalog.items.find((i) => i.id === line?.itemId);
              if (item) setPicking({ item, index });
            }}
          />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{W.member}</p>
            {member ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-member/30 bg-member-soft px-3 py-2">
                <p className="flex min-w-0 items-center gap-2 font-medium text-member-text">
                  <UserRoundIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{member.name}</span>
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 md:size-8"
                  aria-label={W.memberRemove}
                  onClick={() => change({ customer: { kind: 'guest', name: '', phone: '' } })}
                >
                  <XIcon />
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <SearchIcon
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder={W.memberSearch}
                    aria-label={W.memberSearch}
                    className="h-11 pl-9 text-base md:h-9 md:text-sm"
                  />
                </div>
                {memberQuery.trim().length >= 2 && matches.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{W.memberNone}</p>
                ) : null}
                {matches.length > 0 ? (
                  <ul className="flex flex-col gap-1">
                    {matches.map((m) => (
                      <li key={m.id}>
                        <Button
                          variant="ghost"
                          className="h-11 w-full justify-start gap-2 md:h-9"
                          aria-label={W.memberPick(m.name)}
                          onClick={() => {
                            change({
                              customer: {
                                kind: 'member',
                                memberId: m.id,
                                name: m.name,
                                stamps: null,
                                prizeReady: false,
                              },
                            });
                            setMemberQuery('');
                          }}
                        >
                          <PlusIcon aria-hidden="true" />
                          <span className="truncate">{m.name}</span>
                          <span className="ml-auto text-xs text-muted-foreground">{m.code}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="text-xs text-muted-foreground">{W.memberHint}</p>
              </>
            )}
          </div>
          <dl className="flex flex-col gap-1.5 border-t pt-3">
            <div className="flex items-center justify-between text-sm">
              <dt className="text-muted-foreground">{W.walkIn}</dt>
              <dd className="text-muted-foreground">{W.cash}</dd>
            </div>
            <div className="flex items-center justify-between text-base font-bold tabular-nums">
              <dt>{offlineWords.slip.paid}</dt>
              <dd>{formatPeso(total)}</dd>
            </div>
          </dl>
          {problem ? (
            <Notice tone="error" icon={<TriangleAlertIcon className="size-4" />}>
              {problemWords(problem, pack)}
            </Notice>
          ) : null}
        </section>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-4 pb-safe md:static md:border-0 md:bg-transparent md:p-0 md:pb-0">
        <AsyncButton
          status={action.status}
          busyLabel={W.saving}
          doneLabel={W.savedDone}
          disabled={draft.lines.length === 0}
          onClick={save}
          className="h-12 w-full text-base md:h-10 md:w-auto md:self-end"
        >
          {W.save(formatPeso(total))}
        </AsyncButton>
      </div>
      <ChoicesSheet
        item={picking?.item ?? null}
        catalog={catalog}
        now={now}
        line={picking?.index !== null && picking ? (draft.lines[picking.index] ?? null) : null}
        onClose={() => setPicking(null)}
        onDone={doneChoices}
      />
    </div>
  );
}

function SavedSale({
  sale,
  pack,
  memberName,
  onNext,
}: {
  sale: OfflineSale;
  pack: OfflinePack;
  memberName: string | null;
  onNext: () => void;
}) {
  const [printing, setPrinting] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => heading.current?.focus(), []);
  const sentNo = sale.state === 'sent' && sale.result ? orderNoLabel(sale.result.orderNo) : null;
  return (
    <div
      className="flex flex-col items-center gap-4 p-6 text-center md:p-10"
      data-testid="offline-saved"
    >
      <CircleCheckIcon className="size-12 text-success-text" aria-hidden="true" />
      <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold tabular-nums outline-none">
        {sentNo ? W.sentNow(sentNo) : W.savedTitle(sale.label)}
      </h2>
      <p className="max-w-md text-muted-foreground">{W.savedBody}</p>
      <p className="text-3xl font-bold tabular-nums">{formatPeso(sale.totals.total)}</p>
      <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row">
        <Button variant="outline" className="h-12 flex-1 md:h-10" onClick={() => setPrinting(true)}>
          <PrinterIcon aria-hidden="true" />
          {W.print}
        </Button>
        <Button className="h-12 flex-1 md:h-10" onClick={onNext}>
          <PlusIcon aria-hidden="true" />
          {W.next}
        </Button>
      </div>
      {printing ? (
        <OfflineSlipPrint
          sale={sale}
          pack={pack}
          memberName={memberName}
          onDone={() => setPrinting(false)}
        />
      ) : null}
    </div>
  );
}

/** The paper slip of an offline sale (18A): "Offline sale A-12", paid cash, no QR, "Not a receipt". */
function OfflineSlipPrint({
  sale,
  pack,
  memberName,
  onDone,
}: {
  sale: OfflineSale;
  pack: OfflinePack;
  memberName: string | null;
  onDone: () => void;
}) {
  const shop = useShop();
  const paper = useTicketPaper();
  const S = offlineWords.slip;
  const lines = pricedLines(sale.payload.lines, pack);
  const items: ThermalReceiptItem[] = lines.map((l, i) => ({
    key: `line-${i}`,
    name: `${l.qty}x ${l.name}`,
    price: formatPeso(l.lineTotal),
    details: [...l.optionLabels, ...(l.note ? [l.note] : [])],
  }));

  React.useEffect(() => {
    window.addEventListener('afterprint', onDone, { once: true });
    const id = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('afterprint', onDone);
    };
  }, [onDone]);

  return createPortal(
    <div data-slot="print-ticket" data-paper={paper} className="hidden print:block">
      <ThermalReceiptCard
        storeName={shop.name}
        orderId={sale.label}
        date={formatManila(sale.createdAt, 'datetime')}
        header={
          <div>
            <p className="text-center text-sm font-bold tracking-widest uppercase">{shop.name}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{S.title(sale.label)}</p>
            {memberName ? <p className="text-sm font-semibold">{memberName}</p> : null}
          </div>
        }
        items={items}
        subtotalLabel={offlineWords.sale.basket}
        subtotal={formatPeso(sale.totals.subtotal)}
        totalLabel={S.paid}
        total={formatPeso(sale.totals.total)}
        footer={S.footer}
        code={
          <div className="flex w-full flex-col items-center gap-1 text-center">
            <p className="w-full border-y border-dashed border-border-strong py-2 text-sm font-bold uppercase">
              {S.paid}
            </p>
            <p className="text-xs">{S.later}</p>
          </div>
        }
      />
    </div>,
    document.body,
  );
}
