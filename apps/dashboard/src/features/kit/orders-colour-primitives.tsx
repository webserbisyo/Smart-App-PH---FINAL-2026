import { Suspense, lazy, useState, type ReactNode } from 'react';
import {
  ORDER_STAGES,
  ORDER_TYPES,
  isPayLater,
  needsProofCheck,
  ordersWords,
  type BoardOrder,
} from '@smartapp/core';
import { useOpenOrders, useOrderDetail } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { CustomerAvatar, OrderMeta, customerTitle } from '@/app/orders/customer-avatar';
import { PaymentChip } from '@/app/orders/order-card';
import { OrderStateChip } from '@/app/orders/order-state-chip';
import { PayLine } from '@/app/orders/pay-line';
import { ProofCard } from '@/app/orders/proof-card';
import { StageChip } from '@/app/orders/stage-chip';
import { OrderStepButton } from '@/app/orders/step-button';
import { TypeLegend } from '@/app/orders/type-legend';
import { KitSection } from './kit-section.js';

const FindDialog = lazy(() => import('@/app/find/find-dialog'));

const KIT_SLUG = 'kanto-smash';
const noop = () => undefined;
const resolved = (): Promise<void> => Promise.resolve();
const MINUTE = 60_000;

/** The same order in every state a button or a payment chip can show. */
function moments(order: BoardOrder, now: Date): { id: string; label: string; order: BoardOrder }[] {
  const half = Math.floor(order.total / 2);
  const paid = { paymentStatus: 'paid', paymentMethod: 'gcash', paidAmount: order.total } as const;
  const base: BoardOrder = { ...order, ...paid, type: 'pickup', status: 'placed', seenAt: null };
  return [
    { id: 'start', label: 'New, paid', order: base },
    { id: 'ready', label: 'Being made', order: { ...base, status: 'preparing' } },
    { id: 'hand', label: 'Ready to pick up', order: { ...base, status: 'ready' } },
    {
      id: 'send',
      label: 'Ready to deliver',
      order: { ...base, type: 'delivery', status: 'ready' },
    },
    {
      id: 'cash',
      label: 'Ready, cash',
      order: {
        ...base,
        status: 'ready',
        paymentMethod: 'cash',
        paymentStatus: 'unpaid',
        paidAmount: 0,
      },
    },
    {
      id: 'photo',
      label: 'Photo sent',
      order: { ...base, paymentStatus: 'pending', paidAmount: 0 },
    },
    {
      id: 'rest',
      label: 'Downpayment in',
      order: { ...base, status: 'ready', paymentStatus: 'unpaid', paidAmount: half },
    },
    {
      id: 'unpaid',
      label: 'No photo yet',
      order: {
        ...base,
        paymentStatus: 'unpaid',
        paidAmount: 0,
        expiresAt: new Date(now.getTime() + 20 * MINUTE).toISOString(),
      },
    },
  ];
}

function Rule({ meaning, children }: { meaning: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <span className="text-sm text-muted-foreground">{meaning}</span>
      <span className="flex flex-wrap items-center gap-2">{children}</span>
    </li>
  );
}

function ProofSample({ order }: { order: BoardOrder }) {
  const detail = useOrderDetail(KIT_SLUG, order.id);
  return <ProofCard slug={KIT_SLUG} order={order} proof={detail.data?.proofs.at(-1)} />;
}

/** One meaning per colour (T198), with the order parts of the redesign that follow it. */
export function OrdersColourSections() {
  const { data: orders = [] } = useOpenOrders(KIT_SLUG);
  const [findOpen, setFindOpen] = useState(false);
  const now = new Date();
  const first = orders.find((o) => !isPayLater(o.paymentMethod)) ?? orders[0];
  const waiting = orders.find(needsProofCheck);
  if (!first) return <Skeleton className="h-48 w-full rounded-xl" />;
  const states = moments(first, now);

  return (
    <>
      <KitSection
        title="One meaning per colour (T198)"
        library="composition of ReUI Badge + stage, type and status tokens"
        path="apps/dashboard/src/app/orders/stage.ts, docs/design-tokens.md"
        usedIn="Board, List, Calendar, Home, order page, Messages, Find"
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Rule meaning="Where the order is">
            {ORDER_STAGES.map((stage) => (
              <StageChip key={stage} stage={stage} kind="food" />
            ))}
          </Rule>
          <Rule meaning="Amber: money that needs you, or almost due">
            {states
              .filter((s) => s.id === 'photo' || s.id === 'rest')
              .map((s) => (
                <PaymentChip key={s.id} order={s.order} now={now} />
              ))}
          </Rule>
          <Rule meaning="Red: late, still open, full, cancelled">
            <Badge variant="destructive-light" size="lg" radius="full" className="font-semibold">
              {ordersWords.bookings.stillOpen}
            </Badge>
            <OrderStateChip
              order={{ status: 'cancelled', startBy: now.toISOString() }}
              kind="food"
              now={now}
            />
          </Rule>
          <Rule meaning="Grey: nothing to do yet">
            {states
              .filter((s) => s.id === 'unpaid' || s.id === 'cash')
              .map((s) => (
                <PaymentChip key={s.id} order={s.order} now={now} />
              ))}
            <OrderStateChip
              order={{
                status: 'placed',
                startBy: new Date(now.getTime() + 48 * 60 * MINUTE).toISOString(),
              }}
              kind="food"
              now={now}
            />
          </Rule>
          <Rule meaning="How it goes out">
            <TypeLegend />
          </Rule>
        </ul>
      </KitSection>

      <KitSection
        title="Order step button"
        library="composition (Button, AsyncButton)"
        path="apps/dashboard/src/app/orders/step-button.tsx"
        usedIn="Board card, List row, Home (T193, T198): blue moves the order, amber is money, grey opens it"
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {states.map((s) => (
            <Rule key={s.id} meaning={s.label}>
              <OrderStepButton
                order={s.order}
                kind="food"
                onOpen={noop}
                onAdvance={resolved}
                onPayAndComplete={resolved}
              />
            </Rule>
          ))}
        </ul>
      </KitSection>

      <KitSection
        title="Payment chip and pay line"
        library="composition of ReUI Badge"
        path="apps/dashboard/src/app/orders/order-card.tsx, apps/dashboard/src/app/orders/pay-line.tsx"
        usedIn="Board card and Day view (chip), List and Home (line under the total)"
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {states
            .filter((s) => !['ready', 'hand', 'send'].includes(s.id))
            .map((s) => (
              <Rule key={s.id} meaning={s.label}>
                <PaymentChip order={s.order} now={now} />
                <PayLine order={s.order} />
              </Rule>
            ))}
        </ul>
      </KitSection>

      <KitSection
        title="Customer face with the order type"
        library="composition of shadcn Avatar"
        path="apps/dashboard/src/app/orders/customer-avatar.tsx"
        usedIn="Orders, Calendar, Home, Messages, Find (T191)"
      >
        <ul className="flex flex-wrap gap-6">
          {ORDER_TYPES.map((type) => (
            <li key={type} className="flex items-center gap-3">
              <CustomerAvatar order={{ ...first, type }} withType size="lg" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {customerTitle({ ...first, type })}
                </span>
                <OrderMeta order={{ ...first, type }} />
              </span>
            </li>
          ))}
        </ul>
      </KitSection>

      {waiting ? (
        <KitSection
          title="Payment photo card"
          library="composition (Badge, CopyButton, ResponsiveDialog)"
          path="apps/dashboard/src/app/orders/proof-card.tsx"
          usedIn="order page, while a payment photo waits for the check (T193)"
        >
          <div className="max-w-md">
            <ProofSample order={waiting} />
          </div>
        </KitSection>
      ) : null}

      <KitSection
        title="Find"
        library="composition (Dialog, InputGroup)"
        path="apps/dashboard/src/app/find/find-dialog.tsx"
        usedIn="every page: the box in the menu or /, the magnifier on a phone (T192)"
      >
        <Button variant="outline" className="h-11 md:h-9" onClick={() => setFindOpen(true)}>
          Open Find
        </Button>
        {findOpen ? (
          <Suspense fallback={null}>
            <FindDialog open={findOpen} onOpenChange={setFindOpen} />
          </Suspense>
        ) : null}
      </KitSection>
    </>
  );
}
