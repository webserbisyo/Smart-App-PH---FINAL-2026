// The sales on this phone (T180): what is waiting to send, what needs a look, and what was sent in the last
// 7 days. Send now, Try again and Save a copy; and the dialog that holds Log out while sales are not sent
// (decision 11A). A lazy chunk: it loads only on a phone that sells offline, when opened.
import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  DownloadIcon,
  LoaderCircleIcon,
  SendIcon,
} from 'lucide-react';
import { formatManila, formatPeso, offlineWords, type OfflineSale } from '@smartapp/core';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import { useNow } from '../orders/use-now.js';
import { useOfflineSales } from './offline-context.js';

const W = offlineWords.unsent;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Downloads every record on this phone as one JSON file (support can read it; nothing is sent). */
export async function saveCopyFile(exportCopy: () => Promise<string>): Promise<void> {
  const text = await exportCopy();
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `smartapp-offline-sales-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stateLine(sale: OfflineSale): { words: string; icon: React.ReactNode; tone: string } {
  if (sale.state === 'sent') {
    return {
      words: W.states.sent(sale.result ? orderNoLabel(sale.result.orderNo) : ''),
      icon: <CircleCheckIcon aria-hidden="true" />,
      tone: 'text-success-text',
    };
  }
  if (sale.state === 'needs_check') {
    return {
      words: W.states.needs_check,
      icon: <CircleAlertIcon aria-hidden="true" />,
      tone: 'text-destructive-text',
    };
  }
  if (sale.state === 'sending') {
    return {
      words: W.states.sending,
      icon: (
        <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ),
      tone: 'text-info-text',
    };
  }
  return {
    words: W.states.queued,
    icon: <ClockIcon aria-hidden="true" />,
    tone: 'text-warning-text',
  };
}

function SaleRow({
  sale,
  onRetry,
  onOpen,
}: {
  sale: OfflineSale;
  onRetry: (key: string) => void;
  onOpen: () => void;
}) {
  const state = stateLine(sale);
  return (
    <li className="flex flex-col gap-1 py-3" data-testid="offline-sale-row">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold tabular-nums">{sale.label}</p>
        <p className="font-semibold tabular-nums">{formatPeso(sale.totals.total)}</p>
      </div>
      <p className="text-sm text-muted-foreground">{formatManila(sale.createdAt, 'datetime')}</p>
      <div className="flex items-center justify-between gap-3">
        {sale.result ? (
          <Link
            to="/orders"
            search={{ order: sale.result.orderId }}
            onClick={onOpen}
            className={cn(
              'flex min-h-11 items-center gap-1.5 text-sm underline-offset-4 hover:underline md:min-h-0 [&_svg]:size-4',
              state.tone,
            )}
          >
            {state.icon}
            {state.words}
          </Link>
        ) : (
          <p className={cn('flex items-center gap-1.5 text-sm [&_svg]:size-4', state.tone)}>
            {state.icon}
            {state.words}
          </p>
        )}
        {sale.state === 'needs_check' ? (
          <Button
            variant="outline"
            size="sm"
            className="h-11 md:h-8"
            onClick={() => onRetry(sale.clientKey)}
          >
            {W.tryAgain}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

export function UnsentSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { runtime, view } = useOfflineSales();
  const [sending, setSending] = React.useState(false);
  const now = useNow(60_000).getTime();
  if (!runtime || !view) return null;
  const waiting = view.sales.filter((s) => s.state !== 'sent');
  const sent = view.sales.filter(
    (s) => s.state === 'sent' && s.sentAt !== null && now - new Date(s.sentAt).getTime() < WEEK_MS,
  );

  const sendNow = async () => {
    setSending(true);
    try {
      await runtime.sendNow();
      const after = await runtime.read();
      const left = after.sales.filter((s) => s.state !== 'sent').length;
      if (after.signedOut) notify({ title: W.signedOut, tone: 'error' });
      else if (left === 0) notify({ title: W.sentAll, tone: 'success' });
      else if (!navigator.onLine) notify({ title: W.stillOffline, tone: 'info' });
    } finally {
      setSending(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={W.title}
      description={W.body}
      scroll
    >
      <div className="flex flex-col gap-4">
        {view.signedOut ? (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{W.signedOut}</p>
        ) : null}
        {view.counts.quarantined > 0 ? (
          <p className="rounded-xl bg-warning-soft p-3 text-sm text-warning-text">
            {W.stored(view.counts.quarantined)}
          </p>
        ) : null}
        {waiting.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheckIcon className="size-4 text-success-text" aria-hidden="true" />
            {W.empty}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {waiting.map((sale) => (
              <SaleRow
                key={sale.clientKey}
                sale={sale}
                onRetry={(key) => void runtime.retry(key)}
                onOpen={() => onOpenChange(false)}
              />
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            className="h-11 md:h-9"
            disabled={sending || waiting.length === 0}
            onClick={() => void sendNow()}
          >
            {sending ? (
              <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden />
            ) : (
              <SendIcon aria-hidden />
            )}
            {sending ? W.sending : W.sendNow}
          </Button>
          <Button
            variant="outline"
            className="h-11 md:h-9"
            onClick={() => void saveCopyFile(() => runtime.exportCopy())}
          >
            <DownloadIcon aria-hidden />
            {W.saveCopy}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{W.copyHint}</p>
        {sent.length > 0 ? (
          <section className="flex flex-col gap-1" aria-labelledby="offline-sent-title">
            <h3 id="offline-sent-title" className="text-sm font-semibold">
              {W.sentTitle}
            </h3>
            <ul className="flex flex-col divide-y divide-border">
              {sent.map((sale) => (
                <SaleRow
                  key={sale.clientKey}
                  sale={sale}
                  onRetry={() => undefined}
                  onOpen={() => onOpenChange(false)}
                />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

/** Log out waits while sales are on this phone (11A): send them, save a copy, or stay. */
export function LogoutGuard({
  open,
  onOpenChange,
  onOpenList,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenList: () => void;
}) {
  const { runtime, unsent } = useOfflineSales();
  const L = offlineWords.logout;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{L.title(unsent)}</AlertDialogTitle>
          <AlertDialogDescription>{L.body}</AlertDialogDescription>
        </AlertDialogHeader>
        {runtime ? (
          <Button
            variant="link"
            className="h-11 self-start px-0 md:h-9"
            onClick={() => void saveCopyFile(() => runtime.exportCopy())}
          >
            <DownloadIcon aria-hidden />
            {L.saveCopy}
          </Button>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{L.stay}</AlertDialogCancel>
          <Button className="h-11 md:h-9" onClick={onOpenList}>
            <SendIcon aria-hidden />
            {L.sendNow}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
