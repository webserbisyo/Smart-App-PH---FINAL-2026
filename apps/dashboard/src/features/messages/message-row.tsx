import type { ReactElement } from 'react';
import { ClockIcon } from 'lucide-react';
import {
  formatClock,
  formatManila,
  formatPeso,
  manilaDate,
  messagesWords,
  minutesUntil,
  ordersWords,
  words,
  type ChatSummary,
  pointsWords,
} from '@smartapp/core';
import { Avatar, AvatarFallback } from '@smartapp/ui/components/avatar';
import { Item } from '@smartapp/ui/components/item';
import { cn } from 'cn';
import { CustomerAvatar, customerTitle } from '@/app/orders/customer-avatar';
import { orderNoLabel } from '@/app/orders/order-ticket-label';
import { CustomerFace } from '@/app/owner-avatar';

const W = messagesWords;
const C = ordersWords.chat;

/** The newest line in a few words, the same words the thread shows. */
function lastWords(chat: ChatSummary): string {
  const last = chat.last;
  if (last.proof) return C.list.lastPhoto;
  if (last.from === 'shop' && last.text) return C.list.lastYou(last.text);
  if (last.text) return last.text;
  return last.status ? words.shop.orderStatus[last.status] : '';
}

/** "9:12 AM" today, "Sun 13 Dec" before. */
export function lineWhen(at: string, today: string): string {
  return manilaDate(at) === today ? formatClock(at) : formatManila(at, 'date');
}

const ROW =
  'min-h-17 flex-nowrap gap-3 rounded-none border-0 border-b border-border px-4 py-2.5 text-base focus-visible:bg-muted focus-visible:ring-0';

/** One chat (T192): who with the order type on their picture, the last line, how long it waits, the total. */
export function MessageRow({
  chat,
  now,
  active,
  link,
}: {
  chat: ChatSummary;
  now: Date;
  active: boolean;
  link: ReactElement;
}) {
  const waited = chat.waitingSince ? W.waited(-minutesUntil(chat.waitingSince, now)) : null;
  const name = chat.type
    ? customerTitle({ customerName: chat.customerName, type: chat.type })
    : chat.customerName;
  return (
    <li>
      <Item
        render={link}
        aria-current={active ? 'true' : undefined}
        className={cn(ROW, active && 'bg-primary-soft [a]:hover:bg-primary-soft')}
      >
        {chat.type ? (
          <CustomerAvatar order={{ ...chat, type: chat.type }} withType size="lg" />
        ) : (
          <CustomerFace avatar={chat.customerAvatar} name={chat.customerName} size="lg" />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-bold">{name}</span>
            {chat.memberStamps ? (
              <span className="shrink-0 rounded-full bg-member-soft px-1.5 text-xs font-semibold text-member-soft-foreground tabular-nums">
                <span className="sr-only">{C.member} </span>
                {chat.memberStamps.unit === 'point'
                  ? pointsWords.short(chat.memberStamps.have)
                  : `${chat.memberStamps.have}/${chat.memberStamps.goal}`}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'block truncate text-sm text-muted-foreground',
              chat.unseen > 0 && 'font-semibold text-foreground',
            )}
          >
            <span className="sr-only">{`${orderNoLabel(chat.orderNo)}, `}</span>
            {lastWords(chat)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {waited !== null ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-soft-foreground tabular-nums">
              <ClockIcon aria-hidden="true" className="size-3" />
              <span className="sr-only">{W.waitedLabel(waited)}</span>
              <span aria-hidden="true">{waited}</span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {lineWhen(chat.last.at, manilaDate(now))}
            </span>
          )}
          {waited !== null && chat.total !== null ? (
            <span className="text-sm font-bold tabular-nums">{formatPeso(chat.total)}</span>
          ) : null}
        </span>
      </Item>
    </li>
  );
}

/** Our own chat with the shop about its plan, at the end of the list; it opens on Plan. */
export function TeamRow({ line, when, link }: { line: string; when: string; link: ReactElement }) {
  return (
    <li>
      <Item render={link} className={ROW}>
        <Avatar aria-hidden="true" className="size-10">
          <AvatarFallback className="bg-primary font-bold text-primary-foreground">
            {W.teamLetter}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{W.team}</span>
          <span className="block truncate text-sm text-muted-foreground">{line}</span>
        </span>
        <span className="shrink-0 self-start pt-1 text-xs text-muted-foreground tabular-nums">
          {when}
        </span>
      </Item>
    </li>
  );
}
