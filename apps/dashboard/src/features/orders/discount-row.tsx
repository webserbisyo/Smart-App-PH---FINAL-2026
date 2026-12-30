import * as React from 'react';
import {
  BadgePercentIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  HourglassIcon,
  XIcon,
} from 'lucide-react';
import {
  askWords,
  discountWords,
  errorWords,
  formatPeso,
  giveBackWords,
  type Actor,
  type BoardOrder,
  type DiscountInput,
  type OrderDiscount,
  type OwnerOrder,
  type OwnerOrderPayload,
  type Quote,
} from '@smartapp/core';
import { errorCodeOf, useAsk, useSetDiscount, useStopAsk } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { firstName } from '@/app/asks/ask-card';
import { saleCostOf, type SaleCost } from '@/app/asks/ask-flow';
import { useSupport } from '@/app/support';
import { StaffFace } from '@/app/team/staff-face';
import { useIsPro } from '@/app/use-is-pro';
import { useOnlineStatus } from '@/app/use-online-status';
import { useOwnerFirstName } from '@/app/use-owner-name';
import { lookOfGiven, lookOfInput, lookOfVoucher, type DiscountLook } from './discount-look.js';
import { DiscountSheet, type AskingDiscount } from './discount-sheet.js';

const W = discountWords;

/** A discount can be given: part of Pro, and never by somebody helping the shop. */
function useMayGive(): boolean {
  const helping = useSupport() !== null;
  const { pro } = useIsPro();
  return pro && !helping;
}

function AddButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 w-full gap-2 border-dashed font-bold"
      disabled={disabled}
      onClick={onClick}
    >
      <BadgePercentIcon aria-hidden="true" />
      {W.add}
    </Button>
  );
}

/** The discount that is on: what it is, for whom, how much, and a way to take it off. */
function OnRow({
  look,
  amount,
  children,
  disabled = false,
  onRemove,
}: {
  look: DiscountLook;
  amount: number;
  children?: React.ReactNode;
  disabled?: boolean;
  onRemove?: (() => void) | undefined;
}) {
  return (
    <div
      className={cn(
        'motion-safe:animate-in motion-safe:zoom-in-95 flex items-center gap-3 rounded-2xl border bg-card p-2 pl-3',
        !onRemove && 'pr-3',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', look.tone)}
      >
        <look.icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="text-sm font-bold">{look.label}</span>
        <span className="text-xs wrap-anywhere text-muted-foreground">{look.line}</span>
        {children}
      </span>
      {amount > 0 ? (
        <span className="shrink-0 text-lg font-extrabold tabular-nums">−{formatPeso(amount)}</span>
      ) : null}
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          disabled={disabled}
          aria-label={W.remove}
          onClick={onRemove}
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** What became of the question while its window was closed: one tap goes on where it was. */
function AskingRow({ asking, onOpen }: { asking: AskingDiscount; onOpen: () => void }) {
  const ask = useAsk(asking.askId).data;
  const amount = formatPeso(asking.amount);
  const by = ask?.answer?.by ?? null;
  const waiting = !ask || ask.status === 'waiting';
  const yes = ask?.status === 'yes' && by;
  const title = waiting
    ? W.waiting(amount)
    : yes
      ? askWords.open.yes(firstName(yes), amount)
      : by
        ? W.saidNo(firstName(by))
        : W.noAnswer;
  const line = waiting ? W.waitingLine : yes ? askWords.open.useDiscount : W.seeWhy;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'motion-safe:animate-in motion-safe:fade-in flex min-h-16 w-full items-center gap-3 rounded-2xl p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
        waiting
          ? 'bg-primary-soft text-primary'
          : yes
            ? 'bg-success-soft text-success-text'
            : 'bg-warning-soft text-warning-text',
      )}
    >
      {by ? (
        <StaffFace person={by} badge={false} />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card"
        >
          {waiting ? <HourglassIcon className="size-5" /> : <CircleAlertIcon className="size-5" />}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col" role="status">
        <span className="text-sm font-bold tabular-nums">{title}</span>
        <span className="text-xs">{line}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
    </button>
  );
}

const NOTHING: SaleDiscount = { discount: null, asking: null, voucherCode: null };

export interface SaleDiscount {
  discount: DiscountInput | null;
  asking: AskingDiscount | null;
  // A voucher's code (T241): in the place of a discount.
  voucherCode: string | null;
}

/** Under the total of a sale that is not an order yet (T231): add one, wait for a yes, or see the one that is on. */
export function SaleDiscountRow({
  value,
  onChange,
  cost,
  off,
  voucher,
  voucherNo,
  sale,
}: {
  value: SaleDiscount;
  onChange: (value: SaleDiscount) => void;
  cost: SaleCost;
  // What the server says it takes off now.
  off: number;
  voucher: Quote['voucher'];
  // Why the code can't be used on this sale, as the counter reads it.
  voucherNo: string | null;
  // The sale without a discount: what a yes is asked for.
  sale: OwnerOrderPayload;
}) {
  const online = useOnlineStatus();
  const may = useMayGive();
  const [open, setOpen] = React.useState(false);
  const { discount, asking, voucherCode } = value;
  const said = useAsk(discount?.kind === 'pesos' ? discount.askId : null).data?.answer?.by;
  if (discount)
    return (
      <OnRow
        look={lookOfInput(discount, said ? firstName(said) : null)}
        amount={off}
        onRemove={() => onChange(NOTHING)}
      />
    );
  if (voucherCode)
    return (
      <OnRow
        look={lookOfVoucher(voucherCode, voucher?.title ?? null)}
        amount={voucher?.amount ?? 0}
        onRemove={() => onChange(NOTHING)}
      >
        {voucherNo ? (
          <span role="alert" className="pt-0.5 text-sm font-semibold text-destructive-text">
            {voucherNo}
          </span>
        ) : null}
      </OnRow>
    );
  if (!may && !asking) return null;
  return (
    <>
      {asking ? (
        <AskingRow asking={asking} onOpen={() => setOpen(true)} />
      ) : (
        <AddButton disabled={!online || cost.items === 0} onClick={() => setOpen(true)} />
      )}
      <DiscountSheet
        open={open}
        onClose={() => setOpen(false)}
        cost={cost}
        target={{ sale }}
        asking={asking}
        onAsking={(next) => onChange({ ...NOTHING, asking: next })}
        onTake={(next) => onChange({ ...NOTHING, discount: next })}
        onVoucher={(code) => onChange({ ...NOTHING, voucherCode: code })}
      />
    </>
  );
}

/**
 * The same on a sale made without internet (T248): cards and pesos off, worked out on the phone. A voucher and a yes need
 * the server.
 */
export function OfflineDiscountRow({
  discount,
  onChange,
  items,
  off,
  sale,
}: {
  discount: DiscountInput | null;
  onChange: (discount: DiscountInput | null) => void;
  items: number;
  off: number;
  sale: OwnerOrderPayload;
}) {
  const [open, setOpen] = React.useState(false);
  if (discount)
    return (
      <OnRow look={lookOfInput(discount, null)} amount={off} onRemove={() => onChange(null)} />
    );
  return (
    <>
      <AddButton disabled={items === 0} onClick={() => setOpen(true)} />
      <DiscountSheet
        offline
        open={open}
        onClose={() => setOpen(false)}
        cost={{ items, fee: 0 }}
        target={{ sale }}
        asking={null}
        onAsking={() => undefined}
        onTake={onChange}
      />
    </>
  );
}

/** Whether a sale has to wait: nobody answered yet, or there is a yes nobody used. */
export function useDiscountWaits(asking: AskingDiscount | null): boolean {
  const status = useAsk(asking?.askId ?? null).data?.status;
  return asking !== null && (status === undefined || status === 'waiting' || status === 'yes');
}

/** Takes the question of a sale back when the sale is started over. A question that is over already stays so. */
export function useDropAsking(): (asking: AskingDiscount | null) => void {
  const { mutateAsync } = useStopAsk();
  return React.useCallback(
    (asking) => {
      if (asking) mutateAsync({ id: asking.askId }).catch(() => undefined);
    },
    [mutateAsync],
  );
}

/** "Jen gave it, Maria said yes", with their faces; the owner's own login has none. */
function GivenBy({ given }: { given: OrderDiscount }) {
  const owner = useOwnerFirstName() ?? giveBackWords.owner;
  const name = (actor: Actor) => (actor.kind === 'staff' ? firstName(actor.person) : owner);
  const yes = given.kind === 'pesos' ? given.yes : null;
  if (given.by.kind !== 'staff') return null;
  return (
    <span className="flex items-center gap-1.5 pt-1 text-xs font-semibold">
      <StaffFace person={given.by.person} size="sm" badge={false} />
      {yes ? W.gaveYes(name(given.by), name(yes)) : W.gave(name(given.by))}
    </span>
  );
}

/** On an order (T231): the discount it has and who gave it, or a way to give one while the order is still open. */
export function OrderDiscountRow({
  order,
  detail,
  slug,
  open: orderOpen,
}: {
  order: BoardOrder;
  detail: OwnerOrder;
  slug: string;
  // It can still change.
  open: boolean;
}) {
  const online = useOnlineStatus();
  const may = useMayGive();
  const change = useSetDiscount(slug);
  const [open, setOpen] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const { given, voucher } = detail;
  const cost = saleCostOf(detail);
  const set = (discount: DiscountInput | null) =>
    change.mutateAsync({ orderId: order.id, input: { version: detail.version, discount } });
  const add = orderOpen && may && !given && !voucher && detail.askId === null;
  return (
    <>
      {given ? (
        <OnRow
          look={lookOfGiven(given)}
          amount={given.amount}
          disabled={!online || change.isPending}
          onRemove={orderOpen ? () => setConfirming(true) : undefined}
        >
          <GivenBy given={given} />
        </OnRow>
      ) : null}
      {voucher ? (
        <OnRow
          look={lookOfVoucher(voucher.code, voucher.title)}
          amount={voucher.amount}
          disabled={!online || change.isPending}
          onRemove={orderOpen ? () => setConfirming(true) : undefined}
        />
      ) : null}
      {add ? (
        <AddButton disabled={!online || cost.items === 0} onClick={() => setOpen(true)} />
      ) : null}
      <DiscountSheet
        open={open}
        onClose={() => setOpen(false)}
        cost={cost}
        target={{ orderId: order.id }}
        detail={detail}
        asking={null}
        onAsking={() => undefined}
        onTake={async (discount) => {
          await set(discount);
        }}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {voucher ? W.confirmOff.voucherTitle(voucher.code) : W.confirmOff.title}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {(voucher ? W.confirmOff.voucher : W.confirmOff.line)(
                formatPeso(
                  cost.items + cost.fee + (voucher?.kind === 'delivery' ? voucher.amount : 0),
                ),
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{W.keep}</AlertDialogCancel>
            <AlertDialogAction
              className="h-11 md:h-9"
              onClick={() => {
                setConfirming(false);
                set(null)
                  .then(() =>
                    notify({ title: voucher ? W.voucherOff : W.removed, tone: 'success' }),
                  )
                  .catch((err: unknown) =>
                    notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                  );
              }}
            >
              {W.confirmOff.button}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
