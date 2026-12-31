import * as React from 'react';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import {
  ArrowRightIcon,
  CheckCheckIcon,
  ClockIcon,
  MessageCircleIcon,
  PanelRightOpenIcon,
  SearchXIcon,
} from 'lucide-react';
import {
  adminDeskWords,
  adminWords,
  errorWords,
  formatPeso,
  manilaDate,
  messagesWords,
  minutesUntil,
  type AdminInboxRow,
} from '@smartapp/core';
import { errorCodeOf, useAdminInbox, useAdminShop } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Item } from '@smartapp/ui/components/item';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { cn } from 'cn';
import { billingPreview } from '@/app/billing-preview';
import { lineWhen } from '@/app/line-when';
import { useNow } from '@/app/orders/use-now';
import { PageEmpty, PageError } from '@/app/page-state';
import { SearchField } from '@/app/search-field';
import { PageHead, PageTabs, PaneTitle } from '@/app/shell/page-bar';
import { PhoneTitle } from '@/app/shell/phone-title';
import { ShopFace, ShopStateBadge, TestBadge } from '../look.js';
import { ShopChat } from '../shop-chat.js';
import { ShopDialogs, type Ask } from '../shop-dialogs.js';
import type { PanelTab } from '../search.js';
import { ShopPanel } from '../shop-panel.js';
import { ShopOverview } from '../shop-overview.js';

const W = adminDeskWords.messages;
const A = adminWords;

/** An owner is waiting: they wrote and nobody read it, or a payment waits to be checked. */
const waits = (r: AdminInboxRow) => r.unseen > 0 || r.waitingSince !== null;

/**
 * Super Admin › Messages (T253): every shop's chat in one inbox, like the owner's own Messages. The newest
 * chat is on top, a chat opens at its newest line and older ones are a scroll up. On a laptop the shop's
 * plan sits beside the chat, so nothing has to be looked up.
 */
export function AdminMessagesScreen() {
  const formFactor = useFormFactor();
  const isPhone = formFactor === 'phone';
  const { shopId } = useParams({ strict: false });
  const { show } = useSearch({ from: '/admin/messages' });
  const navigate = useNavigate();
  const inbox = useAdminInbox();
  const rows = React.useMemo(() => inbox.data?.rows ?? [], [inbox.data]);
  const waiting = React.useMemo(() => rows.filter(waits), [rows]);
  const [q, setQ] = React.useState('');

  // Beside the list a chat is always open: the first one to answer, else the newest.
  const firstId = (waiting[0] ?? rows[0])?.shopId;
  React.useEffect(() => {
    if (isPhone || shopId || !firstId) return;
    void navigate({
      to: '/admin/messages/$shopId',
      params: { shopId: firstId },
      search: { show },
      replace: true,
    });
  }, [isPhone, shopId, firstId, navigate, show]);

  const tabs = [
    {
      id: 'reply',
      label: W.tabs.reply,
      count: waiting.length,
      active: show !== 'all',
      link: <Link to="." search={{}} replace />,
    },
    {
      id: 'all',
      label: W.tabs.all,
      active: show === 'all',
      link: <Link to="." search={{ show: 'all' }} replace />,
    },
  ];

  const next = waiting.find((r) => r.shopId !== shopId);
  if (isPhone && shopId) return <Chat key={shopId} shopId={shopId} next={next} show={show} phone />;

  const search = (
    <SearchField
      value={q}
      onChange={setQ}
      placeholder={W.search}
      clearLabel={A.shops.clearSearch}
      ariaLabel={W.search}
    />
  );
  const list = (
    <InboxList
      rows={rows}
      show={show}
      q={q.trim()}
      openId={isPhone ? undefined : shopId}
      loading={inbox.isPending}
      error={inbox.isError && !inbox.data ? errorWords(errorCodeOf(inbox.error)) : null}
      onRetry={() => void inbox.refetch()}
    />
  );

  if (isPhone)
    return (
      <div className="flex flex-1 flex-col pb-6">
        <PageHead title={W.title} tabs={tabs} tabsLabel={W.tabsLabel} fillTabs />
        <div className="px-4 pt-3 pb-1">{search}</div>
        {list}
      </div>
    );

  return (
    <div className={cn('flex min-h-0', formFactor === 'desktop' ? 'h-dvh min-h-105' : 'h-pane')}>
      <section
        aria-label={W.listLabel}
        className="flex w-72 shrink-0 flex-col border-r border-border xl:w-88"
      >
        {formFactor === 'desktop' ? (
          <PaneTitle title={W.title} />
        ) : (
          <h1 className="sr-only">{W.title}</h1>
        )}
        <div className={cn('flex flex-col gap-3 px-4 pb-3', formFactor === 'tablet' && 'pt-3')}>
          <PageTabs tabs={tabs} label={W.tabsLabel} fill />
          {search}
        </div>
        <ScrollHint className="border-t border-border">{list}</ScrollHint>
      </section>
      {shopId ? (
        <Chat key={shopId} shopId={shopId} next={next} show={show} />
      ) : (
        <div className="flex flex-1 items-center justify-center">
          {inbox.isPending ? null : (
            <PageEmpty
              icon={<MessageCircleIcon className="size-8 text-muted-foreground" />}
              title={rows.length === 0 ? W.empty : W.pick}
              description={rows.length === 0 ? W.emptyLine : W.pickHint}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the list

function InboxList({
  rows,
  show,
  q,
  openId,
  loading,
  error,
  onRetry,
}: {
  rows: readonly AdminInboxRow[];
  show: 'all' | undefined;
  q: string;
  openId: string | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const now = useNow(30_000);
  if (loading)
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
  if (error)
    return (
      <PageError title={A.loadError} message={error} retryLabel={A.tryAgain} onRetry={onRetry} />
    );
  if (rows.length === 0)
    return (
      <PageEmpty
        icon={<MessageCircleIcon className="size-8 text-muted-foreground" />}
        title={W.empty}
        description={W.emptyLine}
      />
    );

  const row = (r: AdminInboxRow) => (
    <InboxRow
      key={r.shopId}
      row={r}
      now={now}
      active={r.shopId === openId}
      show={show}
      beside={openId !== undefined}
    />
  );
  if (q) {
    const find = q.toLowerCase();
    const found = rows.filter(
      (r) => r.shopName.toLowerCase().includes(find) || r.ownerName.toLowerCase().includes(find),
    );
    return found.length > 0 ? (
      <ul>{found.map(row)}</ul>
    ) : (
      <PageEmpty
        icon={<SearchXIcon className="size-8 text-muted-foreground" />}
        title={W.noMatch(q)}
        className="py-10"
      />
    );
  }
  if (show === 'all') return <ul>{rows.map(row)}</ul>;
  const waiting = rows.filter(waits);
  // The chat that is open stays in the list after it is read, so it never jumps away under the mouse.
  const rest = rows.filter((r) => !waits(r));
  return (
    <>
      {waiting.length > 0 ? (
        <ul>{waiting.map(row)}</ul>
      ) : (
        <div className="flex flex-col items-center gap-1 border-b border-border px-4 py-6 text-center">
          <CheckCheckIcon className="size-6 text-success-text" aria-hidden="true" />
          <p className="font-semibold">{W.clear}</p>
          <p className="text-sm text-muted-foreground">{W.clearHint}</p>
        </div>
      )}
      <h2 className="px-4 pt-4 pb-1 text-sm font-bold text-muted-foreground">{W.earlier}</h2>
      <ul>{rest.map(row)}</ul>
    </>
  );
}

function InboxRow({
  row,
  now,
  active,
  show,
  beside,
}: {
  row: AdminInboxRow;
  now: Date;
  active: boolean;
  show: 'all' | undefined;
  beside: boolean;
}) {
  const text = billingPreview(row.last, row.payment ? [row.payment] : []);
  const waited = row.waitingSince
    ? messagesWords.waited(-minutesUntil(row.waitingSince, now))
    : null;
  return (
    <li>
      <Item
        render={
          <Link
            to="/admin/messages/$shopId"
            params={{ shopId: row.shopId }}
            search={{ show }}
            // Beside the list a tap swaps the chat, so Back leaves Messages instead of walking the chats.
            replace={beside}
            resetScroll={!beside}
          />
        }
        aria-current={active ? 'true' : undefined}
        className={cn(
          'min-h-18 flex-nowrap gap-3 rounded-none border-0 border-b border-border px-4 py-2.5 text-base focus-visible:bg-muted focus-visible:ring-0',
          active && 'bg-primary-soft [a]:hover:bg-primary-soft',
        )}
      >
        <ShopFace name={row.shopName} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={cn('truncate', row.unseen > 0 ? 'font-bold' : 'font-semibold')}>
              {row.shopName}
            </span>
            {row.isTest ? <TestBadge /> : null}
          </span>
          <span
            className={cn(
              'block truncate text-sm text-muted-foreground',
              row.unseen > 0 && 'font-semibold text-foreground',
            )}
          >
            {row.last.from === 'admin' && row.last.kind === 'note' ? W.you(text) : text}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-xs text-muted-foreground tabular-nums">
            {lineWhen(row.last.at, manilaDate(now))}
          </span>
          {waited ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-soft-foreground tabular-nums">
              <ClockIcon aria-hidden="true" className="size-3" />
              <span className="sr-only">{W.payment}, </span>
              {waited}
            </span>
          ) : row.unseen > 0 ? (
            <Badge radius="full" size="sm" className="tabular-nums">
              <span className="sr-only">{W.unread(row.unseen)}</span>
              <span aria-hidden="true">{row.unseen}</span>
            </Badge>
          ) : null}
        </span>
      </Item>
    </li>
  );
}

// ---------------------------------------------------------------- one chat

function Chat({
  shopId,
  next,
  show,
  phone = false,
}: {
  shopId: string;
  next: AdminInboxRow | undefined;
  show: 'all' | undefined;
  phone?: boolean;
}) {
  const query = useAdminShop(shopId);
  const shop = query.data?.id === shopId ? query.data : undefined;
  const navigate = useNavigate();
  const [ask, setAsk] = React.useState<Ask>(null);
  // Where the shop has no place beside the chat, its panel opens over the page.
  const [peek, setPeek] = React.useState<PanelTab | null>(null);

  if (!shop)
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center">
        {query.isError ? (
          <PageError
            title={errorCodeOf(query.error) === 'not_found' ? A.notFound : A.loadError}
            message={errorWords(errorCodeOf(query.error))}
            retryLabel={A.tryAgain}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div className="w-full space-y-4 self-start p-6" aria-busy="true">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-24 w-56 rounded-xl" />
            <Skeleton className="ml-auto h-16 w-64 rounded-xl" />
          </div>
        )}
      </div>
    );

  const after = next ? (
    <Button
      variant="ghost"
      nativeButton={false}
      render={
        <Link
          to="/admin/messages/$shopId"
          params={{ shopId: next.shopId }}
          search={{ show }}
          replace
        />
      }
      className="-my-1 h-11 w-full gap-1.5 font-semibold text-primary md:h-9"
    >
      <span className="truncate">{W.next(next.shopName)}</span>
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  ) : null;
  const details = (
    <Button
      variant="ghost"
      size="icon"
      className="size-11 text-muted-foreground"
      aria-label={W.openShop}
      title={W.openShop}
      onClick={() => setPeek('overview')}
    >
      <PanelRightOpenIcon />
    </Button>
  );
  const who = (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <ShopFace name={shop.name} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate leading-tight font-bold">{shop.name}</span>
        <span className="truncate text-sm text-muted-foreground">{shop.ownerName}</span>
      </span>
    </span>
  );

  const panel = (
    <ShopPanel
      shopId={peek ? shop.id : undefined}
      seed={shop}
      tab={peek ?? 'overview'}
      onTab={(tab) => setPeek(tab === 'billing' ? null : tab)}
      onClose={() => setPeek(null)}
    />
  );

  if (phone)
    return (
      <div className="flex h-pane flex-col">
        <PhoneTitle>
          <span className="flex items-center py-1.5">
            {who}
            {details}
          </span>
        </PhoneTitle>
        <ShopChat shop={shop} after={after} className="px-4 pb-3" />
        {panel}
      </div>
    );

  return (
    <>
      <section aria-label={shop.name} className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-shell-header shrink-0 items-center gap-3 border-b border-border px-6">
          {who}
          {shop.pending ? (
            <Badge variant="warning-light" radius="full" className="tabular-nums">
              {A.shops.line.pending(formatPeso(shop.pending.amount))}
            </Badge>
          ) : (
            <ShopStateBadge row={shop} />
          )}
          <span className="2xl:hidden">{details}</span>
        </header>
        <ShopChat shop={shop} after={after} className="bg-background px-6 pb-4" />
      </section>
      {/* Its plan and owner, beside the chat where there is room. */}
      <aside
        aria-label={W.aboutShop}
        className="hidden w-96 shrink-0 flex-col border-l border-border bg-sidebar/40 2xl:flex"
      >
        <ScrollHint>
          <div className="p-4">
            <ShopOverview
              shop={shop}
              onAsk={setAsk}
              onTab={(tab) => {
                if (tab !== 'billing')
                  void navigate({ to: '/admin/shops', search: { shop: shop.id, tab } });
              }}
            />
          </div>
        </ScrollHint>
      </aside>
      {panel}
      <ShopDialogs
        shop={shop}
        ask={ask}
        onAsk={setAsk}
        onDeleted={() => void navigate({ to: '/admin/messages' })}
      />
    </>
  );
}
