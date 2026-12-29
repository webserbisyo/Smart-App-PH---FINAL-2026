import * as React from 'react';
import {
  ArrowRightIcon,
  CheckCheckIcon,
  ClockIcon,
  ImageIcon,
  ImageOffIcon,
  MessageCircleIcon,
  PhoneIcon,
  SearchCheckIcon,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import {
  errorWords,
  formatPeso,
  formatPhPhone,
  manilaDate,
  messagesWords,
  ordersWords,
  startWords,
  words,
  type BoardOrder,
  type ChatSummary,
  type OwnerOrder,
} from '@smartapp/core';
import { errorCodeOf, useChats, useOpenOrders, useOrderDetail, usePlan } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { MessengerIcon } from '@smartapp/ui/compositions/messenger-icon';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { billingPreview } from '@/app/billing-preview';
import { useCan } from '@/app/me';
import { boardShape } from '@/app/orders/board-shape';
import { whenAnyDay } from '@/app/orders/calendar-days';
import { LinePhoto } from '@/app/orders/item-photo';
import { ItemPhotos } from '@/app/orders/order-card';
import { ChatFooter, ChatHeader, ChatThread, nextWaitingChat } from '@/app/orders/order-chat';
import { OrderMeta } from '@/app/orders/customer-avatar';
import { MessengerOrderButton, PAGE_INBOX_URL } from '@/app/orders/messenger-inbox';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { StartPage } from '@/app/start-page';
import { PageHead, PageTabs, PaneTitle } from '@/app/shell/page-bar';
import { PhoneTitle } from '@/app/shell/phone-title';
import { useShop } from '@/app/shop';
import { MessageRow, TeamRow, lineWhen } from '../message-row.js';

const W = messagesWords;
const L = ordersWords.chat.list;
// To check shows the newest few under the photos; All has every one.
const EARLIER_SHOWN = 5;

/**
 * Messages (T192): every order's chat on its own page. Photos that wait for a check come first with how
 * long they have waited; the chat opens beside the list on a laptop, with its order at the end, and as
 * its own page on a phone.
 */
export function MessagesScreen() {
  const shop = useShop();
  const formFactor = useFormFactor();
  const isPhone = formFactor === 'phone';
  const { orderId } = useParams({ strict: false });
  const { show } = useSearch({ from: '/shell/messages' });
  const navigate = useNavigate();
  const chats = useChats(shop.slug);
  const list = React.useMemo(() => chats.data ?? [], [chats.data]);
  const waiting = React.useMemo(() => list.filter((c) => c.waitingSince !== null), [list]);
  const earlier = React.useMemo(
    () =>
      list
        .filter((c) => c.waitingSince === null)
        .sort((a, b) => b.last.at.localeCompare(a.last.at)),
    [list],
  );

  // Beside the list a chat is always open: the one that has waited longest, else the newest.
  const first = nextWaitingChat(list, undefined) ?? earlier[0];
  const firstId = first?.orderId;
  React.useEffect(() => {
    if (isPhone || orderId || !firstId) return;
    void navigate({
      to: '/messages/$orderId',
      params: { orderId: firstId },
      search: { show },
      replace: true,
    });
  }, [isPhone, orderId, firstId, navigate, show]);

  const tabs = [
    {
      id: 'check',
      label: W.toCheck,
      count: waiting.length,
      active: show !== 'all',
      link: <Link to="." search={{}} replace />,
    },
    {
      id: 'all',
      label: W.all,
      active: show === 'all',
      link: <Link to="." search={{ show: 'all' }} replace />,
    },
  ];

  if (isPhone && orderId) {
    return <OrderChat key={orderId} orderId={orderId} chats={list} show={show} phone />;
  }

  const rows = (
    <ChatList
      waiting={waiting}
      earlier={earlier}
      all={show === 'all'}
      show={show}
      openId={isPhone ? undefined : orderId}
      loading={chats.isPending}
      error={chats.isError ? errorWords(errorCodeOf(chats.error)) : null}
      onRetry={() => void chats.refetch()}
    />
  );

  if (isPhone) {
    return (
      <div className="flex flex-1 flex-col pb-6">
        <PageHead title={words.nav.messages} tabs={tabs} tabsLabel={W.tabsLabel} fillTabs />
        <div className="flex-1 pt-3">{rows}</div>
        {chats.isSuccess && list.length === 0 ? <MessagesStart className="px-4 pt-4" /> : null}
        <div className="px-4 pt-4">
          <InboxButton />
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0', formFactor === 'desktop' ? 'h-dvh min-h-105' : 'h-pane')}>
      <section
        aria-label={W.listLabel}
        className="flex w-72 shrink-0 flex-col border-r border-border xl:w-88"
      >
        {formFactor === 'desktop' ? (
          <PaneTitle title={words.nav.messages} />
        ) : (
          <h1 className="sr-only">{words.nav.messages}</h1>
        )}
        <div className={cn('px-4 pb-3', formFactor === 'tablet' && 'pt-3')}>
          <PageTabs tabs={tabs} label={W.tabsLabel} fill />
        </div>
        <ScrollHint className="border-t border-border">{rows}</ScrollHint>
        <div className="border-t border-border p-4">
          <InboxButton />
        </div>
      </section>
      {orderId ? (
        <OrderChat key={orderId} orderId={orderId} chats={list} show={show} />
      ) : (
        <div className="flex flex-1 items-center justify-center">
          {chats.isPending ? null : list.length === 0 ? (
            <MessagesStart className="h-full p-4 xl:p-6" />
          ) : (
            <PageEmpty icon={<MessageCircleIcon />} title={W.pick} description={W.pickHint} />
          )}
        </div>
      )}
    </div>
  );
}

const START_ICONS = [ImageIcon, SearchCheckIcon, CheckCheckIcon] as const;

/** Before the first chat: what comes here and what to do with it. */
function MessagesStart({ className }: { className?: string }) {
  const mayCheck = useCan('payments:check');
  return (
    <StartPage
      picture="messages"
      page={words.nav.messages}
      title={startWords.messages.title}
      body={startWords.messages.body}
      steps={mayCheck ? startWords.messages.steps : startWords.messages.teamSteps}
      icons={START_ICONS}
      className={className}
    />
  );
}

function InboxButton() {
  return (
    <Button
      variant="outline"
      nativeButton={false}
      render={<a href={PAGE_INBOX_URL} target="_blank" rel="noopener noreferrer" />}
      className="h-11 w-full gap-1.5 font-semibold"
    >
      <MessengerIcon />
      {W.messengerInbox}
    </Button>
  );
}

// ---------------------------------------------------------------- the list

function ChatList({
  waiting,
  earlier,
  all,
  show,
  openId,
  loading,
  error,
  onRetry,
}: {
  waiting: readonly ChatSummary[];
  earlier: readonly ChatSummary[];
  all: boolean;
  show: 'all' | undefined;
  openId: string | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const now = useNow(30_000);
  if (loading) {
    return (
      <div className="space-y-5 p-4" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-44" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (error) {
    return <PageError title={L.error} message={error} retryLabel={L.tryAgain} onRetry={onRetry} />;
  }

  const row = (chat: ChatSummary) => (
    <MessageRow
      key={chat.orderId}
      chat={chat}
      now={now}
      active={chat.orderId === openId}
      link={
        <Link
          to="/messages/$orderId"
          params={{ orderId: chat.orderId }}
          search={{ show }}
          // Beside the list a tap swaps the chat, so Back leaves Messages instead of walking the chats.
          replace={openId !== undefined}
          resetScroll={openId === undefined}
        />
      }
    />
  );

  if (all) {
    const every = [...waiting, ...earlier].sort((a, b) => b.last.at.localeCompare(a.last.at));
    return (
      <ul>
        {every.map(row)}
        <PlanChatRow />
      </ul>
    );
  }
  return (
    <>
      {waiting.length > 0 ? (
        <ul>{[...waiting].sort(byWait).map(row)}</ul>
      ) : (
        <div className="border-b border-border px-4 py-6 text-center">
          <p className="font-semibold">{W.clear}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{W.clearHint}</p>
        </div>
      )}
      <h2 className="px-4 pt-4 pb-1 text-sm font-bold text-muted-foreground">{W.earlier}</h2>
      <ul>
        {earlier.slice(0, EARLIER_SHOWN).map(row)}
        <PlanChatRow />
      </ul>
    </>
  );
}

function byWait(a: ChatSummary, b: ChatSummary): number {
  return (a.waitingSince ?? '').localeCompare(b.waitingSince ?? '');
}

/** Our chat with the shop about its plan sits with the rest, so every message has one home. */
function PlanChatRow() {
  // Only the owner pays the plan and talks about it (T227).
  const plan = usePlan(useCan('settings:manage'));
  const now = useNow(60_000);
  const newest = plan.data?.thread.at(-1);
  if (!plan.data || !newest) return null;
  return (
    <TeamRow
      line={billingPreview(newest, plan.data.history)}
      when={lineWhen(newest.at, manilaDate(now))}
      link={<Link to="/settings/plan" hash="chat" />}
    />
  );
}

// ---------------------------------------------------------------- one chat

function OrderChat({
  orderId,
  chats,
  show,
  phone = false,
}: {
  orderId: string;
  chats: readonly ChatSummary[];
  show: 'all' | undefined;
  phone?: boolean;
}) {
  const shop = useShop();
  const open = useOpenOrders(shop.slug);
  const detail = useOrderDetail(shop.slug, orderId);
  const summary = chats.find((c) => c.orderId === orderId);
  const card = open.data?.find((o) => o.id === orderId);
  const order: BoardOrder | null =
    card ??
    (detail.data
      ? { ...boardShape(detail.data), customerAvatar: summary?.customerAvatar ?? null }
      : null);

  if (!order) {
    return (
      <div className="flex flex-1 items-center justify-center">
        {detail.isError ? (
          <PageEmpty
            icon={<ImageOffIcon />}
            title={W.notFound}
            description={W.notFoundHint}
            action={
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link to="/orders" />}
                className="h-11 md:h-9"
              >
                {words.nav.orders}
              </Button>
            }
          />
        ) : (
          <div className="w-full space-y-4 self-start p-6" aria-busy="true">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-72 w-56 rounded-xl" />
          </div>
        )}
      </div>
    );
  }

  const next = nextWaitingChat(chats, orderId);
  const left = chats.filter((c) => c.waitingSince !== null && c.orderId !== orderId).length;
  const footer = (
    <>
      <ChatFooter order={order} detail={detail.data} slug={shop.slug} />
      {next ? (
        <Button
          variant="ghost"
          nativeButton={false}
          render={
            <Link
              to="/messages/$orderId"
              params={{ orderId: next.orderId }}
              search={{ show }}
              replace
            />
          }
          className="mt-1 h-11 w-full gap-1.5 font-semibold text-primary md:h-9"
        >
          <ArrowRightIcon aria-hidden="true" />
          <span className="truncate">{W.next(next.customerName, left)}</span>
        </Button>
      ) : null}
    </>
  );
  const thread = (
    <ChatThread order={order} detail={detail.data} slug={shop.slug} kind={shop.kind} active />
  );

  if (phone) {
    return (
      <div className="flex flex-1 flex-col">
        <PhoneTitle>
          <ChatHeader order={order} detail={detail.data} hideTime className="py-2 pr-2" />
        </PhoneTitle>
        <OrderStrip order={order} />
        <div className="flex-1">{thread}</div>
        <div className="sticky bottom-0 z-10 border-t border-border bg-card pb-safe">
          <div className="px-4 pt-3 pb-3">{footer}</div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section aria-label={order.customerName} className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          order={order}
          detail={detail.data}
          className="min-h-shell-header shrink-0 border-b border-border px-6 py-2"
        />
        <OrderStrip order={order} className="xl:hidden" />
        <ScrollHint className="px-2">{thread}</ScrollHint>
        <div className="border-t border-border bg-card px-6 py-3">{footer}</div>
      </section>
      <OrderAside order={order} detail={detail.data} />
    </>
  );
}

/** What was ordered and for when, over the chat where the order has no column of its own. */
function OrderStrip({ order, className }: { order: BoardOrder; className?: string | undefined }) {
  const today = manilaDate(useNow(60_000));
  const count = order.lines.reduce((sum, line) => sum + line.qty, order.moreLines);
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-3 border-b border-border px-4 py-1.5 md:px-6',
        className,
      )}
    >
      <ItemPhotos order={order} />
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-muted-foreground tabular-nums">
        {`${W.items(count)} · ${whenAnyDay(order.dueAt, today)}`}
      </p>
      <Button
        variant="ghost"
        nativeButton={false}
        render={<Link to="/orders" search={{ order: order.id }} />}
        className="-mr-2.5 h-11 font-bold text-primary"
      >
        {W.seeOrder}
      </Button>
    </div>
  );
}

/** The order beside its chat on a wide laptop: enough to check a payment without leaving Messages. */
function OrderAside({ order, detail }: { order: BoardOrder; detail: OwnerOrder | undefined }) {
  const today = manilaDate(useNow(60_000));
  return (
    <aside
      aria-label={W.order}
      className="hidden w-76 shrink-0 flex-col border-l border-border xl:flex"
    >
      <ScrollHint className="px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{W.order}</h2>
          <OrderMeta order={order} className="text-sm" />
        </div>
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold tabular-nums">
          <ClockIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          {whenAnyDay(order.dueAt, today)}
        </p>
        <ul className="mt-4 flex flex-col gap-3">
          {order.lines.map((line, index) => {
            const choices = [line.variantLabel, ...line.optionLabels].filter(Boolean).join(' · ');
            const price = detail?.lines[index]?.lineTotal;
            return (
              <li key={index} className="flex items-center gap-3 text-sm">
                <LinePhoto line={line} className="size-10 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {W.line(line.qty, line.name)}
                  </span>
                  {choices ? (
                    <span className="block truncate text-xs text-muted-foreground">{choices}</span>
                  ) : null}
                </span>
                {price !== undefined ? (
                  <span className="font-semibold tabular-nums">{formatPeso(price)}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
        {order.moreLines > 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {ordersWords.ticket.moreLines(order.moreLines)}
          </p>
        ) : null}
        <p className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-3 font-bold tabular-nums">
          <span>{W.total}</span>
          <span>{formatPeso(order.total)}</span>
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {detail?.customerPhone ? (
            <Button
              variant="outline"
              nativeButton={false}
              render={<a href={`tel:${detail.customerPhone}`} />}
              className="h-11 gap-1.5 font-semibold tabular-nums"
            >
              <PhoneIcon aria-hidden="true" />
              {formatPhPhone(detail.customerPhone)}
            </Button>
          ) : null}
          <MessengerOrderButton order={order} detail={detail} className="md:h-11" />
          <Button
            variant="ghost"
            nativeButton={false}
            render={<Link to="/orders" search={{ order: order.id }} />}
            className="h-11 font-semibold text-primary"
          >
            {W.fullOrder}
          </Button>
        </div>
      </ScrollHint>
    </aside>
  );
}
