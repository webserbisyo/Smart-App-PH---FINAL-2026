import * as React from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BadgePercentIcon,
  BanknoteArrowUpIcon,
  CheckIcon,
  CircleXIcon,
  HandCoinsIcon,
  PackageOpenIcon,
  PencilIcon,
  PhoneIcon,
  RepeatIcon,
  SearchCheckIcon,
  TriangleAlertIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  ASK_REPLIES,
  askWords,
  callName,
  cashOutFor,
  DISCOUNT_WHY,
  errorWords,
  formatPeso,
  jobText,
  ordersWords,
  RETURN_WHY,
  type Ask,
  type AskCause,
  type AskReply,
} from '@smartapp/core';
import { errorCodeOf, useAnswerAsk } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { ItemPic } from '../item-pic.js';
import { CustomerFace } from '../owner-avatar.js';
import { CustomerAvatar, customerTitle, OrderMeta } from '../orders/customer-avatar.js';
import { useShopKind } from '../shop.js';
import { StaffFace, staffName } from '../team/staff-face.js';
import { sinceText } from '../team/when.js';
import { useOnlineStatus } from '../use-online-status.js';
import { itemsText } from './money-look.js';

const W = askWords;

const CAUSE_ICON: Readonly<Record<AskCause, LucideIcon>> = {
  returned: HandCoinsIcon,
  smaller_order: PencilIcon,
  cancelled: CircleXIcon,
  discount: BadgePercentIcon,
  cash_out: BanknoteArrowUpIcon,
};

/** What they did before today, in the words of what they ask now. */
const EARLIER: Readonly<Record<AskCause, (name: string, n: number) => string>> = {
  returned: W.gaveToday,
  smaller_order: W.gaveToday,
  cancelled: W.gaveToday,
  discount: W.tookOffToday,
  cash_out: W.tookOutToday,
};

const REPLY_ICON: Readonly<Record<AskReply, LucideIcon>> = {
  change_item: RepeatIcon,
  check_item: SearchCheckIcon,
  was_used: PackageOpenIcon,
  call_me: PhoneIcon,
};

/** The answers that make sense: only an item can be changed, checked or used up. */
const repliesFor = (cause: AskCause): readonly AskReply[] =>
  cause === 'returned' ? ASK_REPLIES : ['call_me'];

/** The first name, as people call each other in the shop. */
export const firstName = (person: Parameters<typeof staffName>[0]): string =>
  callName(staffName(person), []);

/** Why the money goes back or comes off: the reason that was picked, or what happened to the order. */
export function whyText(ask: Pick<Ask, 'cause' | 'why' | 'reason' | 'off' | 'take'>): string {
  if (ask.cause === 'cash_out') return ask.take ? cashOutFor(ask.take.why, ask.take.note) : '';
  if (ask.cause === 'returned') return ask.why ? RETURN_WHY[ask.why] : '';
  if (ask.cause === 'discount') return ask.off ? DISCOUNT_WHY[ask.off.why] : '';
  return ask.reason ?? W.because[ask.cause];
}

/** What to say after an answer that came second, or too late: how the question really ended. */
function resultText(ask: Ask, yes: boolean, name: string): { title: string; good: boolean } {
  const other = ask.answer ? firstName(ask.answer.by) : '';
  switch (ask.status) {
    case 'yes':
    case 'used':
      return yes
        ? { title: W.goAhead(name), good: true }
        : { title: W.answeredFirst(other, true), good: false };
    case 'no':
      return yes
        ? { title: W.answeredFirst(other, false), good: false }
        : { title: W.toldNo(name), good: true };
    case 'stopped':
    case 'promised':
    case 'sent':
    case 'refused':
      return { title: W.stopped(name), good: false };
    case 'ended':
    case 'waiting':
      return { title: W.tooLate, good: false };
  }
}

/**
 * Someone asks for a yes the way they would at the counter (T230): their face and their question, what it is
 * about, whether they asked before today, and two buttons. A no asks what to do instead.
 */
export function AskCard({
  ask,
  now,
  ready = true,
  onDone,
  className,
}: {
  ask: Ask;
  now: Date;
  // Off for a moment after the question opened by itself, so a tap meant for the page can't answer it.
  ready?: boolean;
  onDone?: (() => void) | undefined;
  className?: string | undefined;
}) {
  const answer = useAnswerAsk();
  const online = useOnlineStatus();
  const kind = useShopKind();
  const [saysNo, setSaysNo] = React.useState(false);
  const name = firstName(ask.by);
  const Icon = CAUSE_ICON[ask.cause];
  const photo = ask.items.find((i) => i.photo)?.photo ?? null;
  const what = ask.items.length > 0 ? itemsText(ask.items) : (ask.order?.itemsSummary ?? '');
  const { gave, asked } = ask.earlier;
  const off = !ready || !online || answer.isPending;
  const reply = (yes: boolean, instead: AskReply | null = null) => {
    if (off) return;
    answer
      .mutateAsync({ id: ask.id, yes, reply: instead })
      .then((after) => {
        const said = resultText(after, yes, name);
        notify({ title: said.title, tone: said.good ? 'success' : 'info' });
        onDone?.();
      })
      .catch((err: unknown) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }));
  };
  return (
    <section
      aria-label={`${name}: ${W.can[ask.cause]} ${formatPeso(ask.amount)}?`}
      className={cn('flex flex-col gap-4', className)}
    >
      <div className="flex items-end gap-3">
        <StaffFace person={ask.by} size="lg" />
        {/* What they would say out loud: a speech bubble with the amount as the loudest thing in it. */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <p className="text-xs text-muted-foreground">
            <span className="font-bold text-foreground">{staffName(ask.by)}</span> ·{' '}
            {jobText(ask.by.role, kind).name} · {sinceText(ask.askedAt, now)}
          </p>
          <div className="rounded-3xl rounded-bl-md bg-primary-soft px-4 py-2.5">
            <p className="text-sm font-semibold">{W.can[ask.cause]}</p>
            <p className="text-4xl leading-none font-extrabold tabular-nums">
              {formatPeso(ask.amount)}?
            </p>
          </div>
        </div>
      </div>

      {ask.cause === 'cash_out' ? (
        <TakeFor why={whyText(ask)} />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-3 py-2.5">
            {ask.order ? (
              <>
                <CustomerAvatar order={ask.order} withType />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold">{customerTitle(ask.order)}</span>
                  <OrderMeta order={ask.order} />
                </span>
              </>
            ) : (
              <SaleHead member={ask.off?.member ?? null} />
            )}
            {ask.order && ask.cause !== 'discount' ? (
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                {W.by(ask.method ?? ask.order.paymentMethod)}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3 p-3">
            {ask.items.length > 0 ? (
              <ItemPic name={what} photo={photo} width={128} className="size-14" />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
              >
                <Icon className="size-6" />
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
              <span className="line-clamp-2 text-sm font-bold">{what}</span>
              <span className="max-w-full rounded-2xl bg-warning-soft px-2.5 py-0.5 text-xs font-bold wrap-anywhere text-warning-text">
                {whyText(ask)}
              </span>
            </span>
          </div>
          {ask.off ? (
            <dl className="flex items-center justify-between gap-3 border-t bg-muted/40 px-3 py-2.5 text-sm tabular-nums">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">{W.itemsCost}</dt>
                <dd className="font-semibold">{formatPeso(ask.off.from)}</dd>
              </div>
              <ArrowRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              <div className="flex items-baseline gap-1.5">
                <dt className="text-muted-foreground">{W.theyPay}</dt>
                <dd className="text-base font-extrabold">
                  {formatPeso(Math.max(0, ask.off.from - ask.amount))}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      )}

      <p
        className={cn(
          'flex items-center gap-2 text-sm',
          gave >= 2 ? 'font-semibold text-warning-text' : 'text-muted-foreground',
        )}
      >
        {gave >= 2 ? (
          <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
        ) : (
          <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
        )}
        {gave > 0
          ? EARLIER[ask.cause](name, gave)
          : asked > 0
            ? W.askedToday(name, asked)
            : W.firstToday(name)}
      </p>

      {saysNo ? (
        <div className="motion-safe:animate-in motion-safe:fade-in flex flex-col gap-2.5">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2 size-11"
              aria-label={W.back}
              onClick={() => setSaysNo(false)}
            >
              <ArrowLeftIcon aria-hidden="true" />
            </Button>
            <h3 className="text-base font-bold">{W.instead(name)}</h3>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {repliesFor(ask.cause).map((r) => {
              const ReplyIcon = REPLY_ICON[r];
              return (
                <li key={r} className="only:col-span-2">
                  <Button
                    variant="outline"
                    disabled={off}
                    className="h-auto min-h-14 w-full justify-start gap-2.5 rounded-2xl px-3 text-left font-semibold whitespace-normal"
                    onClick={() => reply(false, r)}
                  >
                    <ReplyIcon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    {W.replies[r].button}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button
            variant="ghost"
            disabled={off}
            className="h-11 font-semibold text-muted-foreground"
            onClick={() => reply(false)}
          >
            {W.justNo}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-2">
          <Button
            variant="outline"
            disabled={off}
            className="col-span-2 h-14 gap-1.5 rounded-2xl text-base font-bold"
            onClick={() => setSaysNo(true)}
          >
            <XIcon aria-hidden="true" />
            {W.no}
          </Button>
          <Button
            disabled={off}
            className="col-span-3 h-14 gap-1.5 rounded-2xl text-base font-bold"
            onClick={() => reply(true)}
          >
            <CheckIcon aria-hidden="true" />
            {W.yes[ask.cause]}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Whose sale it is while it is not an order yet (T231): a member with their picture, or somebody at the counter. */
function SaleHead({ member }: { member: NonNullable<Ask['off']>['member'] }) {
  return (
    <>
      <CustomerFace
        avatar={member?.avatar ?? null}
        name={member?.name ?? ordersWords.ticket.guestLetter}
        seed={member ? undefined : W.sale}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold">{member?.name ?? W.walkIn}</span>
        <span className="text-xs text-muted-foreground">{W.sale}</span>
      </span>
    </>
  );
}

/** Cash from the drawer is about no order (T232): only what it is for. */
function TakeFor({ why }: { why: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card p-3">
      <span
        aria-hidden="true"
        className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-text"
      >
        <BanknoteArrowUpIcon className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs text-muted-foreground">{W.fromDrawer}</span>
        <span className="text-base font-bold wrap-anywhere">{why}</span>
      </span>
    </div>
  );
}
