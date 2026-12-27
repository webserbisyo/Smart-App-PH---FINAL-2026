import * as React from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRightIcon,
  CheckCheckIcon,
  ChefHatIcon,
  ClockIcon,
  PackageCheckIcon,
  PackageXIcon,
  XIcon,
} from 'lucide-react';
import {
  awaitsTransfer,
  formatClock,
  ordersWords,
  statusStage,
  ticketTime,
  type BoardOrder,
  type OrderStatus,
  type ShopKind,
} from '@smartapp/core';
import { useOpenOrders } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Scroller } from '@smartapp/ui/components/scroller';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { staggerIn } from '@smartapp/ui/lib/stagger';
import { ScrollHint } from '@smartapp/ui/compositions/scroll-hint';
import { cn } from 'cn';
import { ChoiceChips } from '@/app/choice-chips';
import { useNow } from '@/app/orders/use-now';
import { useStepChange } from '@/app/orders/use-step-change';
import { LockScreen } from '@/app/pro/lock-screen';
import { ItemPic } from '@/app/pro/photo';
import { StaffFace } from '@/app/pro/staff-face';
import { usePro } from '@/app/pro/store';
import { useMe, usePeople } from '@/app/pro/use-pro';
import { useShop } from '@/app/shop';
import { SoldOutSheet } from './sold-out-sheet.js';
import { KitchenTicket, lineKey } from './ticket.js';

type Show = 'todo' | 'ready' | 'later';

// The words of each kind of shop, never compared in code (AGENTS.md rule 7).
const WORDS: Readonly<
  Record<ShopKind, { title: string; now: string; todo: string; made: string; clear: string }>
> = {
  food: {
    title: 'Kitchen',
    now: 'Cook now',
    todo: 'To cook',
    made: 'cooked today',
    clear: 'Nothing to cook',
  },
  retail: {
    title: 'Packing',
    now: 'Pack now',
    todo: 'To pack',
    made: 'packed today',
    clear: 'Nothing to pack',
  },
};
const TITLE_ICON = { food: ChefHatIcon, retail: PackageCheckIcon } as const;

interface Count {
  name: string;
  photo: string | null;
  qty: number;
}

/** What is still to make across every order, the most first ("7 fries" instead of reading 5 tickets). */
function allDay(orders: readonly BoardOrder[], done: ReadonlySet<string>): Count[] {
  const byName = new Map<string, Count>();
  for (const order of orders)
    order.lines.forEach((l, i) => {
      if (done.has(lineKey(order, i))) return;
      const found = byName.get(l.name);
      if (found) found.qty += l.qty;
      else byName.set(l.name, { name: l.name, photo: l.photo, qty: l.qty });
    });
  return [...byName.values()].sort((a, b) => b.qty - a.qty);
}

/**
 * The kitchen (food) or packing (retail) screen: nothing but what to make, oldest first. No prices, no phone
 * numbers, no menus. It fills the tablet and works with wet hands: every target is big.
 */
export function KitchenScreen() {
  const shop = useShop();
  const me = useMe();
  const people = usePeople();
  const W = WORDS[shop.kind];
  const TitleIcon = TITLE_ICON[shop.kind];
  const now = useNow(15_000);
  const query = useOpenOrders(shop.slug);
  const { advance } = useStepChange({ slug: shop.slug, kind: shop.kind });
  const lock = usePro((s) => s.lock);
  const locked = usePro((s) => s.locked);
  const [show, setShow] = React.useState<Show>('todo');
  const [done, setDone] = React.useState<ReadonlySet<string>>(new Set());
  const [made, setMade] = React.useState(0);
  const [soldOut, setSoldOut] = React.useState(false);
  const cook = me.role === 'kitchen' ? me.person : people.find((p) => p.role === 'kitchen');

  const open = (query.data ?? []).filter((o) => !(o.status === 'placed' && awaitsTransfer(o)));
  const stageOf = (o: BoardOrder) => statusStage(o.status);
  const work = open
    .filter((o) => stageOf(o) === 'new' || stageOf(o) === 'preparing')
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const soonLimit = now.getTime() + 45 * 60_000;
  const todo = work.filter((o) => new Date(o.startBy).getTime() <= soonLimit);
  const later = work.filter((o) => new Date(o.startBy).getTime() > soonLimit);
  const ready = open.filter((o) => stageOf(o) === 'ready');
  const late = todo.filter((o) => ticketTime(o, now).kind === 'late').length;
  const lists: Readonly<Record<Show, readonly BoardOrder[]>> = { todo, ready, later };
  const list = lists[show];
  const counts = allDay(todo, done);

  const toggle = (key: string) =>
    setDone((before) => {
      const next = new Set(before);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const step = async (order: BoardOrder, to: OrderStatus) => {
    await advance(order, to);
    if (to === 'ready') setMade((n) => n + 1);
  };

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="shrink-0 border-b bg-card pt-safe">
        <div className="flex items-center gap-2 px-3 py-2.5 md:gap-4 md:px-5">
          {me.role === 'kitchen' ? null : (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Close"
              nativeButton={false}
              render={<Link to="/orders" />}
            >
              <XIcon aria-hidden="true" />
            </Button>
          )}
          <h1 className="flex items-center gap-2 text-xl font-extrabold">
            <TitleIcon aria-hidden="true" className="size-6" />
            <span className="max-sm:sr-only">{W.title}</span>
          </h1>
          {cook ? (
            <p className="hidden items-center gap-2 rounded-full bg-muted py-1 pr-3.5 pl-1 text-sm lg:flex">
              <StaffFace person={cook} size="sm" badge={false} />
              <span className="font-extrabold tabular-nums">{cook.orders + made}</span>
              <span className="text-muted-foreground">
                {W.made} · {cook.minutes} min each
              </span>
            </p>
          ) : null}
          <span className="flex-1" />
          <span className="flex items-center gap-1.5 text-lg font-extrabold tabular-nums max-sm:hidden">
            <ClockIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            {formatClock(now)}
          </span>
          <Button
            variant="outline"
            className="h-12 gap-2 font-bold"
            onClick={() => setSoldOut(true)}
          >
            <PackageXIcon aria-hidden="true" />
            Sold out
          </Button>
          <Button variant="outline" className="h-12 gap-2 px-2 font-bold sm:px-3" onClick={lock}>
            {me.role === 'kitchen' ? (
              <StaffFace person={me.person} size="sm" badge={false} />
            ) : (
              <ArrowLeftRightIcon aria-hidden="true" />
            )}
            <span className="max-sm:sr-only">Switch</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* All of it at once: a side rail on a tablet, one swipeable line on a phone. */}
        {show === 'todo' && counts.length > 0 ? (
          <aside
            aria-label={W.now}
            className="shrink-0 border-b bg-card md:flex md:w-52 md:flex-col md:border-r md:border-b-0 xl:w-60"
          >
            <h2 className="px-4 pt-3 text-sm font-bold text-muted-foreground max-md:sr-only">
              {W.now}
            </h2>
            <Scroller
              orientation="horizontal"
              hideScrollbar
              className="md:min-h-0 md:flex-1 md:overflow-y-auto"
            >
              <ul className="flex w-max gap-2 p-3 md:w-full md:flex-col">
                {counts.map((c, i) => (
                  <li
                    key={c.name}
                    className={cn(
                      staggerIn(i),
                      'flex items-center gap-3 rounded-2xl border bg-background p-1.5 pr-3.5',
                    )}
                  >
                    <ItemPic name={c.name} photo={c.photo} width={128} className="size-14" />
                    <span className="flex min-w-0 flex-col max-md:max-w-32">
                      <span className="text-2xl leading-none font-extrabold tabular-nums">
                        {c.qty}
                      </span>
                      <span className="line-clamp-2 text-xs font-semibold text-muted-foreground">
                        {c.name}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Scroller>
          </aside>
        ) : null}

        <main className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-3 px-3 pt-3 md:px-5">
            <ChoiceChips<Show>
              label="Show"
              look="segments"
              value={show}
              onChange={setShow}
              className="max-w-lg"
              itemClassName="h-12 md:h-11"
              choices={[
                { value: 'todo', label: `${W.todo} ${todo.length}` },
                { value: 'ready', label: `${ordersWords.stages.ready} ${ready.length}` },
                { value: 'later', label: `Later ${later.length}` },
              ]}
            />
            {late > 0 ? (
              <span className="rounded-full bg-destructive px-3 py-1 text-sm font-bold whitespace-nowrap text-destructive-foreground max-sm:hidden">
                {late} late
              </span>
            ) : null}
          </div>
          <ScrollHint className="p-3 md:p-5 md:pt-3">
            {query.isPending ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-80 rounded-2xl" />
                ))}
              </div>
            ) : list.length === 0 ? (
              // Read from across the kitchen, so big.
              <div className="flex min-h-120 flex-col items-center justify-center gap-4 p-6 text-center">
                <span
                  aria-hidden="true"
                  className="flex size-28 items-center justify-center rounded-full bg-success-soft text-success-text"
                >
                  <CheckCheckIcon className="size-14" />
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="text-3xl font-extrabold">
                    {show === 'todo' ? W.clear : 'Nothing here'}
                  </h2>
                  <p className="text-lg text-muted-foreground">
                    New orders show here by themselves, with a sound.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {list.map((o, i) => (
                  <li key={o.id} className={cn('min-w-0', staggerIn(i))}>
                    <KitchenTicket
                      order={o}
                      kind={shop.kind}
                      now={now}
                      done={done}
                      onLine={toggle}
                      onStep={step}
                    />
                  </li>
                ))}
              </ul>
            )}
          </ScrollHint>
        </main>
      </div>
      <SoldOutSheet open={soldOut} onOpenChange={setSoldOut} who={me.person.id} />
      {locked ? <LockScreen /> : null}
    </div>
  );
}
