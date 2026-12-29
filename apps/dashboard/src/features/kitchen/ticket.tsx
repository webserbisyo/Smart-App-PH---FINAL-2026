import * as React from 'react';
import {
  BanIcon,
  CheckIcon,
  MessageSquareTextIcon,
  OctagonXIcon,
  PencilLineIcon,
  PlusIcon,
} from 'lucide-react';
import {
  boardStep,
  boardWords,
  changedLately,
  lineExtras,
  moreToMake,
  ordersWords,
  ticketTime,
  type KitchenTicket as Ticket,
  type MakeLine,
  type ShopKind,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { cn } from 'cn';
import { ItemPic } from '@/app/item-pic';
import { CustomerAvatar, customerTitle } from '@/app/orders/customer-avatar';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { StageIcon } from '@/app/orders/stage-icon';
import { stepLabels } from '@/app/orders/step-labels';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { TimeTile } from './time-tile.js';

const W = boardWords;

export interface TicketActions {
  onLine: (line: MakeLine, made: boolean) => void;
  onStep: (ticket: Ticket, to: 'preparing' | 'ready') => Promise<void>;
  // Someone read that it was cancelled.
  onSeen: (ticket: Ticket) => void;
}

/**
 * One order on the kitchen wall, read from two metres away. Its head warms up to amber, then red, as its time runs
 * out, and the minutes are the biggest thing on it. Tap a line when it is done; the last tap makes the button ready.
 */
export function KitchenTicket({
  ticket,
  kind,
  now,
  actions,
  early = false,
}: {
  ticket: Ticket;
  kind: ShopKind;
  now: Date;
  actions: TicketActions;
  // Its time has not come: starting it is possible, not asked for.
  early?: boolean;
}) {
  const cancelled = ticket.status === 'cancelled';
  const time = ticketTime(ticket, now).kind;
  const added = moreToMake(ticket);
  // What waits at the counter is finished: its lines are only there to check a bag against.
  const making = !cancelled && (ticket.status !== 'ready' || added);
  return (
    <article
      aria-label={`${orderNoLabel(ticket.orderNo)}, ${customerTitle(ticket)}`}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs',
        cancelled && 'border-destructive',
      )}
    >
      <header
        className={cn(
          'flex items-center gap-3 border-b px-3.5 py-3 transition-colors',
          (cancelled || time === 'late') && 'border-transparent bg-destructive-soft',
          time === 'soon' && 'border-transparent bg-warning-soft',
        )}
      >
        <CustomerAvatar order={ticket} size="lg" withType />
        <div className="min-w-0 flex-1">
          <p className="text-2xl leading-none font-extrabold tabular-nums">
            {orderNoLabel(ticket.orderNo)}
          </p>
          <p className="line-clamp-2 text-sm leading-tight text-muted-foreground">
            <span className={cn('font-bold', TYPE_LOOK[ticket.type].text)}>
              {ordersWords.types[ticket.type]}
            </span>{' '}
            · {customerTitle(ticket)}
          </p>
        </div>
        {cancelled ? (
          <span className="flex min-w-16 shrink-0 flex-col items-center gap-0.5 rounded-xl bg-destructive px-2.5 py-1.5 text-xs font-bold text-destructive-foreground">
            <BanIcon aria-hidden="true" className="size-5" strokeWidth={2.5} />
            {W.cancelled}
          </span>
        ) : (
          <TimeTile ticket={ticket} now={now} />
        )}
      </header>
      {added ? (
        <Mark icon={PlusIcon}>{W.added}</Mark>
      ) : changedLately(ticket, now) ? (
        <Mark icon={PencilLineIcon}>{W.changed}</Mark>
      ) : null}
      <ul className="flex flex-1 flex-col divide-y">
        {ticket.lines.map((line) => (
          <li key={line.id}>
            {making ? (
              <button
                type="button"
                aria-pressed={line.madeAt !== null}
                onClick={() => actions.onLine(line, line.madeAt === null)}
                className={cn(
                  LINE,
                  'transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  line.madeAt !== null && 'bg-success-soft/50',
                )}
              >
                <LineBody line={line} off={line.madeAt !== null} tick={line.madeAt !== null} />
              </button>
            ) : (
              <div className={LINE}>
                <LineBody line={line} off={cancelled} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {ticket.note && !cancelled ? (
        <p className="flex items-start gap-2 bg-warning-soft px-3.5 py-2.5 text-sm font-bold text-warning-text">
          <MessageSquareTextIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 wrap-break-word">{ticket.note}</span>
        </p>
      ) : null}
      {cancelled ? (
        <div className="flex items-center gap-3 border-t p-2.5 pl-3.5">
          <OctagonXIcon aria-hidden="true" className="size-6 shrink-0 text-destructive-text" />
          <p className="min-w-0 flex-1 leading-tight font-bold text-destructive-text">
            {W.kind[kind].stop}
          </p>
          <Button
            variant="outline"
            className="h-14 min-w-20 text-lg font-extrabold"
            onClick={() => actions.onSeen(ticket)}
          >
            {W.ok}
          </Button>
        </div>
      ) : (
        <Step ticket={ticket} kind={kind} onStep={actions.onStep} early={early} />
      )}
    </article>
  );
}

const LINE = 'flex min-h-18 w-full items-center gap-3 px-3.5 py-2.5 text-left';

function LineBody({ line, off, tick = false }: { line: MakeLine; off: boolean; tick?: boolean }) {
  const extras = lineExtras(line);
  return (
    <>
      <span className="relative shrink-0">
        <ItemPic
          name={line.name}
          photo={line.photo}
          width={128}
          className={cn('size-14', off && 'opacity-40')}
        />
        {tick ? (
          <span
            aria-hidden="true"
            className="motion-safe:animate-in motion-safe:zoom-in-50 absolute inset-0 m-auto flex size-9 items-center justify-center rounded-full bg-success text-success-foreground motion-safe:duration-200"
          >
            <CheckIcon className="size-5" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col', off && 'opacity-60')}>
        <span
          className={cn('text-lg leading-tight font-bold wrap-break-word', off && 'line-through')}
        >
          <span className="font-extrabold tabular-nums">{line.qty}×</span> {line.name}
        </span>
        {extras ? <span className="text-sm text-muted-foreground">{extras}</span> : null}
        {line.note ? (
          <span className="text-sm font-bold wrap-break-word text-warning-text">“{line.note}”</span>
        ) : null}
      </span>
    </>
  );
}

function Mark({ icon: Icon, children }: { icon: typeof PlusIcon; children: string }) {
  return (
    <p className="flex items-center gap-2 bg-info-soft px-3.5 py-2 text-sm font-bold text-info-text">
      <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} />
      {children}
    </p>
  );
}

/** Start, then Ready. A Ready order has no button: the counter hands it over. */
function Step({
  ticket,
  kind,
  onStep,
  early,
}: {
  ticket: Ticket;
  kind: ShopKind;
  onStep: TicketActions['onStep'];
  early: boolean;
}) {
  const action = useAsyncAction();
  const next = boardStep(ticket);
  // The ticket moves on before the check is gone: until then the button keeps the words of what was tapped, and
  // a second tap can't take the next step.
  const [tapped, setTapped] = React.useState(next);
  const step = action.busy ? tapped : next;
  if (step === null) return null;
  const to = step === 'preparing' ? 'preparing' : 'ready';
  const said =
    step === 'lines'
      ? { idle: W.allMade, busy: W.allMadeBusy, done: W.allMade }
      : stepLabels(to, ticket.type, kind);
  const all = ticket.lines.every((l) => l.madeAt !== null);
  return (
    <div className="border-t p-2.5">
      <AsyncButton
        status={action.status}
        busyLabel={said.busy}
        doneLabel={said.done}
        variant={early || (step === 'ready' && !all) ? 'secondary' : 'default'}
        onClick={() => {
          setTapped(step);
          void action.run(() => onStep(ticket, to)).catch(() => undefined);
        }}
        className="h-14 w-full gap-2 text-lg font-extrabold"
      >
        <StageIcon stage={to} kind={kind} />
        {said.idle}
      </AsyncButton>
    </div>
  );
}
