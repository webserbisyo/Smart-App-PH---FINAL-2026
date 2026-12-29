import * as React from 'react';
import {
  ArrowRightIcon,
  ChevronRightIcon,
  Clock3Icon,
  HandCoinsIcon,
  HourglassIcon,
} from 'lucide-react';
import {
  askWords,
  discountWords,
  formatPeso,
  giveBackWords,
  giveLaterWords,
  type Actor,
  type OrderPayment,
  type OwnerOrder,
} from '@smartapp/core';
import { useAsk } from '@smartapp/data';
import { cn } from 'cn';
import { firstName } from '@/app/asks/ask-card';
import { itemsText } from '@/app/asks/money-look';
import { useNow } from '@/app/orders/use-now';
import { StaffFace } from '@/app/team/staff-face';
import { sinceText } from '@/app/team/when';
import { AskDialog } from './ask-dialog.js';

const W = giveBackWords;

/** "Jen → Maria said yes": a person of the team with their face; the owner's own login has none. */
export function WhoGave({ by, yes }: { by: Actor | null; yes: Actor | null }) {
  if (by?.kind !== 'staff') return null;
  const said = yes?.kind === 'staff' ? yes.person : null;
  return (
    <span className="flex flex-wrap items-center gap-1.5 pt-1.5 text-xs font-semibold">
      <StaffFace person={by.person} size="sm" badge={false} />
      {yes ? (
        <>
          {firstName(by.person)}
          <ArrowRightIcon aria-hidden="true" className="size-3.5" />
          {said ? <StaffFace person={said} size="sm" badge={false} /> : null}
          {askWords.saidYes(said ? firstName(said) : giveBackWords.owner)}
        </>
      ) : (
        W.alone(firstName(by.person))
      )}
    </span>
  );
}

/** On the order itself (T230): how much went back for which items, who gave it and who said yes. */
export function GivenBack({ rows }: { rows: readonly OrderPayment[] }) {
  const now = useNow(30_000);
  const backs = rows.flatMap((r) => (r.back ? [{ ...r, back: r.back }] : []));
  if (backs.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {backs.map((row) => (
        <li
          key={row.id}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 flex items-center gap-3 rounded-2xl bg-warning-soft p-3 text-warning-text"
        >
          <HandCoinsIcon aria-hidden="true" className="size-6 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-bold">{W.given(row.back.why)}</span>
            <span className="text-xs wrap-anywhere">
              {itemsText(row.back.items)} · {askWords.by(row.method)} · {sinceText(row.at, now)}
            </span>
            <WhoGave by={row.by} yes={row.yes} />
          </span>
          <span className="shrink-0 text-lg font-extrabold tabular-nums">
            −{formatPeso(row.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Money of this order the shop still has to send. */
export function StillToSend({ detail }: { detail: OwnerOrder }) {
  const now = useNow(30_000);
  if (detail.promises.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {detail.promises.map((p) => (
        <li
          key={p.askId}
          className="flex items-center gap-3 rounded-2xl border border-warning/50 p-3 text-sm"
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
          >
            <Clock3Icon className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold tabular-nums">
              {giveLaterWords.onOrder(formatPeso(p.amount))}
            </span>
            <span className="text-xs text-muted-foreground">{giveLaterWords.onOrderLine}</span>
            <span className="text-xs wrap-anywhere text-muted-foreground">
              {[itemsText(p.items), firstName(p.by), sinceText(p.at, now)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * This person's own question about the order, when its window was closed or the page loaded again: one tap goes
 * on where it was, and a yes shows here by itself.
 */
export function OpenAsk({ detail }: { detail: OwnerOrder }) {
  const [open, setOpen] = React.useState(false);
  // Kept while the window closes, after the order let go of its question.
  const [askId, setAskId] = React.useState(detail.askId);
  if (detail.askId && detail.askId !== askId) setAskId(detail.askId);
  const ask = useAsk(detail.askId).data;
  const kept = useAsk(askId);
  const yes = ask?.status === 'yes' ? ask.answer : null;
  const show = detail.askId !== null && ask !== undefined && (ask.status === 'waiting' || yes);
  const amount = ask ? formatPeso(ask.amount) : '';
  const discount = kept.data?.cause === 'discount';
  return (
    <>
      {show ? (
        <div className="border-b p-4">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              'flex min-h-16 w-full items-center gap-3 rounded-2xl p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
              yes ? 'bg-success-soft text-success-text' : 'bg-primary-soft text-primary',
            )}
          >
            {yes ? (
              <StaffFace person={yes.by} badge={false} />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card"
              >
                <HourglassIcon className="size-5" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col" role="status">
              <span className="text-sm font-bold tabular-nums">
                {yes
                  ? askWords.open.yes(firstName(yes.by), amount)
                  : discount
                    ? discountWords.waiting(amount)
                    : askWords.open.waiting(amount)}
              </span>
              <span className="text-xs">
                {yes
                  ? discount
                    ? askWords.open.useDiscount
                    : askWords.open.use
                  : askWords.open.line}
              </span>
            </span>
            <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
          </button>
        </div>
      ) : null}
      <AskDialog
        open={open}
        askId={askId}
        title={discount ? discountWords.title : W.title}
        detail={detail}
        onClose={() => setOpen(false)}
        onDone={() => setOpen(false)}
      />
    </>
  );
}
