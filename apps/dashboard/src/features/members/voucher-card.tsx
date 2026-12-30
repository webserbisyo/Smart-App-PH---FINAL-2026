import * as React from 'react';
import { EllipsisVerticalIcon, PencilIcon, SendIcon, Trash2Icon } from 'lucide-react';
import {
  errorWords,
  formatPesoShort,
  ownerVoucherWords,
  voucherState,
  type OwnerVoucher,
} from '@smartapp/core';
import { errorCodeOf, useRemoveVoucher, useTurnVoucher } from '@smartapp/data';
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
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { Switch } from '@smartapp/ui/components/switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { VoucherTicket, VOUCHER_LOOK } from '@smartapp/ui/compositions/voucher-ticket';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { cn } from 'cn';
import { HandOver } from '@/app/hand-over';
import { useShop } from '@/app/shop';
import { storefrontVoucherUrl } from '@/app/shop-link';
import { ticketOf } from './voucher-look.js';

const W = ownerVoucherWords;

/** One voucher: its ticket, how far it is, and the switch that stops it. */
export function VoucherCard({
  voucher: v,
  index,
  onChange,
  onShare,
}: {
  voucher: OwnerVoucher;
  index: number;
  onChange: () => void;
  onShare: () => void;
}) {
  const turn = useTurnVoucher();
  const [removing, setRemoving] = React.useState(false);
  const state = voucherState(v, v.used, new Date());
  const ticket = ticketOf(v);
  const flip = (on: boolean) =>
    turn.mutate(
      { id: v.id, on },
      {
        onSuccess: () =>
          notify({ title: on ? W.isReady(v.code) : W.turnedOff(v.code), tone: 'success' }),
        onError: (err) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
      },
    );
  const stopped = state === 'ended' || state === 'all_used';
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-3xl border bg-card p-3 shadow-xs',
        staggerIn(index),
      )}
    >
      <VoucherTicket {...ticket} ended={state !== 'on'} className="flex-1" />
      <div className="flex items-center gap-3 px-1.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="flex justify-between gap-2 text-sm">
            <span className="font-bold whitespace-nowrap tabular-nums">
              {W.usedOf(v.used, v.totalMax)}
            </span>
            <span className="truncate text-muted-foreground tabular-nums">
              {v.used > 0 ? W.sales(formatPesoShort(v.sales)) : W.fresh}
            </span>
          </p>
          {v.totalMax === null ? null : (
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
              <span
                style={cssVars({ '--used': `${Math.min(100, (v.used / v.totalMax) * 100)}%` })}
                className={cn(
                  'block h-full w-(--used) rounded-full',
                  VOUCHER_LOOK[v.gives.kind].tone,
                )}
              />
            </span>
          )}
        </div>
        {/* Its last day or its number is over: Change brings it back, not the switch. */}
        {stopped ? (
          <Badge variant="secondary" className="h-7 px-2.5">
            {W.states[state]}
          </Badge>
        ) : (
          <Switch
            checked={turn.isPending ? turn.variables.on : v.on}
            disabled={turn.isPending}
            aria-label={W.isOn(v.code)}
            onCheckedChange={(on) => flip(on)}
          />
        )}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="h-11 flex-1 gap-2 font-bold"
          onClick={state === 'on' ? onShare : onChange}
        >
          {state === 'on' ? <SendIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
          {state === 'on' ? W.share : W.change}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon"
                className="size-11"
                aria-label={W.more(v.code)}
              />
            }
          >
            <EllipsisVerticalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem className="min-h-11 font-semibold" onClick={onChange}>
              <PencilIcon aria-hidden="true" />
              {W.change}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 font-semibold"
              onClick={() => setRemoving(true)}
            >
              <Trash2Icon aria-hidden="true" />
              {W.remove}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <RemoveVoucher voucher={v} open={removing} onOpenChange={setRemoving} />
    </li>
  );
}

function RemoveVoucher({
  voucher: { id, code },
  open,
  onOpenChange,
}: {
  voucher: OwnerVoucher;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useRemoveVoucher();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{W.removeAsk.title(code)}</AlertDialogTitle>
          <AlertDialogDescription>{W.removeAsk.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{W.removeAsk.no}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(
                { id },
                {
                  onSuccess: () => notify({ title: W.removed(code), tone: 'success' }),
                  onError: (err) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
                },
              )
            }
          >
            {W.removeAsk.yes}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Send it to a chat, or let them scan: the link opens the shop with the code already in. */
export function ShareVoucher({
  voucher,
  onClose,
}: {
  voucher: OwnerVoucher | null;
  onClose: () => void;
}) {
  const shop = useShop();
  const [last, setLast] = React.useState(voucher);
  if (voucher && voucher !== last) setLast(voucher);
  if (!last) return null;
  const link = storefrontVoucherUrl(shop.slug, last.code);
  const { rule, ends } = ticketOf(last);
  return (
    <ResponsiveDialog
      open={voucher !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={W.shareTitle(last.code)}
      description={W.shareLine}
      scroll
    >
      <HandOver
        message={W.shareMessage({
          title: last.title,
          code: last.code,
          shop: shop.name,
          rule: `${rule} · ${ends}`,
          link,
        })}
        strong={[last.code]}
        to={W.to}
        link={link}
        name={last.code}
        steps={W.scanSteps}
      />
    </ResponsiveDialog>
  );
}
