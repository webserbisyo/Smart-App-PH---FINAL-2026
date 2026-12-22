import * as React from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { ChevronRightIcon, SearchIcon, StampIcon } from 'lucide-react';
import {
  findWords,
  formatPeso,
  itemPriceLabel,
  manilaDate,
  memberCodeFromLink,
  parseFindInput,
  vocab,
  type BoardOrder,
  type CustomerRow,
  type OwnerItem,
} from '@smartapp/core';
import { useCustomers, useOrderSearch, useOwnerItems, useOwnerOptionGroups } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { Dialog, DialogContent, DialogTitle } from '@smartapp/ui/components/dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@smartapp/ui/components/input-group';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { cn } from 'cn';
import { isItemSoldOut } from '../catalog/sold-out.js';
import { originOf, useCounterActions } from '../members/use-counter-actions.js';
import { RecentStampDialog } from '../members/recent-stamp-dialog.js';
import { whenAnyDay } from '../orders/calendar-days.js';
import { CustomerAvatar, customerTitle } from '../orders/customer-avatar.js';
import { LinePhoto } from '../orders/item-photo.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import { OrderStateChip } from '../orders/order-state-chip.js';
import { useNow } from '../orders/use-now.js';
import { CustomerFace } from '../owner-avatar.js';
import { useShop } from '../shop.js';
import { useDebouncedValue } from '../use-search-text.js';
import { useOnlineStatus } from '../use-online-status.js';

const W = findWords;
const MAX_ORDERS = 5;
const MAX_MEMBERS = 4;
const MAX_ITEMS = 5;

// One look for every result row: a 60 px target, the picture, two lines and what can be done at the end.
const ROW =
  'flex min-h-15 w-full min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left outline-none transition-colors duration-fast hover-hover:hover:bg-muted focus-visible:bg-accent';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-1">
      <h3 className="px-4 pt-2 pb-1 text-xs font-bold text-muted-foreground">{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

function RowText({ title, line }: { title: React.ReactNode; line: React.ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold">{title}</span>
      <span className="block truncate text-xs text-muted-foreground tabular-nums">{line}</span>
    </span>
  );
}

function matchesWords(name: string, q: string): boolean {
  const text = name.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((part) => text.includes(part));
}

/** Up and Down move between the box and the results; Enter in the box opens the first one. */
function onResultKeys(event: React.KeyboardEvent<HTMLDivElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-find-row]')];
  const here = rows.findIndex((row) => row === document.activeElement);
  const inBox = event.target instanceof HTMLInputElement;
  if (event.key === 'Enter') {
    if (!inBox || !rows[0]) return;
    event.preventDefault();
    rows[0].click();
    return;
  }
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? here + 1 : here - 1;
  if (next < 0) event.currentTarget.querySelector('input')?.focus();
  else rows[Math.min(next, rows.length - 1)]?.focus();
}

function Results({
  q,
  onDone,
}: {
  // Trimmed and settled: one search per word, not one per letter.
  q: string;
  onDone: () => void;
}) {
  const shop = useShop();
  const now = useNow(30_000);
  const today = manilaDate(now);
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const onOrders = useRouterState({ select: (s) => s.location.pathname === '/orders' });
  const scan = parseFindInput(q)?.kind === 'receipt';
  const memberCode = memberCodeFromLink(q);

  const orders = useOrderSearch(shop.slug, memberCode ? '' : q);
  const members = useCustomers({
    filter: 'all',
    q: scan || memberCode ? '' : q.slice(0, 80),
    stamps: null,
    sort: 'name',
    cursor: 0,
    limit: MAX_MEMBERS,
  });
  const items = useOwnerItems();
  const groups = useOwnerOptionGroups();
  const counter = useCounterActions();

  // A receipt or a Member QR typed by a handheld scanner opens at once (T151).
  React.useEffect(() => {
    if (!memberCode) return;
    void navigate({ to: '/m/$code', params: { code: memberCode } });
    onDone();
  }, [memberCode, navigate, onDone]);
  const scanned = scan && !orders.isPlaceholderData ? (orders.data ?? []) : [];
  const scannedId = scanned.length === 1 ? scanned[0]?.id : undefined;
  React.useEffect(() => {
    if (!scannedId) return;
    void navigate({ to: '/orders', search: { order: scannedId } });
    onDone();
  }, [scannedId, navigate, onDone]);

  const foundOrders: readonly BoardOrder[] = orders.data ?? [];
  const foundMembers: readonly CustomerRow[] = scan ? [] : (members.data?.rows ?? []);
  const foundItems: readonly OwnerItem[] = scan
    ? []
    : (items.data ?? []).filter((i) => i.status !== 'archived' && matchesWords(i.name, q));
  const foundAddOns = scan
    ? []
    : (groups.data ?? [])
        .flatMap((g) => g.options)
        .filter((o) => matchesWords(o.name, q))
        .filter((o, i, all) => all.findIndex((x) => x.name === o.name) === i);
  const shownItems = foundItems.slice(0, MAX_ITEMS);
  const shownAddOns = foundAddOns.slice(0, Math.max(0, MAX_ITEMS - shownItems.length));
  const count = foundOrders.length + foundMembers.length + foundItems.length + foundAddOns.length;
  const busy = orders.isFetching || members.isFetching || items.isPending;

  if (count === 0)
    return busy ? (
      <div className="flex flex-col gap-4 p-4" aria-busy="true">
        <span className="sr-only">{W.searching}</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
        ))}
      </div>
    ) : (
      <div role="status" className="px-6 py-10 text-center">
        <p className="font-bold">{W.none(q)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{W.noneHint}</p>
      </div>
    );

  return (
    <>
      <p role="status" className="sr-only">
        {W.results(count)}
      </p>
      {foundOrders.length > 0 ? (
        <Group title={W.orders}>
          {foundOrders.slice(0, MAX_ORDERS).map((order) => (
            <li key={order.id}>
              <Link
                to="/orders"
                search={
                  onOrders
                    ? (prev: Record<string, unknown>) => ({
                        ...prev,
                        q: undefined,
                        tab: undefined,
                        order: order.id,
                      })
                    : { order: order.id }
                }
                data-find-row
                onClick={onDone}
                className={ROW}
              >
                <CustomerAvatar order={order} withType />
                <RowText
                  title={customerTitle(order)}
                  line={W.orderLine(
                    orderNoLabel(order.orderNo),
                    whenAnyDay(order.dueAt, today),
                    formatPeso(order.total),
                  )}
                />
                <OrderStateChip order={order} kind={shop.kind} now={now} />
              </Link>
            </li>
          ))}
          {foundOrders.length > MAX_ORDERS ? (
            <li>
              <Link
                to="/orders"
                search={{ view: 'list', q }}
                data-find-row
                onClick={onDone}
                className={cn(ROW, 'min-h-11 text-sm font-bold text-primary')}
              >
                {W.seeAllOrders(foundOrders.length)}
              </Link>
            </li>
          ) : null}
        </Group>
      ) : null}

      {foundMembers.length > 0 ? (
        <Group title={W.members}>
          {foundMembers.map((row) => (
            <li key={row.id} className="flex items-center gap-2 pr-4">
              <Link
                to="/members"
                search={{ member: row.id }}
                data-find-row
                onClick={onDone}
                className={ROW}
              >
                <CustomerFace avatar={row.avatar} name={row.name} />
                <RowText
                  title={row.name}
                  line={
                    row.isMember ? `${W.stamps(row.balance, row.goal)} · ${row.phone}` : row.phone
                  }
                />
              </Link>
              {row.isMember ? (
                <Button
                  variant="secondary"
                  disabled={!online || counter.busyId === row.id}
                  aria-label={W.stampFor(row.name)}
                  onClick={(e) => void counter.stamp(row, false, originOf(e.currentTarget))}
                  className="h-11 shrink-0 gap-1.5 bg-member-soft px-3 font-bold text-member-soft-foreground hover:bg-member-soft/80 md:h-9"
                >
                  <StampIcon aria-hidden="true" />
                  {W.stamp}
                </Button>
              ) : null}
            </li>
          ))}
          {(members.data?.total ?? 0) > foundMembers.length ? (
            <li>
              <Link
                to="/members"
                search={{ q }}
                data-find-row
                onClick={onDone}
                className={cn(ROW, 'min-h-11 text-sm font-bold text-primary')}
              >
                {W.seeAllMembers(members.data?.total ?? 0)}
              </Link>
            </li>
          ) : null}
        </Group>
      ) : null}

      {shownItems.length + shownAddOns.length > 0 ? (
        <Group title={vocab(shop.kind).catalog}>
          {shownItems.map((item) => {
            const soldOut = isItemSoldOut(item);
            const hidden = item.status === 'hidden';
            return (
              <li key={item.id}>
                <Link
                  to="/catalog/$itemId"
                  params={{ itemId: item.id }}
                  data-find-row
                  onClick={onDone}
                  className={ROW}
                >
                  <LinePhoto
                    line={{ name: item.name, photo: item.photos[0] ?? null }}
                    className="size-10 rounded-lg after:rounded-lg"
                  />
                  <RowText
                    title={item.name}
                    line={`${itemPriceLabel(item)} · ${hidden ? W.hidden : soldOut ? W.soldOut : W.available}`}
                  />
                  {soldOut && !hidden ? (
                    <Badge variant="destructive-light" radius="full">
                      {W.soldOut}
                    </Badge>
                  ) : null}
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
          {shownAddOns.map((option) => (
            <li key={option.id}>
              <Link to="/catalog/add-ons" data-find-row onClick={onDone} className={ROW}>
                <LinePhoto
                  line={{ name: option.name, photo: null }}
                  className="size-10 rounded-lg after:rounded-lg"
                />
                <RowText title={option.name} line={W.addOn(formatPeso(option.priceDelta))} />
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </Group>
      ) : null}

      <RecentStampDialog
        ask={counter.recent}
        now={now}
        busy={counter.busyId !== null}
        onConfirm={(ask) => void counter.stamp({ id: ask.customerId, name: ask.name }, true)}
        onClose={counter.closeRecent}
      />
    </>
  );
}

/**
 * Find (T192): the one search of the dashboard. Orders from any day, members and the menu in one list, from
 * every page: "/" or the box in the menu on a laptop, the magnifier in the top bar on a phone. It fills the
 * screen on a phone and floats near the top on a laptop.
 */
export default function FindDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [text, setText] = React.useState('');
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setText('');
  }
  const typed = text.trim();
  const settled = useDebouncedValue(typed);
  const q = typed === '' ? '' : settled;
  const close = React.useCallback(() => onOpenChange(false), [onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-0 flex h-dvh max-w-none translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 pt-safe sm:max-w-none md:top-16 md:h-auto md:max-h-vh-80 md:max-w-2xl md:rounded-2xl"
        onKeyDown={onResultKeys}
      >
        <RootMark mark="sheet" />
        <DialogTitle className="sr-only">{W.title}</DialogTitle>
        <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2 md:pr-2">
          <InputGroup className="h-12 rounded-xl md:border-0 md:bg-transparent md:shadow-none md:ring-0! dark:md:bg-transparent">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              autoFocus
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={W.label}
              placeholder={W.placeholder}
              className="text-base"
            />
          </InputGroup>
          <Button
            variant="ghost"
            onClick={close}
            className="h-11 shrink-0 px-3 font-bold text-primary md:h-9"
          >
            {W.close}
          </Button>
        </div>
        <div className="scrollbar-fine min-h-0 flex-1 overflow-y-auto overscroll-contain pb-safe">
          {q === '' ? (
            <div className="px-6 py-10 text-center text-sm text-muted-foreground">
              <p>{W.hint}</p>
              <p className="mt-1">{W.hintScan}</p>
            </div>
          ) : (
            <Results q={q} onDone={close} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
