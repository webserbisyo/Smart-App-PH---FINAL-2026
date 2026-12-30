import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightIcon,
  CircleAlertIcon,
  CloudOffIcon,
  HandCoinsIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  StoreIcon,
  TriangleAlertIcon,
  UserRoundIcon,
  XIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  lineIdentity,
  newOrderWords,
  discountLabel,
  discountWords,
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
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { DrawnCheckIcon } from '@smartapp/ui/compositions/drawn-check';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import {
  ThermalReceiptCard,
  type ThermalReceiptItem,
} from '@smartapp/ui/vendor/opensource-ui/thermal-receipt';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { useStepBack } from '@/app/back';
import { Notice } from '@/app/notice';
import { useOfflineSales } from '@/app/offline/offline-context';
import { hideOfflineNote, offlineNoteHidden } from '@/app/offline/note';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { useTicketPaper } from '@/app/orders/ticket-paper';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty } from '@/app/page-state';
import { PesoInput, pesoText } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import { ChoicesSheet } from './choices-sheet.js';
import {
  addLine,
  cashPresets,
  emptied,
  emptyDraft,
  itemCount,
  payloadOf,
  qtyOfItem,
  type Draft,
  type Step,
} from './draft.js';
import { OfflineDiscountRow } from '../discount-row.js';
import { ItemGrid } from './item-grid.js';
import { OrderLines } from './order-lines.js';
import { StepBar } from './step-bar.js';
import { TypeTiles } from './type-tiles.js';

const W = offlineWords.sale;
const N = newOrderWords;
const MEMBER_MATCHES = 5;
// Offline only walk-in can be picked; the others show "Needs internet" (T187).
const TYPES = ['walk_in', 'pickup', 'delivery'] as const;

class SaleRefused extends Error {
  constructor(readonly problem: SaveProblem) {
    super(problem);
    this.name = 'SaleRefused';
  }
}

const NO_TOTALS = { subtotal: 0, discount: 0, total: 0 };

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
 * paid now, priced from the signed menu copy on this phone. Since T187 it follows the same steps as New
 * order (Items, Cart, Charge) with the change to give. Save keeps the sale on the phone first (the
 * outbox), shows its short number (A-12) with the slip; it is sent by itself once there is signal.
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
  // The note closes for this visit (T190); the top bar's Offline sign keeps the details.
  const [noteHidden, setNoteHidden] = React.useState(() => offlineNoteHidden());
  const hideNote = () => {
    hideOfflineNote();
    setNoteHidden(true);
  };
  const offline = useOfflineSales();
  const { catalog } = pack.shop;
  const desktop = useFormFactor() === 'desktop';
  const [draft, setDraft] = React.useState<Draft>(() => emptyDraft('walk_in', 'cash'));
  const [step, setStep] = React.useState<Step>('items');
  const [picking, setPicking] = React.useState<{ item: Item; index: number | null } | null>(null);
  const [memberQuery, setMemberQuery] = React.useState('');
  const [clientKey, setClientKey] = React.useState(() => crypto.randomUUID());
  const [saved, setSaved] = React.useState<OfflineSale | null>(null);
  const [problem, setProblem] = React.useState<SaveProblem | null>(null);
  // Cash handed over (T187): for the change only, never saved.
  const [received, setReceived] = React.useState(0);
  const action = useAsyncAction();
  const heading = React.useRef<HTMLHeadingElement>(null);

  const priced = React.useMemo(() => pricedLines(draft.lines, pack), [draft.lines, pack]);
  const totals = offlineTotals(draft.lines, pack.prices, draft.discount);
  const { subtotal, discount: off, total } = totals.ok ? totals.totals : NO_TOTALS;
  const payload = payloadOf(draft);
  const matches = matchMembers(pack.members, memberQuery);
  const member = draft.customer.kind === 'member' ? draft.customer : null;
  const hasItems = draft.lines.length > 0;
  const count = itemCount(draft.lines);
  // A laptop keeps the items beside the sale, so Items and Cart are one pane there.
  const shown: Step = desktop && step === 'items' && hasItems ? 'cart' : step;

  // Over the limit of one offline sale: said while the cart fills, not after Save (T237).
  const overLimit = total > pack.caps.saleMax;

  const change = (patch: Partial<Draft>) => {
    setProblem(null);
    setDraft((d) => emptied({ ...d, ...patch }));
  };
  const added = () => {
    if (step === 'final') setStep('cart');
  };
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
      added();
      return;
    }
    setPicking({ item, index: null });
  };
  const doneChoices = (line: BasketLine) => {
    const index = picking?.index ?? null;
    const rest = index === null ? draft.lines : draft.lines.filter((_, i) => i !== index);
    change({ lines: addLine(rest, line) });
    if (index === null) added();
    setPicking(null);
  };
  const goTo = (next: Step) => {
    if (next !== 'items' && !hasItems) return;
    setStep(next);
  };

  // Step changes on a phone move focus to the step's heading; the header's back arrow goes one step back.
  React.useEffect(() => {
    if (desktop) return;
    if (step !== 'items') heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, desktop]);
  useStepBack(() => {
    if (shown === 'items' || (desktop && shown === 'cart')) return false;
    setStep(shown === 'final' ? 'cart' : 'items');
    return true;
  });

  const save = () => {
    if (!payload || !offline.runtime) return;
    const runtime = offline.runtime;
    void action
      .run(async () => {
        const result = await runtime.save({ clientKey, payload });
        // Refused: thrown, so the button never says Saved (T237).
        if (!result.ok) throw new SaleRefused(result.problem);
        return result.sale;
      })
      .then((sale) => {
        setProblem(null);
        setSaved(sale);
      })
      .catch((err: unknown) => {
        if (err instanceof SaleRefused) {
          setProblem(err.problem);
          return;
        }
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
    setReceived(0);
    setStep('items');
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
        received={received}
        onNext={startNext}
      />
    );
  }

  const subs: Record<Step, string> = {
    items: hasItems ? N.basket.count(count) : N.stepTapToAdd,
    cart: totals.ok ? formatPeso(total) : N.basket.count(count),
    final: W.walkIn,
  };
  const memberField = (
    <div className="flex flex-col gap-2">
      <p className="text-base font-bold">{W.member}</p>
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
  );
  const cartStep = (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2" aria-labelledby="offline-sale-how">
        <h2
          id="offline-sale-how"
          ref={desktop ? undefined : heading}
          tabIndex={-1}
          className="text-base font-bold outline-none"
        >
          {N.cart.how}
        </h2>
        <TypeTiles types={TYPES} value="walk_in" onChange={() => undefined} offline />
        <p className="text-sm text-muted-foreground">{W.needsInternet}</p>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="offline-sale-title">
        <div className="flex items-center gap-2">
          <h2 id="offline-sale-title" className="flex-1 text-base font-bold">
            {W.basket}
            <span className="font-medium text-muted-foreground tabular-nums">
              {' · '}
              {N.basket.count(count)}
            </span>
          </h2>
          {desktop ? null : (
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5 rounded-full px-3"
              onClick={() => setStep('items')}
            >
              <PlusIcon aria-hidden="true" />
              {N.cart.addItems}
            </Button>
          )}
        </div>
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
      </section>
      {memberField}
    </div>
  );
  const chargeStep = (
    <div className="flex flex-col gap-6">
      <h2 ref={desktop ? undefined : heading} tabIndex={-1} className="sr-only outline-none">
        {N.steps.charge}
      </h2>
      <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-primary ring-1 ring-border">
          <StoreIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-sm font-semibold tabular-nums">
            {N.dot(W.walkIn, N.basket.summary(count, formatPeso(total)))}
          </p>
          <p className="truncate text-xs text-muted-foreground">{member?.name ?? W.cash}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="h-11 shrink-0 px-2 text-primary md:h-9"
          onClick={() => setStep('cart')}
        >
          {N.schedule.editCart}
        </Button>
      </div>
      <div className="flex flex-col items-center gap-0.5 py-1">
        <span className="text-sm font-medium text-muted-foreground">{offlineWords.slip.paid}</span>
        <span className="text-4xl font-bold tracking-tight tabular-nums">{formatPeso(total)}</span>
        {off > 0 ? (
          <s className="text-sm text-muted-foreground tabular-nums">{formatPeso(subtotal)}</s>
        ) : null}
      </div>
      {pack.pro && payload ? (
        <OfflineDiscountRow
          discount={draft.discount}
          onChange={(discount) => change({ discount })}
          items={subtotal}
          off={off}
          sale={payload}
        />
      ) : null}
      <CashReceived total={total} received={received} onReceived={setReceived} />
    </div>
  );
  const shownProblem = overLimit ? 'over_sale_cap' : problem;
  const problemNotice = shownProblem ? (
    <Notice tone="error" icon={<TriangleAlertIcon className="size-4" />}>
      {problemWords(shownProblem, pack)}
    </Notice>
  ) : null;
  const primary = (className: string) =>
    shown === 'final' ? (
      <AsyncButton
        type="button"
        status={action.status}
        busyLabel={W.saving}
        doneLabel={W.savedDone}
        disabled={!hasItems || overLimit}
        onClick={save}
        className={className}
      >
        {W.save(formatPeso(total))}
      </AsyncButton>
    ) : (
      <Button
        type="button"
        className={cn('gap-2', className)}
        disabled={!hasItems}
        onClick={() => goTo('final')}
      >
        {hasItems ? N.cart.toCharge(formatPeso(total)) : N.problems.empty_basket}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    );

  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6 md:px-6 md:pt-6" data-testid="offline-sale">
      {desktop ? null : (
        <StepBar step={step} final="charge" canMove={hasItems} subs={subs} onStep={goTo} />
      )}
      {noteHidden ? null : (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-warning/20 bg-warning-soft py-1 pr-1 pl-3 text-sm font-medium text-warning-text"
        >
          <CloudOffIcon aria-hidden="true" className="size-4 shrink-0" />
          <p className="min-w-0 flex-1">{W.bannerShort(label)}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={W.hideBanner}
            onClick={hideNote}
            className="size-11 shrink-0 text-warning-text hover:bg-warning/10 hover:text-warning-text md:size-9"
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start xl:grid-cols-5">
        <div
          className={cn(desktop || step === 'items' ? 'block' : 'hidden', 'min-w-0 xl:col-span-3')}
        >
          <ItemGrid
            catalog={catalog}
            now={now}
            countOf={(itemId) => qtyOfItem(draft.lines, itemId)}
            onPick={pick}
          />
        </div>
        {desktop ? (
          <aside
            aria-label={W.basket}
            className="sticky top-20 flex max-h-fill-24 flex-col overflow-hidden rounded-2xl border bg-card elevation-sm xl:col-span-2"
          >
            <div className="shrink-0 border-b px-3 pt-3 pb-2">
              <StepBar step={shown} final="charge" canMove={hasItems} subs={subs} onStep={goTo} />
            </div>
            <ScrollHint key={shown} className="min-h-24 px-4 py-4">
              {shown === 'final' ? chargeStep : cartStep}
            </ScrollHint>
            <div className="flex shrink-0 flex-col gap-3 border-t bg-card px-4 py-3">
              {problemNotice}
              {primary('h-11 w-full text-base font-semibold')}
            </div>
          </aside>
        ) : step === 'cart' ? (
          <div className="flex flex-col gap-4">
            {cartStep}
            {problemNotice}
          </div>
        ) : step === 'final' ? (
          <div className="flex flex-col gap-4">
            {chargeStep}
            {problemNotice}
          </div>
        ) : null}
      </div>
      <RootMark mark="step-bar" on={!desktop} />
      <div
        className={cn(
          'pointer-events-none sticky bottom-4 z-30 mt-2 flex justify-center pb-safe',
          desktop && 'hidden',
        )}
      >
        <div className="pointer-events-auto flex w-full items-center gap-2 rounded-full border border-border bg-card p-1.5 elevation-md">
          {step === 'items' ? (
            <>
              <span
                className={cn(
                  'min-w-0 flex-1 pl-3 text-sm font-semibold tabular-nums',
                  hasItems ? 'truncate' : 'line-clamp-2 leading-tight',
                )}
              >
                {hasItems ? N.basket.summary(count, formatPeso(total)) : N.basket.empty}
              </span>
              <Button
                type="button"
                className="h-11 shrink-0 gap-1.5 rounded-full px-5 font-semibold"
                disabled={!hasItems}
                onClick={() => goTo('cart')}
              >
                {N.next}
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            </>
          ) : (
            primary('h-12 w-full min-w-0 rounded-full px-5 text-base font-semibold')
          )}
        </div>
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

/** Cash received with quick amounts and the change to give (T185, T187): shown only, never saved. */
function CashReceived({
  total,
  received,
  onReceived,
}: {
  total: number;
  received: number;
  onReceived: (centavos: number) => void;
}) {
  if (total <= 0) return null;
  const changeDue = received - total;
  return (
    <div className="flex flex-col gap-2">
      <Field>
        <FieldLabel htmlFor="offline-sale-received">{N.charge.received}</FieldLabel>
        <PesoInput
          id="offline-sale-received"
          value={received}
          onChange={onReceived}
          placeholder={pesoText(total)}
          enterKeyHint="done"
        />
      </Field>
      <ToggleGroup
        value={received > 0 ? [String(received)] : []}
        onValueChange={(next) => {
          const picked = Number(next[0]);
          if (Number.isFinite(picked) && picked > 0) onReceived(picked);
        }}
        aria-label={N.charge.received}
        spacing={2}
        className="grid w-full grid-cols-4"
      >
        {cashPresets(total).map((amount, i) => (
          <ToggleGroupItem
            key={amount}
            value={String(amount)}
            variant="outline"
            className="h-11 px-1 text-sm font-semibold tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground md:h-9"
          >
            {i === 0 ? N.charge.exact : formatPeso(amount)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {received > 0 ? (
        changeDue >= 0 ? (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-success-text"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <HandCoinsIcon aria-hidden="true" className="size-5" />
              {N.charge.change}
            </span>
            <span className="text-2xl font-bold tabular-nums">{formatPeso(changeDue)}</span>
          </div>
        ) : (
          <Notice tone="warning" icon={<CircleAlertIcon className="size-4" />}>
            {N.charge.short(formatPeso(-changeDue))}
          </Notice>
        )
      ) : null}
    </div>
  );
}

function SavedSale({
  sale,
  pack,
  memberName,
  received,
  onNext,
}: {
  sale: OfflineSale;
  pack: OfflinePack;
  memberName: string | null;
  received: number;
  onNext: () => void;
}) {
  const [printing, setPrinting] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => heading.current?.focus(), []);
  const sentNo = sale.state === 'sent' && sale.result ? orderNoLabel(sale.result.orderNo) : null;
  const changeDue = received > 0 ? received - sale.totals.total : 0;
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 pt-6 pb-10 md:px-6 lg:grid-cols-2 lg:items-start">
      <div
        className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-5 text-center elevation-sm md:p-6"
        data-testid="offline-saved"
      >
        <span className="animate-in zoom-in-50 fade-in-0 flex size-16 items-center justify-center rounded-full bg-success text-success-foreground duration-slow motion-reduce:animate-none">
          <DrawnCheckIcon className="size-9" />
        </span>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold tabular-nums outline-none">
          {sentNo ? W.sentNow(sentNo) : W.savedTitle(sale.label)}
        </h2>
        <p className="max-w-md text-sm text-muted-foreground">{W.savedBody}</p>
        <p className="text-3xl font-bold tabular-nums">{formatPeso(sale.totals.total)}</p>
        {changeDue > 0 ? (
          <div
            role="status"
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-success-text"
          >
            <span className="text-sm font-semibold">{N.done.change}</span>
            <span className="text-3xl font-bold tabular-nums">{formatPeso(changeDue)}</span>
          </div>
        ) : null}
        <div className="flex w-full flex-col gap-2">
          <Button className="h-12 w-full gap-2 text-base font-semibold" onClick={onNext}>
            <PlusIcon aria-hidden="true" />
            {W.next}
          </Button>
          <Button
            variant="outline"
            className="h-11 w-full gap-2 md:h-9"
            onClick={() => setPrinting(true)}
          >
            <PrinterIcon aria-hidden="true" />
            {W.print}
          </Button>
        </div>
      </div>
      <section aria-label={N.done.slip} className="flex flex-col items-center">
        <div className="w-full max-w-sm">
          <OfflineSlip sale={sale} pack={pack} memberName={memberName} />
        </div>
      </section>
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

/** "Senior discount", or the plain word for pesos off. Never the card's number or name (T231). */
function slipDiscount({ payload: { discount } }: OfflineSale): string {
  const cards = discount?.kind === 'cards' ? discount.cards.map((card) => card.kind) : [];
  return discountLabel(cards, 0) ?? discountWords.title;
}

/** The slip of an offline sale (18A, T190): "Sale A-12" with an Offline tag, paid cash, no QR, "Not a receipt". */
function OfflineSlip({
  sale,
  pack,
  memberName,
}: {
  sale: OfflineSale;
  pack: OfflinePack;
  memberName: string | null;
}) {
  const shop = useShop();
  const S = offlineWords.slip;
  const lines = pricedLines(sale.payload.lines, pack);
  const items: ThermalReceiptItem[] = lines.map((l, i) => ({
    key: `line-${i}`,
    name: `${l.qty}x ${l.name}`,
    price: formatPeso(l.lineTotal),
    details: [...l.optionLabels, ...(l.note ? [l.note] : [])],
  }));
  return (
    <ThermalReceiptCard
      storeName={shop.name}
      orderId={sale.label}
      date={formatManila(sale.createdAt, 'datetime')}
      header={
        <div className="flex flex-col gap-1">
          <p className="text-center text-sm font-bold tracking-widest uppercase">{shop.name}</p>
          {/* T190: a normal-size title with a small Offline tag, like the online slip's order line. */}
          <p className="mt-1 flex items-center justify-between gap-2">
            <span className="text-lg font-bold tabular-nums">{S.title(sale.label)}</span>
            <span className="rounded border border-current px-1.5 text-xs font-bold tracking-wider uppercase">
              {S.tag}
            </span>
          </p>
          <p className="text-xs tabular-nums">{formatManila(sale.createdAt, 'datetime')}</p>
          {memberName ? <p className="text-sm font-semibold">{memberName}</p> : null}
        </div>
      }
      items={items}
      subtotalLabel={offlineWords.sale.basket}
      subtotal={formatPeso(sale.totals.subtotal)}
      {...(sale.totals.discount > 0
        ? { taxLabel: slipDiscount(sale), tax: formatPeso(-sale.totals.discount) }
        : {})}
      totalLabel={S.paid}
      total={formatPeso(sale.totals.total)}
      footer={S.footer}
      code={<p className="w-full text-center text-xs">{S.later}</p>}
    />
  );
}

/** Prints the offline slip through the browser print dialog. */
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
  const paper = useTicketPaper();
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
      <OfflineSlip sale={sale} pack={pack} memberName={memberName} />
    </div>,
    document.body,
  );
}
