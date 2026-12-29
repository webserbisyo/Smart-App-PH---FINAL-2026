import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  BikeIcon,
  BoxIcon,
  ClockIcon,
  CreditCardIcon,
  GemIcon,
  ImageIcon,
  ImagesIcon,
  PlusIcon,
  QrCodeIcon,
  StampIcon,
  UtensilsIcon,
} from 'lucide-react';
import {
  findWords,
  formatPeso,
  itemPriceLabel,
  manilaDate,
  vocab,
  type BoardOrder,
} from '@smartapp/core';
import { useMember, useOpenOrders, useOwnerItem } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Button } from '@smartapp/ui/components/button';
import { cn } from 'cn';
import { whenAnyDay } from '../orders/calendar-days.js';
import { CustomerAvatar, customerTitle } from '../orders/customer-avatar.js';
import { LinePhoto } from '../orders/item-photo.js';
import { isOpenOnBoard, nextUp } from '../orders/next-up.js';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import { OrderStateChip } from '../orders/order-state-chip.js';
import { useNow } from '../orders/use-now.js';
import { CustomerFace } from '../owner-avatar.js';
import { useShareShop } from '../shell/share-shop.js';
import { useCan } from '../me.js';
import { useShop } from '../shop.js';
import { Group, ROW, RowText } from './find-parts.js';
import { readRecent } from './recent.js';

const F = findWords;
const W = findWords.start;
const MAX_OPEN = 3;

const TILE =
  'flex min-h-19 flex-col items-center justify-center gap-1.5 rounded-xl bg-muted px-1.5 py-2 text-center text-xs font-bold outline-none transition-colors duration-fast hover-hover:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring md:text-sm *:[svg]:size-5 *:[svg]:text-primary';

/**
 * Find before anything is typed (T201): the four jobs an owner does most, the next open orders, the last
 * members and items they opened, and shortcuts to the settings asked for most. Arrows walk it like results.
 */
export function FindStart({ onDone }: { onDone: () => void }) {
  const shop = useShop();
  const share = useShareShop();
  const now = useNow(30_000);
  const open = useOpenOrders(shop.slug);
  const orders = nextUp(
    (open.data ?? []).filter((o) => isOpenOnBoard(o, now)),
    now,
  ).slice(0, MAX_OPEN);
  // The menu and Settings are the owner's pages (T227).
  const canEditMenu = useCan('menu:manage');
  const canSet = useCan('settings:manage');
  const [saved] = React.useState(() => readRecent(shop.slug));
  const recent = canEditMenu ? saved : saved.filter((x) => x.kind === 'member');
  const CatalogIcon = vocab(shop.kind).catalogIcon === 'utensils' ? UtensilsIcon : BoxIcon;

  return (
    <>
      <nav
        aria-label={W.quick}
        className={cn('grid gap-2 px-4 pt-4 pb-1', canEditMenu ? 'grid-cols-4' : 'grid-cols-3')}
      >
        <Link to="/orders/new" data-find-row onClick={onDone} className={TILE}>
          <PlusIcon aria-hidden="true" />
          {W.newOrder}
        </Link>
        <Link to="/members" data-find-row onClick={onDone} className={TILE}>
          <StampIcon aria-hidden="true" />
          {W.stamp}
        </Link>
        <Link to="/messages" data-find-row onClick={onDone} className={TILE}>
          <ImageIcon aria-hidden="true" />
          {W.photos}
        </Link>
        {canEditMenu ? (
          <Link to="/catalog" data-find-row onClick={onDone} className={TILE}>
            <CatalogIcon aria-hidden="true" />
            {W.soldOut}
          </Link>
        ) : null}
      </nav>

      {orders.length > 0 ? (
        <Group title={W.open}>
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} now={now} onDone={onDone} />
          ))}
        </Group>
      ) : null}

      {recent.length > 0 ? (
        <Group title={W.recent}>
          {recent.map((x) =>
            x.kind === 'member' ? (
              <MemberRow key={x.id} id={x.id} onDone={onDone} />
            ) : (
              <ItemRow key={x.id} id={x.id} onDone={onDone} />
            ),
          )}
        </Group>
      ) : null}

      <section className="px-4 pt-3 pb-4">
        <h3 className="pb-2 text-xs font-bold text-muted-foreground">{W.goTo}</h3>
        <div className="flex flex-wrap gap-2">
          {canSet ? (
            <>
              <GoTo to="/settings/hours" icon={<ClockIcon />} label={W.hours} onDone={onDone} />
              <GoTo
                to="/settings/delivery"
                icon={<BikeIcon />}
                label={W.delivery}
                onDone={onDone}
              />
              <GoTo
                to="/settings/payments"
                icon={<CreditCardIcon />}
                label={W.payments}
                onDone={onDone}
              />
              <GoTo
                to="/settings/storage"
                icon={<ImagesIcon />}
                label={W.storage}
                onDone={onDone}
              />
              <GoTo to="/settings/plan" icon={<GemIcon />} label={W.plan} onDone={onDone} />
            </>
          ) : null}
          <Button
            variant="outline"
            data-find-row
            className={CHIP}
            onClick={() => {
              onDone();
              share();
            }}
          >
            <QrCodeIcon aria-hidden="true" />
            {W.share}
          </Button>
        </div>
        <p className="pt-3 text-xs text-muted-foreground">{F.hintScan}</p>
      </section>
    </>
  );
}

const CHIP = 'h-11 gap-2 rounded-xl px-3.5 font-semibold md:h-9';

function GoTo({
  to,
  icon,
  label,
  onDone,
}: {
  to:
    | '/settings/hours'
    | '/settings/delivery'
    | '/settings/payments'
    | '/settings/storage'
    | '/settings/plan';
  icon: React.ReactNode;
  label: string;
  onDone: () => void;
}) {
  return (
    <Button
      variant="outline"
      className={CHIP}
      nativeButton={false}
      data-find-row
      render={<Link to={to} onClick={onDone} />}
    >
      {icon}
      {label}
    </Button>
  );
}

function OrderRow({ order, now, onDone }: { order: BoardOrder; now: Date; onDone: () => void }) {
  const { kind } = useShop();
  return (
    <li>
      <Link
        to="/orders"
        search={{ order: order.id }}
        data-find-row
        onClick={onDone}
        className={ROW}
      >
        <CustomerAvatar order={order} withType />
        <RowText
          title={customerTitle(order)}
          line={F.orderLine(
            orderNoLabel(order.orderNo),
            whenAnyDay(order.dueAt, manilaDate(now)),
            formatPeso(order.total),
          )}
        />
        <OrderStateChip order={order} kind={kind} now={now} />
      </Link>
    </li>
  );
}

// Someone removed or an item deleted since then simply isn't listed.
function MemberRow({ id, onDone }: { id: string; onDone: () => void }) {
  const { data } = useMember(id);
  if (!data) return null;
  return (
    <li>
      <Link to="/members" search={{ member: id }} data-find-row onClick={onDone} className={ROW}>
        <CustomerFace avatar={data.avatar} name={data.name} />
        <RowText
          title={data.name}
          line={data.isMember ? W.member(data.balance, data.goal) : W.ordered}
        />
        {data.isMember ? (
          <Badge
            variant="success-light"
            size="lg"
            radius="full"
            className="gap-1 font-semibold tabular-nums"
          >
            <StampIcon aria-hidden="true" />
            {W.stampsShort(data.balance, data.goal)}
          </Badge>
        ) : null}
      </Link>
    </li>
  );
}

function ItemRow({ id, onDone }: { id: string; onDone: () => void }) {
  const { data } = useOwnerItem(id);
  if (!data || data.status === 'archived') return null;
  return (
    <li>
      <Link to="/catalog" search={{ item: id }} data-find-row onClick={onDone} className={ROW}>
        <LinePhoto
          line={{ name: data.name, photo: data.photos[0] ?? null }}
          className="size-10 rounded-lg after:rounded-lg"
        />
        <RowText title={data.name} line={itemPriceLabel(data)} />
      </Link>
    </li>
  );
}

/** The laptop's key hints under the list. */
export function FindKeys() {
  return (
    <p
      className={cn(
        'hidden shrink-0 items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground md:pointer-fine:flex',
      )}
    >
      <span className="flex items-center gap-1.5">
        <Key>{W.enter}</Key>
        {W.enterDoes}
      </span>
      <span className="flex items-center gap-1.5">
        <Key>{W.esc}</Key>
        {W.escDoes}
      </span>
    </p>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded-md border border-border px-1.5 py-0.5 font-sans font-semibold text-foreground">
      {children}
    </kbd>
  );
}
