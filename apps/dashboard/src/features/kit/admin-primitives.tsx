import * as React from 'react';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CirclePauseIcon,
  ClockIcon,
  FlaskConicalIcon,
  GiftIcon,
} from 'lucide-react';
import {
  adminWords,
  BillingMessageSchema,
  formatManila,
  PlanPaymentSchema,
  type BillingMessage,
} from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { AdminGrid, sortHeader, type AdminColumn } from '@/app/admin-grid';
import { BillingComposer, BillingThread } from '@/app/billing-thread';
import { ShopRoad } from '@/app/shop-road';
import { KitSection } from './kit-section.js';

// Sample lines for the kit only, parsed through the same schemas as the API.
const PAYMENT = PlanPaymentSchema.parse({
  id: 'kit-pay-1',
  months: 6,
  amount: 199_500,
  method: 'gcash',
  reference: '2503287008032',
  status: 'approved',
  submittedAt: '2026-11-10T02:30:00.000Z',
  coversUntil: '2027-05-10',
});

const THREAD: BillingMessage[] = [
  {
    id: 'kit-b1',
    at: '2026-11-07T00:48:00.000Z',
    from: 'system',
    kind: 'live',
    paymentId: null,
    text: null,
    reason: null,
    days: null,
  },
  {
    id: 'kit-b2',
    at: '2026-11-10T02:30:00.000Z',
    from: 'owner',
    kind: 'payment',
    paymentId: 'kit-pay-1',
    text: null,
    reason: null,
    days: null,
  },
  {
    id: 'kit-b3',
    at: '2026-11-10T03:05:00.000Z',
    from: 'admin',
    kind: 'approved',
    paymentId: 'kit-pay-1',
    text: null,
    reason: null,
    days: null,
  },
  {
    id: 'kit-b4',
    at: '2026-11-10T03:06:00.000Z',
    from: 'admin',
    kind: 'note',
    paymentId: null,
    text: 'Salamat! Your 1 free month is in.',
    reason: null,
    days: null,
  },
].map((line) => BillingMessageSchema.parse(line));

// Kit-only rows for the Super Admin grid (T132).
interface KitShopRow {
  id: string;
  name: string;
  orders: number;
  lastActive: string;
}
const GRID_ROWS: KitShopRow[] = [
  { id: 'k1', name: 'Kanto Smash', orders: 412, lastActive: '2026-11-29T03:10:00.000Z' },
  { id: 'k2', name: 'Aqualinis Water Station', orders: 96, lastActive: '2026-11-28T09:40:00.000Z' },
  { id: 'k3', name: 'Tala Apparel', orders: 38, lastActive: '2026-11-25T01:00:00.000Z' },
  { id: 'k4', name: 'Kape ni Juan', orders: 0, lastActive: '2026-11-20T06:30:00.000Z' },
];

const P = adminWords.shops.plan;
const BADGES = [
  { variant: 'info-light', icon: <GiftIcon />, label: P.trial },
  { variant: 'success-light', icon: <CircleCheckIcon />, label: P.active },
  { variant: 'warning-light', icon: <ClockIcon />, label: P.due },
  { variant: 'destructive-light', icon: <CircleAlertIcon />, label: P.overdue },
  { variant: 'destructive-light', icon: <CirclePauseIcon />, label: P.paused },
  { variant: 'invert-light', icon: <FlaskConicalIcon />, label: adminWords.shops.testBadge },
] as const;

function KitAdminGrid() {
  const columns = React.useMemo<AdminColumn<KitShopRow>[]>(
    () => [
      { accessorKey: 'name', header: sortHeader<KitShopRow>('Shop') },
      {
        accessorKey: 'orders',
        header: sortHeader<KitShopRow>('Orders', true),
        cell: ({ row }) => (
          <span className="block text-right tabular-nums">{row.original.orders}</span>
        ),
      },
      {
        accessorKey: 'lastActive',
        header: sortHeader<KitShopRow>('Last active'),
        cell: ({ row }) => formatManila(row.original.lastActive, 'date'),
      },
    ],
    [],
  );
  return <AdminGrid rows={GRID_ROWS} columns={columns} sort={[{ id: 'orders', desc: true }]} />;
}

/** Super Admin and owner Plan pieces (T88, T132): the grid, the shop road, the badges and the Billing chat. */
export function AdminPrimitiveSections() {
  return (
    <>
      <KitSection
        title="Super Admin list"
        library="ReUI Data Grid (sorting + pager)"
        path="apps/dashboard/src/app/admin-grid.tsx"
        usedIn="Super Admin Shops, Payments, Tracking by ad on tablet and laptop (T132); phones use Item rows"
      >
        <div className="max-w-3xl">
          <KitAdminGrid />
        </div>
      </KitSection>
      <KitSection
        title="Shop road"
        library="ReUI Stepper (read only)"
        path="apps/dashboard/src/app/shop-road.tsx"
        usedIn="Super Admin shop panel Overview (T132)"
      >
        <div className="grid max-w-3xl gap-4">
          <div className="rounded-xl border bg-card p-4">
            <ShopRoad
              done={{ signed_up: true, set_up: true, asked: true, live: false, paying: false }}
            />
          </div>
          <div className="rounded-xl border bg-card p-4">
            <ShopRoad
              done={{ signed_up: true, set_up: true, asked: true, live: true, paying: true }}
            />
          </div>
        </div>
      </KitSection>
      <KitSection
        title="Plan and test badges"
        library="ReUI Badge (light variants, full radius)"
        path="apps/dashboard/src/features/admin/look.tsx"
        usedIn="Every Super Admin page (T132): icon + word + colour"
      >
        <div className="flex flex-wrap gap-2">
          {BADGES.map((b) => (
            <Badge key={b.label} variant={b.variant} radius="full" className="gap-1 [&_svg]:size-3">
              {b.icon}
              {b.label}
            </Badge>
          ))}
        </div>
      </KitSection>
      <BillingChatSection />
    </>
  );
}

function BillingChatSection() {
  return (
    <KitSection
      title="Billing chat"
      library="composition (Message, Bubble, Attachment, Marker)"
      path="apps/dashboard/src/app/billing-thread.tsx"
      usedIn="Settings Plan (owner), Super Admin shop panel Billing tab (T88)"
    >
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold text-muted-foreground">Owner sees</p>
          <BillingThread
            thread={THREAD}
            payments={[PAYMENT]}
            viewer="owner"
            ownerName="Rosa Bautista"
          />
          <BillingComposer onSend={() => Promise.resolve()} />
        </div>
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold text-muted-foreground">Super Admin sees</p>
          <BillingThread
            thread={THREAD}
            payments={[PAYMENT]}
            viewer="admin"
            ownerName="Rosa Bautista"
          />
        </div>
      </div>
    </KitSection>
  );
}
