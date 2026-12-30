import type { Ask, BoardOrder, ReturnedItem, StaffFaceData } from '@smartapp/core';
import { useOpenOrders } from '@smartapp/data';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { AskCard } from '@/app/asks/ask-card';
import { DiscountYes } from '@/app/asks/discount-yes';
import { GiveStep } from '@/app/asks/give-step';
import type { MoneyAsk } from '@/app/asks/money-look';
import { PromiseCard } from '@/app/asks/promises';
import { KitSection } from './kit-section.js';

const KIT_SLUG = 'kanto-smash';
const MINUTE = 60_000;

function sampleAsk(order: BoardOrder, by: StaffFaceData, now: Date) {
  const items: ReturnedItem[] = order.lines
    .slice(0, 2)
    .map((l) => ({ name: l.name, variantLabel: l.variantLabel, qty: l.qty, photo: l.photo }));
  const at = (minutes: number) => new Date(now.getTime() - minutes * MINUTE).toISOString();
  const waiting: MoneyAsk = {
    id: 'kit-ask',
    order,
    cause: 'returned',
    amount: order.total,
    off: null,
    items,
    why: 'wrong',
    method: 'cash',
    reason: null,
    by,
    askedAt: at(1),
    status: 'waiting',
    answer: null,
    earlier: { gave: 2, asked: 1 },
    promisedAt: null,
    sendTo: null,
    sendToIs: null,
    take: null,
  };
  const promised: MoneyAsk = {
    ...waiting,
    id: 'kit-promise',
    status: 'promised',
    promisedAt: at(12),
    sendTo: '+639170000000',
    sendToIs: 'other',
  };
  // Pesos off a sale that is not an order yet (T231).
  const sale: Ask = {
    ...waiting,
    id: 'kit-sale',
    order: null,
    cause: 'discount',
    amount: Math.floor(order.total / 400) * 100,
    off: { from: order.total, why: 'many', member: null },
    why: null,
    method: null,
  };
  return { waiting, promised, sale, items };
}

/** The parts of a yes for big money (T230). The buttons only look: nothing here belongs to a real question. */
export function AskPrimitiveSections({
  cashier,
  manager,
}: {
  cashier: StaffFaceData;
  manager: StaffFaceData;
}) {
  const { data: orders = [] } = useOpenOrders(KIT_SLUG);
  const now = new Date();
  const order = orders.find((o) => o.lines.length > 1) ?? orders[0];
  if (!order) return <Skeleton className="h-48 w-full rounded-xl" />;
  const { waiting, promised, sale, items } = sampleAsk(order, cashier, now);
  return (
    <>
      <KitSection
        title="A yes for big money (T230)"
        library="composition of shadcn Button and the staff and customer faces"
        path="apps/dashboard/src/app/asks/ask-card.tsx, promises.tsx"
        usedIn="The question that opens by itself, Home"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <AskCard ask={waiting} now={now} ready={false} />
          <PromiseCard ask={promised} now={now} />
        </div>
      </KitSection>
      <KitSection
        title="Give the money (T230)"
        library="composition of shadcn Button (async-button) and Copy button"
        path="apps/dashboard/src/app/asks/give-step.tsx"
        usedIn="Give money back, Cancel order and change, after a yes or alone"
      >
        <div className="mx-auto max-w-sm">
          <GiveStep
            order={order}
            amount={order.total}
            parts={[{ method: 'gcash', amount: order.total }]}
            phone="+639170000000"
            items={items}
            why="Wrong item"
            yes={manager}
            stamp
            me="Jen"
            status="idle"
            disabled
            onGive={() => undefined}
          />
        </div>
      </KitSection>
      <KitSection
        title="Pesos off (T231)"
        library="composition of shadcn Button (async-button) and the staff faces"
        path="apps/dashboard/src/app/asks/ask-card.tsx, discount-yes.tsx"
        usedIn="Discount in New order and on an open order, once it is over the cashier's limit"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <AskCard ask={sale} now={now} ready={false} />
          <DiscountYes
            amount={sale.amount}
            less={false}
            yes={manager}
            button="They pay less"
            status="idle"
            disabled
            onTake={() => undefined}
          />
        </div>
      </KitSection>
    </>
  );
}
